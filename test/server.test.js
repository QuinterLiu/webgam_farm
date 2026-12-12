import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createFarmServer } from '../server.js'

async function start(t, file = ':memory:') {
  const server = createFarmServer(file)
  server.listen(0, '127.0.0.1')
  await once(server,'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  const close = () => {
    server.closeAllConnections()
    server.close()
  }
  t.after(() => { if (server.listening) close() })
  async function join(id = 'abcdefgh1234') {
    const response = await fetch(base+'/events?room='+id)
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    async function read(event) {
      while (true) {
        while (!buffer.includes('\n\n')) {
          const {value,done} = await reader.read()
          if (done) throw Error('stream ended')
          buffer += value
        }
        const line = buffer.slice(0,buffer.indexOf('\n\n'))
        buffer = buffer.slice(line.length+2)
        if (line.startsWith('event: '+event+'\n')) return JSON.parse(line.split('data: ')[1])
      }
    }
    const {token, farm} = await read('welcome')
    const act = data => fetch(base+'/action',{method:'POST',headers:{'x-session':token},body:JSON.stringify(data)})
    return {farm, read, act, disconnect:()=>reader.cancel()}
  }
  return {join, close, base}
}

test('并发收获只结算一次，同房广播，跨房隔离，重启读档', {timeout:5000}, async t => {
  const dir = mkdtempSync(tmpdir()+'/farm-')
  const file = dir+'/test.db'
  const {join, close} = await start(t,file)
  const players = await Promise.all([join(),join()])
  const results = await Promise.all(players.map(p => p.act({action:'harvest', index:0})))
  assert.deepEqual(results.map(r=>r.status).sort(),[204,409])
  for (const p of players) assert.equal((await p.read('farm')).farm.stock[0],1)
  assert.equal((await join('different123')).farm.stock[0],0)
  close()
  const second = await start(t,file)
  assert.equal((await second.join()).farm.stock[0],1)
  second.close()
  rmSync(dir,{recursive:true})
})

test('在线成员、聊天和操作权限', {timeout:5000}, async t => {
  const {join, base} = await start(t)
  const a = await join()
  const b = await join()
  assert.equal((await b.read('players')).length,2)
  await a.act({action:'say',text:'一起种田'})
  assert.equal((await b.read('chat')).text,'一起种田')
  assert.equal((await fetch(base+'/action',{method:'POST'})).status,401)
  assert.equal((await fetch(base+'/events?room=bad')).status,400)
})

test('抛竿只通知本人，提前收竿和伪造鱼获均无效', {timeout:5000}, async t => {
  const {join} = await start(t)
  const a = await join()
  const b = await join()
  assert.equal((await b.act({action:'reel',fish:1})).status,409)
  assert.equal((await a.act({action:'cast'})).status,204)
  const {wait} = await a.read('cast')
  assert.ok(wait>=2000 && wait<5500)
  await new Promise(resolve=>setTimeout(resolve,60))
  assert.equal((await a.act({action:'reel'})).status,409)
  assert.equal((await join()).farm.coins,30)
})

test('升级前的农场保留库存并补齐新功能默认值', async t => {
  const { DatabaseSync } = await import('node:sqlite')
  const dir = mkdtempSync(tmpdir()+'/oldfarm-')
  const file = dir+'/old.db'
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE farms (id TEXT PRIMARY KEY, state TEXT NOT NULL)')
  const old = {plots:Array(24).fill(null),coins:165,stock:[3,4,5],round:3,picked:20,version:20}
  db.prepare('INSERT INTO farms VALUES (?,?)').run('abcdefgh1234',JSON.stringify(old))
  db.close()
  const {join,close} = await start(t,file)
  const player = await join()
  assert.deepEqual(player.farm.stock,old.stock)
  assert.equal(player.farm.round,3)
  assert.deepEqual(player.farm.catches,[0,0])
  assert.equal((await player.act({action:'upgrade'})).status,204)
  assert.equal((await player.read('farm')).farm.coins,45)
  close()
  rmSync(dir,{recursive:true})
})

test('浏览器重用未变更的场景图，存档不可由网页下载', async t => {
  const {base} = await start(t)
  for (const scene of ['lake','summer','autumn','winter']) {
    const url = base+'/'+scene+'.png'
    const image = await fetch(url)
    assert.equal(image.headers.get('content-type'),'image/png')
    const bytes = new DataView(await image.arrayBuffer())
    assert.equal(bytes.getUint32(16),1254)
    assert.equal(bytes.getUint32(20),1254)
    const cached = await fetch(url,{headers:{'If-None-Match':image.headers.get('etag')}})
    assert.equal(cached.status,304)
  }
  assert.equal((await fetch(base+'/data/farms.sqlite')).status,404)
})

test('分区移动与多人休息需要全员同意，旧票不能连跳', {timeout:5000}, async t => {
  const {join} = await start(t)
  const a = await join()
  const b = await join()
  await b.read('players')
  assert.equal((await a.act({action:'travel',zone:'town'})).status,204)
  assert.deepEqual((await b.read('players')).map(p=>p.zone),['town','farm'])
  const vote = {action:'rest',target:3,cycle:0}
  await b.act(vote)
  assert.deepEqual((await b.read('vote')).slots,[1])
  await new Promise(resolve=>setTimeout(resolve,50))
  await a.act(vote)
  const snapshot = await b.read('farm')
  assert.equal(snapshot.now - snapshot.farm.dawn,15*25000)
  assert.equal((await b.act(vote)).status,409)
})

test('两个玩家同时选择不同剧情分支，只有一次结算', {timeout:5000},async t=>{
  const {join}=await start(t)
  const clients=await Promise.all([join(),join()])
  await Promise.all(clients.map(c=>c.act({action:'travel',zone:'town'})))
  await new Promise(resolve=>setTimeout(resolve,60))
  const outcomes=await Promise.all(clients.map((c,choice)=>c.act({action:'quest',kind:'main',npc:0,index:0,choice})))
  assert.deepEqual(outcomes.map(r=>r.status).sort(),[204,409])
  for (const c of clients) {
    const {farm}=await c.read('farm')
    assert.equal(farm.coins,38)
    assert.deepEqual(farm.main,[outcomes.findIndex(r=>r.status===204)])
  }
})

// Retry only a request explicitly refused by the 30 ms action throttle.
// Wait for SSE snapshots rather than estimating travel and combat durations.
async function command(client, data, status=204) {
  let res=await client.act(data)
  if (res.status===429) {
    await res.text()
    await delay(40)
    res=await client.act(data)
  }
  assert.equal(res.status,status,await res.text())
}

async function nextCave(client, match=()=>true) {
  while (true) {
    const {cave}=await client.read('cave')
    if (match(cave)) return cave
  }
}

const toCamp={action:'travel',zone:'mine'}

test('矿洞入口核验所在地图、升降梯和层号，离线移除队员，空队回营', {timeout:6000},async t=>{
  const {join}=await start(t)
  const a=await join(), b=await join()
  const enter={action:'mine',op:'enter',id:0,level:1}
  await command(a,enter,409)
  await command(a,toCamp)
  const camp=await nextCave(a)
  assert.equal(camp.level,0)
  await command(a,{...enter,id:camp.id,level:6},409)
  await command(a,{...enter,id:camp.id})
  const first=await nextCave(a)
  assert.equal(first.level,1)
  await command(b,toCamp)
  const seen=await nextCave(b)
  assert.deepEqual(seen.rocks,first.rocks)
  const aim={action:'mine',op:'aim',target:first.rocks[0].id,id:first.id}
  await command(b,aim,409) // observing from camp
  await command(b,{...enter,id:seen.id})
  await command(b,{...aim,id:camp.id},409)
  for (const client of [a,b]) {
    const team=await nextCave(client,c=>c.heroes.length===2)
    assert.equal(team.id,first.id)
    assert.deepEqual(team.heroes.map(h=>h.slot),[0,1])
    assert.ok(team.heroes.every(h=>!h.aim))
  }
  await b.disconnect()
  const solo=await nextCave(a,c=>c.heroes.length===1)
  assert.equal(solo.heroes[0].slot,0)
  await command(a,{action:'mine',op:'leave',id:solo.id})
  const done=await nextCave(a,c=>!c.level)
  assert.equal(done.summary.result,'leave')
  assert.notEqual(done.id,first.id)
  await command(a,{...enter,id:first.id},409)
})

test('双人同矿同敌只结算一次，农场伙伴同步掉落，重启保留所得并隔离房间', {timeout:15000},async t=>{
  const dir=mkdtempSync(tmpdir()+'/farm-mine-')
  t.after(()=>rmSync(dir,{recursive:true}))
  const file=dir+'/test.db'
  const {join,close}=await start(t,file)
  const a=await join(), b=await join(), farmer=await join()
  const miners=[a,b]
  for (const client of miners) {
    await command(client,toCamp)
    const camp=await nextCave(client)
    await command(client,{action:'mine',op:'enter',id:camp.id,level:1})
  }
  const team=await nextCave(a,c=>c.heroes.length===2)
  const rock=team.rocks.find(r=>r.kind===1)
  const enemy=team.enemies.find(e=>e.kind===1)
  const aim=target=>({action:'mine',op:'aim',target,id:team.id})
  const together=target=>Promise.all(miners.map(client=>command(client,aim(target))))
  async function sharedPickup() {
    const [host,guest,atHome]=await Promise.all([a,b,farmer].map(c=>c.read('farm')))
    assert.equal(host.action,'mine')
    assert.deepEqual(guest,host)
    assert.deepEqual(atHome,host)
    const [mine,other]=await Promise.all(miners.map(c=>nextCave(c)))
    assert.deepEqual(other,mine)
    assert.equal(mine.events.filter(e=>e.type==='loot').length,1)
    return {farm:host.farm,cave:mine}
  }
  await together(rock.id)
  const mined=await sharedPickup()
  assert.equal(mined.farm.mine.rocks,1)
  assert.equal(mined.farm.bag.ore,(a.farm.bag.ore??0)+2)
  assert.equal(mined.cave.rocks.some(r=>r.id===rock.id),false)
  await command(a,aim(rock.id),409)
  await together(enemy.id)
  const won=await sharedPickup()
  assert.equal(won.farm.mine.slain,1)
  assert.equal(won.farm.coins,a.farm.coins+5)
  assert.equal(won.farm.version,a.farm.version+2)
  assert.equal(won.cave.enemies.some(e=>e.id===enemy.id),false)
  await command(b,aim(enemy.id),409)
  const other=await join('different123')
  assert.deepEqual(other.farm.mine,a.farm.mine)
  assert.deepEqual(other.farm.bag,a.farm.bag)
  await command(other,toCamp)
  assert.equal((await nextCave(other)).level,0)
  close()
  const second=await start(t,file)
  const rejoined=await second.join()
  assert.deepEqual(rejoined.farm,won.farm)
  await command(rejoined,toCamp)
  assert.equal((await nextCave(rejoined)).level,0)
})

test('升级矿洞存档保留原进度，跨客户端邀请只扣一次，重启后仍可出战', {timeout:6000},async t=>{
  const { DatabaseSync }=await import('node:sqlite')
  const { newFarm }=await import('../farm.js')
  const dir=mkdtempSync(tmpdir()+'/farm-pet-')
  const file=dir+'/test.db'
  t.after(()=>rmSync(dir,{recursive:true}))
  const old=newFarm()
  delete old.pets
  Object.assign(old.mine,{best:5,shards:11,lamp:2})
  old.bag.fish=2
  const db=new DatabaseSync(file)
  db.exec('CREATE TABLE farms (id TEXT PRIMARY KEY, state TEXT NOT NULL)')
  db.prepare('INSERT INTO farms VALUES (?,?)').run('abcdefgh1234',JSON.stringify(old))
  db.close()
  const {join,close}=await start(t,file)
  const a=await join(), b=await join()
  const pets={levels:[1,0,0],trips:[0,0,0]}
  assert.deepEqual(a.farm,{...old,pets})
  const invite={action:'pet',id:1,index:0}
  const results=await Promise.all([a.act(invite),b.act(invite)])
  assert.deepEqual(results.map(r=>r.status).sort(),[204,409])
  const after=(await a.read('farm')).farm
  assert.deepEqual((await b.read('farm')).farm,after)
  assert.equal(after.bag.fish,1)
  assert.equal(after.bag.reed,old.bag.reed-1)
  assert.deepEqual(after.pets.levels,[1,1,0])
  close()

  const restarted=await start(t,file)
  const c=await restarted.join()
  assert.deepEqual(c.farm,after)
  await command(c,toCamp)
  const camp=await nextCave(c)
  await command(c,{action:'mine',op:'enter',level:6,id:camp.id,pet:1})
  assert.equal((await nextCave(c)).heroes[0].pet,1)
  await command(c,{action:'pet',id:1,index:1},409)
  restarted.close()
})

test('刚入矿就能选定目标，首个鸣铃指令不被换层操作吞掉', {timeout:5000},async t=>{
  const {join}=await start(t)
  const a=await join()
  await command(a,toCamp)
  await nextCave(a)
  await command(a,{action:'mine',op:'enter',level:1,id:0})
  const aim=await a.act({action:'mine',op:'aim',id:1,target:'e0'})
  assert.equal(aim.status,204)
  const first=await nextCave(a,cave=>cave.heroes[0]?.aim==='e0')
  assert.equal(first.level,1)
})
