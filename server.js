import { createServer } from 'node:http'
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { newFarm, apply, ranchDefaults } from './farm.js'

import { applyChimes } from './public/chimes.js'
import { hasStamp } from './public/festivals.js'
import { change } from './public/items.js'
import { advance, locations, clockAt, hourMs, restWait } from './public/time.js'
import { fishReward } from './public/rules.js'
import { applyPet } from './public/companions.js'
import { applyFoundry } from './public/foundry.js'
import { emptyCave, mineCommand, stepCave, withdraw } from './delve.js'

const types = { html:'text/html; charset=utf-8', css:'text/css', js:'text/javascript', png:'image/png', webp:'image/webp', md:'text/plain; charset=utf-8' }
const files = new Map()
// Serve only image revisions that passed the visual review in ART-VILLAGE.md.
const approved = new Map(readFileSync(new URL('./checks/approved.sha256',import.meta.url),'utf8')
  .trim().split(/\r?\n/).map(line=>line.split('  ').reverse()))
const assets = [
  'vendor/phaser-3.90.0.min.js','vendor/PHASER-LICENSE.md',
  'engine.js','art.js','map-engine.js','fishing.js','fishing-scene.js','fishing.css',
  'growth.js','guide-ui.js','guide.css',
  'companions.js','companions-ui.js','companions.css','familiar-atlas.js','technique-atlas.js',
  'mine.js','mine.css','mine-sound.js','hazards.js','mine-signals.js',
  'foundry.js','foundry-ui.js','foundry.css','mine-rules.js','delve-atlas.js',
  'festivals.js','mail.js','world.css','world.js','journal.js','chimes.js','chimes.css',
  'index.html','app.js','time.js','style.css','rules.js','adventure.js','story.js','items.js',
  'atlas.js','bag.js','bag.css',
  ...[...approved.keys()].map(file=>{
    if (!/^public\/[a-z0-9-]+\.png$/.test(file)) throw Error('审阅清单含无效路径')
    return file.slice(7)
  })
]
const read = name => readFileSync(new URL('./public/' + name, import.meta.url))
const sha = data => createHash('sha256').update(data).digest('hex')
function register(name, data, immutable=false) {
  files.set('/'+name,{type:types[name.split('.').pop()], data, etag:'"'+sha(data)+'"',immutable})
}
// Only files derived from the reviewed originals may enter the immutable cache.
const manifest = JSON.parse(read('art/manifest.json'))
const urls = {}
let variables = ''
for (const [source,digest] of approved) {
  const id = source.slice(7,-4)
  const entry = manifest[id]
  if (entry?.source!==digest) throw Error('请重新编码 '+source)
  urls[id] = {}
  for (const kind of ['full','preview']) {
    if (kind==='preview' && !entry.preview) continue
    const stem = 'art/'+id+(kind==='preview'?'-preview':'')
    const bytes = read(stem+'.webp')
    if (sha(bytes)!==entry[kind]) throw Error('资源校验失败 '+stem)
    const name = stem+'-'+entry[kind].slice(0,16)+'.webp'
    register(name,bytes,true)
    urls[id][kind]='/'+name
  }
  variables+='--art-'+id+':url('+urls[id].full+');'
}
register('art-index.js',Buffer.from('export default '+JSON.stringify(urls)))
for (const name of assets) {
  let data = read(name)
  if (name.endsWith('.png') && sha(data)!==approved.get('public/'+name)) {
    throw Error(name+' 图像已变动，请先按 ART-VILLAGE.md 复审')
  }
  if (name==='style.css') data=Buffer.concat([data,Buffer.from('\n:root{'+variables+'}')])
  register(name,data,name==='vendor/phaser-3.90.0.min.js')
}
const preloads = ['art-index.js',...assets]
  .filter(name=>name.endsWith('.js') && !name.startsWith('vendor/'))
  .map(name=>'</'+name+'>; rel=modulepreload; fetchpriority=high').join(', ')

export function createFarmServer(filename) {
  const db = new DatabaseSync(filename)
  db.exec('CREATE TABLE IF NOT EXISTS farms (id TEXT PRIMARY KEY, state TEXT NOT NULL)')
  // Fix the old 10-minute calendar at the first upgrade, even for farms that
  // nobody opens until weeks after the server has restarted.
  db.exec('CREATE TABLE IF NOT EXISTS farm_metadata (key TEXT PRIMARY KEY, value INTEGER NOT NULL)')
  db.prepare("INSERT OR IGNORE INTO farm_metadata VALUES ('calendarCutover', ?)").run(Date.now())
  const cutover = db.prepare("SELECT value FROM farm_metadata WHERE key='calendarCutover'").get().value
  const clockScale = hourMs / 25000
  const load = db.prepare('SELECT state FROM farms WHERE id = ?')
  const save = db.prepare('INSERT OR REPLACE INTO farms VALUES (?,?)')
  const rooms = new Map()
  const sessions = new Map()

  function persist(room, now, farm = room.farm) {
    // Persist elapsed game time, keeping a legacy-scale dawn for rollback.
    // Plot, egg, gathering, food and rest deadlines stay on the wall clock.
    const calendarMs = Math.max(0, now - farm.dawn)
    const dawn = now - Math.floor(calendarMs / clockScale)
    save.run(room.id, JSON.stringify({...farm, calendarMs, dawn}))
    room.savedAt = now
  }
  function checkpoint(room, now) {
    try { persist(room, now) }
    catch (error) { console.error('保存游戏时间失败', error) }
  }
  function frame(event, data) {
    return 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n'
  }
  // Tabs open across this upgrade have the original 25-second clock until
  // refreshed. Project the same in-game instant into that clock on the wire only.
  function legacySnapshot(data) {
    const dawn=data.now-Math.floor((data.now-data.farm.dawn)/clockScale)
    return {...data,farm:{...data.farm,dawn}}
  }
  function write(res, message) {
    if (res.writableEnded || res.destroyed) return
    if (res.writableLength > 65536) return res.destroy()
    res.write(message)
  }
  function broadcast(room, event, data, zone) {
    const message = frame(event, data)
    let legacy
    for (const {res,player,oldClock} of room.clients) {
      if (zone && player.zone!==zone) continue
      if (event==='farm' && oldClock) write(res,legacy ??= frame(event,legacySnapshot(data)))
      else write(res,message)
    }
  }
  function syncPlayers(room) {
    broadcast(room, 'players', [...room.clients].map(client => client.player))
  }
  function syncCave(room,now) {
    const {away,seed,last,...cave}=room.cave
    broadcast(room,'cave',{now,cave},'mine')
    room.cave.events=[]
  }
  function leaveMine(client) {
    const {room,player}=client
    if (player.zone!=='mine') return
    withdraw(room.cave,player.slot)
    syncCave(room,Date.now())
  }
  function runMine(room,now,request) {
    // A pickup and the corresponding change to the floor commit together.
    // Never save high-frequency movement or attack animations to SQLite.
    const cave=structuredClone(room.cave)
    const farm=structuredClone(room.farm)
    const changed=request ? mineCommand(cave,farm,request.slot,request.cmd,now)
      : stepCave(cave,farm,now)
    if (changed) {
      farm.version++
      persist(room,now,farm)
      room.farm=farm
      broadcast(room,'farm',{farm,now,action:'mine'})
    }
    room.cave=cave
    // A walk changes only the destination. The 100 ms simulation tick sends
    // the resulting position, avoiding extra snapshots for rapid key repeats.
    if (request?.cmd.op==='go' && !changed && !cave.events.length) return
    syncCave(room,now)
  }
  function connect(id, res, oldClock) {
    if (!/^[a-z0-9]{12}$/.test(id)) return res.writeHead(400).end()
    if (!rooms.has(id)) {
      const now = Date.now()
      const row = load.get(id)
      const previous = row && JSON.parse(row.state)
      const farm = row ? {...ranchDefaults(),...previous} : newFarm()
      const elapsed = previous?.calendarMs ?? Math.max(0, cutover - (previous?.dawn ?? cutover)) * clockScale
      farm.dawn = now - elapsed
      delete farm.calendarMs
      const room = {id,farm,cave:emptyCave(),clients:new Set(),savedAt:now}
      if (previous?.calendarMs == null || !previous.mine || !previous.pets) persist(room,now)
      rooms.set(id,room)
    }
    const room = rooms.get(id)
    res.writeHead(200, {
      'Content-Type':'text/event-stream',
      'Cache-Control':'no-cache, no-transform',
      'X-Accel-Buffering':'no'
    })
    const slot = [0,1,2,3].find(i => ![...room.clients].some(c => c.player.slot === i))
    if (slot === undefined) {
      write(res, frame('full', {}))
      return res.end()
    }
    const token = randomUUID()
    const player = { slot, zone:'farm', name:['小麦','青禾','阿蓝','桃子'][slot], x:29+slot*14, y:40 }
    while ([...room.clients].some(c => c.player.name === player.name)) player.name += '2'
    const client = { id, player, room, res, last:0, oldClock }
    sessions.set(token, client)
    room.clients.add(client)
    res.on('close', () => {
      sessions.delete(token)
      room.clients.delete(client)
      leaveMine(client)
      if (room.clients.size) syncPlayers(room)
      else if (rooms.get(id) === room) {
        checkpoint(room, Date.now())
        rooms.delete(id)
      }
    })
    const welcome={token, slot, farm:room.farm, now:Date.now()}
    write(res, frame('welcome', oldClock ? legacySnapshot(welcome) : welcome))
    syncPlayers(room)
  }

  async function command(req, res) {
    const client = sessions.get(req.headers['x-session'])
    if (!client) return res.writeHead(401).end('正在重新连接')
    const {room, player} = client
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > 1024) return res.writeHead(413).end()
    }
    if (!room.clients.has(client)) return res.writeHead(401).end('连接已断开')
    const now = Date.now()
    let data
    try {
      data = JSON.parse(body)
      if (!data || typeof data !== 'object') throw Error()
    } catch {
      return res.writeHead(400).end('请求无效')
    }
    const { action, x, y, text } = data
    // Movement, evasions and immediately targeting a counter are separate inputs.
    const limit = action==='mine' && data.op==='go' ? 'lastStep'
      : action==='mine' && data.op==='aim' ? 'lastAim'
      : action==='mine' && data.op==='dash' ? 'lastDash' : 'last'
    if (now - (client[limit] || 0) < 30) return res.writeHead(429).end('动作太快啦')
    client[limit]=now
    if (action === 'travel') {
      if (typeof data.zone !== 'string' || !Object.hasOwn(locations,data.zone)) return res.writeHead(400).end('地点无效')
      if (player.zone!==data.zone) leaveMine(client)
      player.zone = data.zone
      player.x = player.zone === 'farm' ? 29+player.slot*14 : 32+player.slot*12
      player.y = player.zone === 'farm' ? 40 : 83
      syncPlayers(room)
      if (player.zone==='mine') syncCave(room,now)
    } else if (action==='mine') {
      if (player.zone!=='mine') return res.writeHead(409).end('请先前往回声矿洞')
      try {
        runMine(room,now,{slot:player.slot,cmd:data})
      } catch (error) {
        if (error.code) throw error
        return res.writeHead(409).end(error.message)
      }
    } else if (action === 'rename') {
      const name = typeof text === 'string' ? text.trim() : ''
      if (!/^[\p{L}\p{N}_-]{1,8}$/u.test(name)) return res.writeHead(400).end('请输入 1 至 8 个文字、数字、横线或下划线')
      if ([...room.clients].some(c => c !== client && c.player.name === name)) {
        return res.writeHead(409).end('这个名字已被使用')
      }
      player.name = name
      syncPlayers(room)
    } else if (action === 'move' && player.zone!=='mine' && Number.isFinite(x) && Number.isFinite(y)) {
      player.x = Math.min(85, Math.max(15, x))
      player.y = Math.min(86, Math.max(36, y))
      syncPlayers(room)
    } else if (action === 'say' && typeof text === 'string' && text.trim()) {
      if (now - client.chatAt < 1000) return res.writeHead(429).end('稍后再发')
      client.chatAt = now
      broadcast(room, 'chat', { slot:player.slot, text:text.trim().slice(0,40) })
    } else {
      let farm
      try {
        if (action === 'cast') {
          if (client.bite && now < client.bite+1800) throw Error('已经抛竿了')
          client.bite = now + 2000 + Math.floor(Math.random()*3500)
          write(client.res, frame('cast', {now, wait:client.bite-now}))
          return res.writeHead(204).end()
        }
        if (action==='pet') {
          if (!['farm','mine'].includes(player.zone) || room.cave.heroes.some(h=>h.slot===player.slot)) throw Error('请先返回营地或农场')
          farm=structuredClone(room.farm)
          applyPet(farm,data)
          farm.version++
        } else if (action === 'foundry') {
          if (player.zone!=='mine' || room.cave.heroes.some(h=>h.slot===player.slot)) throw Error('请先返回矿工营地')
          farm=structuredClone(room.farm)
          applyFoundry(farm,data)
          farm.version++
        } else if (action === 'chimes') {
          if (player.zone !== 'town') throw Error('请先前往汀铃镇钟楼')
          farm = structuredClone(room.farm)
          applyChimes(farm,data,clockAt(farm,now))
          farm.version++
        } else if (action === 'rest') {
          const { target, cycle } = data
          if (!Number.isInteger(target) || target<0 || target>3 || cycle!==clockAt(room.farm,now).cycle) {
            throw Error('当前时段已更新，请重新选择')
          }
          const wait = restWait(room.farm,now,target)
          if (wait) throw Error('请在 '+wait+' 秒后再等到次日')
          client.vote = {target,cycle,until:now+30000}
          const voters = [...room.clients].filter(c => c.vote?.target===target && c.vote.cycle===cycle && c.vote.until>now)
          if (voters.length < room.clients.size) {
            broadcast(room,'vote',{target,cycle,slots:voters.map(c=>c.player.slot),until:Math.min(...voters.map(c=>c.vote.until))})
            return res.writeHead(204).end()
          }
          for (const c of room.clients) c.vote = null
          farm = structuredClone(room.farm)
          advance(farm,now,target)
          farm.version++
        } else if (action === 'reel') {
          const delay = now - client.bite
          const hooked = client.bite && delay >= 0 && delay < 1800
          client.bite = 0
          if (!hooked) throw Error('鱼跑掉了，再试一次吧')
          farm = structuredClone(room.farm)
          const fish = Math.random() < (hasStamp(farm,1) ? 0.35 : 0.2) ? 1 : 0
          farm.catches[fish]++
          change(farm,'fish',1)
          farm.coins += fishReward(room.farm,fish)
          farm.version++
        } else {
          farm = apply(room.farm, data, now, player.zone)
        }
      } catch (error) {
        return res.writeHead(409).end(error.message)
      }
      persist(room,now,farm)
      room.farm = farm
      broadcast(room, 'farm', { farm, now, slot:player.slot, action, index:data.index, npc:data.npc, id:data.id })
    }
    res.writeHead(204).end()
  }

  const server = createServer((req,res) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'")
    res.setHeader('Referrer-Policy','no-referrer')
    const url = URL.parse(req.url, 'http://localhost')
    if (!url) return res.writeHead(400).end()
    if (req.method === 'POST' && url.pathname === '/action') {
      command(req,res).catch(error => {
        console.error(error)
        res.writeHead(500).end('存档失败，请重试')
      })
      return
    }
    if (req.method === 'GET' && url.pathname === '/events') {
      const oldClock=!url.searchParams.has('clock') && req.headers.accept?.includes('text/event-stream')
      try { return connect(url.searchParams.get('room'), res, oldClock) }
      catch (error) {
        console.error(error)
        return res.writeHead(500).end('暂时无法读取存档')
      }
    }
    const file = files.get(url.pathname === '/' ? '/index.html' : url.pathname)
    if (!file || req.method !== 'GET') return res.writeHead(404).end()
    if (file.type.startsWith('text/html')) res.setHeader('Link',preloads)
    res.setHeader('ETag',file.etag)
    res.setHeader('Cache-Control',file.immutable?'public, max-age=31536000, immutable':'no-cache')
    if (req.headers['if-none-match'] === file.etag) return res.writeHead(304).end()
    res.writeHead(200, {'Content-Type':file.type}).end(file.data)
  })
  const timer = setInterval(() => {
    const now = Date.now()
    for (const {res,oldClock,room} of sessions.values()) {
      if (oldClock) write(res,frame('farm',legacySnapshot({now,farm:room.farm,action:'clock'})))
      else write(res,': ping\n\n')
    }
    for (const room of rooms.values()) {
      if (now-room.savedAt >= 60000) checkpoint(room,now)
    }
  }, 15000)
  const simulation=setInterval(()=>{
    const now=Date.now()
    for (const room of rooms.values()) {
      if (!room.cave.level) continue
      try { runMine(room,now) }
      catch (error) { console.error('矿层结算失败',error) }
    }
  },100)
  // systemd sends SIGTERM to both the standalone server and the loopback
  // launcher. Close SSE explicitly so long-lived connections cannot hold up
  // shutdown, and let the normal close path flush the last calendar interval.
  let forceClose
  function shutdown() {
    if (!server.listening) return
    server.close()
    for (const {res} of sessions.values()) {
      res.shouldKeepAlive=false
      res.end('retry: 1500\n\n')
    }
    server.closeIdleConnections()
    forceClose=setTimeout(()=>server.closeAllConnections(),2000).unref()
  }
  server.once('listening',()=>{
    process.once('SIGTERM',shutdown)
    process.once('SIGINT',shutdown)
  })
  server.on('close', () => {
    process.off('SIGTERM',shutdown)
    process.off('SIGINT',shutdown)
    clearTimeout(forceClose)
    clearInterval(simulation)
    clearInterval(timer)
    for (const room of rooms.values()) checkpoint(room, Date.now())
    rooms.clear()
    db.close()
  })
  return server
}

if (import.meta.main) {
  const directory = process.env.FARM_DATA || 'data'
  mkdirSync(directory, {recursive:true})
  const port = Number(process.env.PORT || 3000)
  createFarmServer(directory+'/farms.sqlite').listen(port, '0.0.0.0', () => console.log('湖畔小筑已启动', port))
}
