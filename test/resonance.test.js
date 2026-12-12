import test from 'node:test'
import assert from 'node:assert/strict'
import { newFarm } from '../farm.js'
import { emptyCave, mineCommand, stepCave } from '../delve.js'
import { cast, inDanger, threat, perfectWindow } from '../public/hazards.js'

function expedition(party=[0],levels) {
  const farm=newFarm()
  if (levels) farm.pets.levels=levels
  const cave=emptyCave()
  let now=farm.dawn
  function update(fn) {
    const before=structuredClone(farm)
    const save=fn()
    if (save) assert.notDeepEqual(farm,before)
    else assert.deepEqual(farm,before)
    return save
  }
  function act(op,fields={},slot=0) {
    return update(()=>mineCommand(cave,farm,slot,{op,id:cave.id,...fields},now))
  }
  function step(ms=100) {
    now+=ms
    return update(()=>stepCave(cave,farm,now))
  }
  party.forEach((pet,slot)=>act('enter',{level:1,pet},slot))
  return {cave,farm,act,step,time:()=>now,hero:cave.heroes[0]}
}

test('巨像三段招式依次轮换，激怒后缩短预警并收窄地鸣安全区',()=>{
  for (const [level,cycle] of [
    [5,['smash','ring']],
    [10,['cross','smash','ring']],
    [15,['ring','cross','rush','smash']]
  ]) {
    const boss={kind:3,x:40,y:35,hp:40,max:40}
    const hero={x:50,y:44}
    const normal=cycle.map(()=>cast(boss,hero,level,0))
    boss.hp=20
    const enraged=cycle.map(()=>cast(boss,hero,level,100))
    assert.deepEqual(normal.map(c=>c.shape),cycle)
    assert.deepEqual(enraged.map(c=>c.shape),cycle)
    for (let i=0;i<cycle.length;i++) assert.ok(enraged[i].wait<normal[i].wait)
    const edge={x:boss.x+10,y:boss.y}
    assert.equal(inDanger(normal[cycle.indexOf('ring')],edge),false)
    assert.equal(inDanger(enraged[cycle.indexOf('ring')],edge),true)
  }
})

test('冲刺按斜向矩形判定，裂隙在四角留空，重叠预警只取即将击中的一招',()=>{
  const hero={x:50,y:50}
  const rush=cast({kind:2,x:40,y:40},hero,2,0)
  assert.equal(inDanger(rush,{x:65,y:65}),true)
  assert.equal(inDanger(rush,{x:66,y:66}),false)
  assert.equal(inDanger(rush,{x:55,y:45}),false)
  const cross=cast({kind:3,x:45,y:45,hp:30,max:30},hero,10,0)
  assert.equal(inDanger(cross,{x:82,y:55}),true)
  assert.equal(inDanger(cross,{x:50,y:18}),true)
  assert.equal(inDanger(cross,{x:50,y:17}),false)
  assert.equal(inDanger(cross,{x:56,y:56}),false)
  const miss=cast({kind:0},{x:35,y:35},2,0)
  const cave={enemies:[cross,miss,rush].map(wind=>({wind}))}
  assert.equal(threat(cave,hero,0),rush)
  assert.equal(threat(cave,hero,rush.at+1),cross)
  assert.equal(threat(cave,hero,cross.at+1),null)
})

test('地鸣伤害只落在预警环中，内圈队员安全',()=>{
  const {cave,hero,step,time}=expedition([0,0])
  const boss=cave.enemies[0]
  const other=cave.heroes[1]
  Object.assign(boss,{kind:3,x:50,y:50})
  Object.assign(hero,{x:50,y:50,immune:0})
  Object.assign(other,{x:50,y:66,immune:0})
  boss.wind=cast(boss,other,15,time())
  const w=boss.wind
  step(w.wait)
  assert.equal(hero.hp,40)
  assert.ok(other.hp<40)
  assert.deepEqual(cave.events.find(e=>e.type==='blast').shape,w)
})

function dodge(remaining,offset=0) {
  const run=expedition()
  const {cave,hero,act,time}=run
  const e=cave.enemies[0]
  Object.assign(e,{x:hero.x+10,y:hero.y,hp:25,max:25})
  e.wind=cast(e,{x:hero.x+offset,y:hero.y},1,time())
  e.wind.at=time()+remaining
  act('dash',{x:-1,y:0,perfect:true})
  return run
}

test('完美闪避要求人在有效预警内且时机正确，奖励仅强化下一次鸣铃',()=>{
  assert.equal(perfectWindow,450)
  for (const [ms,offset] of [[451,0],[-1,0],[100,10]]) {
    const {hero}=dodge(ms,offset)
    assert.equal(hero.counter,0)
    assert.equal(hero.bond,40)
  }
  const {cave,hero,act,time,step}=dodge(450)
  const enemy=cave.enemies[0]
  assert.equal(hero.counter,time()+4500)
  assert.equal(hero.bond,80)
  const x=hero.x
  act('aim',{target:enemy.id})
  step()
  assert.equal(hero.x,x,'反击在普通鸣铃射程之外立即触发')
  assert.equal(enemy.hp,15)
  assert.equal(hero.counter,0)
  assert.equal(hero.bond,90)
  assert.equal(enemy.wind,null)
  enemy.x=hero.x+10
  step(600)
  assert.equal(enemy.hp,10)
  assert.equal(hero.bond,100)
})

test('强化时间过去后鸣铃恢复常规距离和伤害',()=>{
  const {cave,hero,act,step}=dodge(300)
  const e=cave.enemies[0]
  e.wind=null
  step(4501)
  const x=hero.x
  act('aim',{target:e.id})
  step()
  assert.ok(hero.x>x)
  assert.equal(e.hp,25)
  e.x=hero.x+10
  step()
  assert.equal(e.hp,20)
})
