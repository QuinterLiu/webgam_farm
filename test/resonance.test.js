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

test('不能携带尚未邀请的伙伴，也不能靠请求参数伪造默契或技能',()=>{
  const {act,hero,cave}=expedition()
  for (const pet of [1,2,'0',-1,3,null]) assert.throws(()=>act('enter',{pet},1))
  assert.equal(cave.heroes.length,1)
  assert.equal(hero.pet,0)
  assert.throws(()=>act('assist',{bond:100,pet:2}))
  assert.equal(hero.bond,40)
  hero.bond=100
  assert.throws(()=>act('assist',{pet:2}))
  assert.equal(hero.bond,100,'全员满血时不耗费治疗')
  hero.hp=20
  act('assist',{pet:2})
  assert.equal(hero.hp,28)
  assert.equal(hero.bond,0)
  assert.throws(()=>act('assist'))
  assert.equal(cave.enemies.length,2)
})

test('春露治疗在场队员，护盾取较高值，倒地者仍需救援',()=>{
  const {cave,hero,act}=expedition([0,0,0],[3,0,0])
  const [,b,c]=cave.heroes
  Object.assign(hero,{bond:100,shield:8,hp:35})
  b.hp=10
  c.hp=0
  act('assist')
  assert.deepEqual(cave.heroes.map(h=>[h.hp,h.shield]),[[40,8],[26,6],[0,0]])
  assert.equal(b.bond,40)
  hero.bond=100
  act('assist')
  assert.deepEqual([b.hp,b.shield],[40,6])
  hero.bond=100
  assert.throws(()=>act('assist'))
  assert.equal(hero.bond,100)
})

test('霜息中断已锁定的攻击，冻结全场并给全队恢复精力，震波不会缩短冻结',()=>{
  const {hero,cave,act,time,step}=expedition([1,0],[1,3,0])
  const b=cave.heroes[1]
  Object.assign(hero,{bond:100,energy:50})
  b.energy=92
  for (const e of cave.enemies) {
    Object.assign(e,{x:hero.x+3,y:hero.y,hp:30,max:30,next:0})
    e.wind=cast(e,hero,1,time())
  }
  const thaw=time()+2700
  act('assist')
  assert.deepEqual(cave.heroes.map(h=>h.energy),[75,100])
  assert.equal(hero.bond,0)
  assert.ok(cave.enemies.every(e=>!e.wind && e.stun===thaw))
  act('pulse')
  step(2600)
  assert.ok(cave.enemies.every(e=>!e.wind && e.stun===thaw))
  step(100)
  assert.ok(cave.enemies.every(e=>e.wind))
})

test('星火先伤及全场再追击最近的幸存者，追击击退只入库一次',()=>{
  const {cave,hero,farm,act}=expedition([2],[1,0,3])
  const [a,b]=cave.enemies
  Object.assign(a,{x:hero.x,y:hero.y,hp:13,max:13})
  Object.assign(b,{hp:13,max:13})
  hero.bond=100
  const before=farm.coins
  assert.ok(act('assist'))
  assert.deepEqual(cave.enemies,[b])
  assert.equal(b.hp,1)
  assert.equal(farm.coins,before+4)
  assert.equal(farm.mine.slain,1)
  assert.throws(()=>act('assist'))
  assert.equal(farm.coins,before+4)
  hero.bond=100
  act('assist')
  assert.equal(farm.coins,before+9)
  assert.equal(farm.mine.slain,2)
  hero.bond=100
  assert.throws(()=>act('assist'))
  assert.equal(hero.bond,100)
})

function mine(run,kind) {
  const {act,hero,cave,step}=run
  const rock=cave.rocks.find(r=>r.kind===kind)
  Object.assign(hero,{x:rock.x,y:rock.y})
  act('aim',{target:rock.id})
  for (let i=0;i<25 && rock.hp;i++) step()
  assert.equal(rock.hp,0)
}

test('灰岩叠盾上限八点，护盾全挡小伤害，剩余伤害再扣生命',()=>{
  const run=expedition()
  const {cave,hero,step,time}=run
  hero.shield=6
  mine(run,0)
  assert.equal(hero.shield,8)
  assert.equal(hero.bond,65)
  const e=cave.enemies[0]
  hero.immune=0
  for (const kind of [0,2]) {
    e.kind=kind
    e.wind=cast(e,hero,1,time())
    step(e.wind.wait)
    if (!kind) assert.deepEqual([hero.hp,hero.shield],[40,4])
  }
  assert.deepEqual([hero.hp,hero.shield],[38,0])
})

test('铜矿碎裂才给强化鸣铃，星晶矿刷新震波并回精力',()=>{
  const run=expedition()
  const {hero,cave,time,step,act}=run
  const ore=cave.rocks.find(r=>r.kind===1)
  Object.assign(hero,{x:ore.x,y:ore.y})
  act('aim',{target:ore.id})
  step()
  assert.deepEqual([hero.bond,hero.counter],[40,0])
  mine(run,1)
  assert.equal(hero.counter,time()+4500)
  assert.equal(hero.bond,65)
  run.farm.mine.pick=3
  hero.next=0
  hero.pulse=time()+3000
  hero.energy=40
  mine(run,2)
  assert.equal(hero.pulse,0)
  assert.equal(hero.bond,90)
  assert.ok(hero.energy>=65 && hero.energy<66)
})

test('同队同种伙伴每层只成长一次，个人默契跨层保留',()=>{
  const run=expedition([0,0,2],[1,1,3])
  const {cave,hero,farm,act,step}=run
  farm.mine.pick=3
  mine(run,0)
  mine(run,1)
  assert.deepEqual(farm.pets.trips,[0,0,0])
  cave.heroes[2].bond=100
  assert.ok(act('assist',{},2))
  assert.equal(cave.gate.open,true)
  assert.deepEqual(farm.pets.trips,[1,0,1])
  mine(run,2)
  assert.deepEqual(farm.pets.trips,[1,0,1])
  assert.equal(hero.bond,100)
  act('aim',{target:'gate'})
  for (let i=0;i<30 && cave.level===1;i++) step()
  assert.equal(cave.level,2)
  assert.deepEqual(cave.heroes.map(h=>h.bond),[100,40,0])
  assert.deepEqual(farm.pets.trips,[1,0,1])
})

test('同层回营换伴保留个人默契、伤势和冷却，不会补满或额外发奖',()=>{
  const {cave,act,hero}=expedition([0,1],[1,1,1])
  hero.bond=20
  hero.hp=17
  act('dash')
  act('leave')
  const saved=structuredClone(cave.away[0])
  act('enter',{pet:2})
  assert.deepEqual(cave.heroes.find(h=>!h.slot),{...saved,pet:2})
  assert.throws(()=>act('assist'),/默契未满/)
})
