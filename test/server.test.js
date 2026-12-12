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
