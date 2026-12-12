import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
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
    return {farm, read, act}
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
