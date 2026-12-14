import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyCave, mineCommand, stepCave, withdraw } from '../delve.js'
import { newFarm } from '../farm.js'
import { count } from '../public/items.js'
import { bounds, closest, distance, dodgeCost, maxLife, pulseCost } from '../public/mine-rules.js'

// Advance the authoritative clock without sockets or real-time waits. Check the
// persistence signal on every step, including kills caused by an instant pulse.
function expedition(t) {
  t.mock.method(Math,'random',()=>.375)
  const farm = newFarm()
  const cave = emptyCave()
  let now = farm.dawn
  function update(fn) {
    const before = JSON.stringify(farm)
    const save = fn()
    assert.equal(save,JSON.stringify(farm)!==before,'存档标记与农场变更不符')
    return save
  }
  function act(op,args={},slot=0) {
    return update(()=>mineCommand(cave,farm,slot,{id:cave.id,op,...args},now))
  }
  function tick() {
    now+=100
    return update(()=>stepCave(cave,farm,now))
  }
  function until(done,limit=200) {
    for (let i=0;i<limit && !done();i++) tick()
    assert.ok(done(),'第 '+cave.level+' 层超时')
  }
  return {farm,cave,act,tick,until,clock:()=>now}
}

test('矿洞只允许已解锁的起点，拒绝跨层旧操作和伪造目标',t=>{
  const {farm,cave,act,tick} = expedition(t)
  for (const level of [0,2,6,11,15,'1',null]) assert.throws(()=>act('enter',{level}))
  assert.throws(()=>act('pulse'))
  act('enter',{level:1})
  const [hero] = cave.heroes
  assert.equal(hero.hp,maxLife(farm.mine))
  assert.throws(()=>act('enter',{level:1}))
  assert.throws(()=>act('aim',{target:'gate'}))
  assert.throws(()=>act('aim',{target:'h0'}))
  assert.throws(()=>act('aim',{target:'r99'}))
  assert.throws(()=>act('aim',{target:'e0',id:cave.id-1}))
  assert.throws(()=>act('go',{x:'3',y:3}))
  assert.throws(()=>act('go',{x:0,y:Infinity}))
  const from = {...hero}
  act('go',{x:-40,y:-20})
  assert.deepEqual(hero.goal,{x:bounds.left,y:bounds.top})
  tick()
  assert.ok(hero.x<from.x && hero.x>bounds.left)
  act('stop')
  const stopped = hero.x
  tick()
  assert.equal(hero.x,stopped)
})

test('震波按范围和冷却判定，多人同时攻击只掉落一次',t=>{
  const {farm,cave,act} = expedition(t)
  act('enter',{level:1})
  act('enter',{},1)
  const [slime,bat] = cave.enemies
  const [a,b] = cave.heroes
  const before = farm.coins
  Object.assign(bat,{x:b.x,y:b.y-5})
  act('pulse',{damage:999,range:999})
  assert.equal(a.energy,100-pulseCost)
  assert.equal(slime.hp,slime.max)
  assert.equal(farm.mine.slain,1)
  assert.throws(()=>act('pulse'))
  assert.throws(()=>act('aim',{target:bat.id},1))
  act('pulse',{},1)
  assert.equal(farm.mine.slain,1)
  assert.equal(farm.coins,before+cave.found.coins)
  assert.equal(cave.found.coins,5)
  assert.equal(cave.gate.open,false)
})

test('同层未开梯先撤退也不能重复拿首杀金币，已通关楼层按重玩结算',t=>{
  const {farm,cave,act}=expedition(t)
  for (const amount of [5,1]) {
    act('enter',{level:1})
    const hero=cave.heroes[0]
    Object.assign(cave.enemies[1],{x:hero.x,y:hero.y-5})
    const before=farm.coins
    act('pulse')
    assert.equal(farm.coins-before,amount)
    assert.deepEqual(farm.mine.paid,['e1'])
    assert.equal(cave.found.coins,amount)
    act('leave')
  }
  farm.mine.best=1
  delete farm.mine.paid
  act('enter',{level:1})
  const hero=cave.heroes[0]
  Object.assign(cave.enemies[0],{x:hero.x,y:hero.y-5,hp:1})
  act('pulse')
  assert.equal(cave.found.coins,1)
})

test('共同开采的铜矿只入库一次，撤退保留已得物品',t=>{
  const {farm,cave,act,until} = expedition(t)
  act('enter',{level:1})
  act('enter',{},1)
  const rock = cave.rocks.find(r=>r.kind===1)
  for (const slot of [0,1]) act('aim',{target:rock.id},slot)
  assert.equal(count(farm,'ore'),0)
  until(()=>cave.broken===1)
  assert.equal(count(farm,'ore'),2)
  assert.equal(farm.mine.rocks,1)
  assert.throws(()=>act('aim',{target:rock.id}))
  withdraw(cave,0)
  assert.equal(cave.level,1)
  act('leave',{},1)
  assert.equal(cave.level,0)
  assert.equal(cave.summary.result,'leave')
  assert.equal(cave.summary.found.ore,2)
  assert.equal(count(farm,'ore'),2)
})

test('料理从共享背包扣除，满血不会消耗，倒地须等救援',t=>{
  const {farm,cave,act,until} = expedition(t)
  act('enter',{level:1})
  act('enter',{},1)
  const [a,b] = cave.heroes
  farm.bag.tea=1
  assert.throws(()=>act('food'))
  a.hp--
  act('food')
  assert.equal(a.hp,maxLife(farm.mine))
  assert.equal(count(farm,'tea'),0)
  b.hp=0
  assert.throws(()=>act('food',{},1))
  assert.throws(()=>act('pulse',{},1))
  assert.throws(()=>act('go',{x:5,y:10},1))
  act('aim',{target:b.id})
  assert.equal(b.hp,0)
  until(()=>b.hp>0)
  assert.ok(b.hp<=maxLife(farm.mine))
  assert.throws(()=>act('aim',{target:b.id}))
  act('go',{x:50,y:74},1)
})

test('怪物蓄力时锁定落点，走位和闪避都能避开伤害，原地停留会倒地',t=>{
  const {farm,cave,act,until,tick,clock} = expedition(t)
  act('enter',{level:1})
  const [hero] = cave.heroes
  until(()=>cave.enemies.some(e=>e.wind))
  const warning = cave.enemies.find(e=>e.wind).wind
  const hp=hero.hp
  assert.equal(hp,maxLife(farm.mine))
  assert.equal(distance(hero,warning),0)
  const walking = structuredClone(cave)
  const dodging = structuredClone(cave)
  mineCommand(walking,farm,0,{op:'go',x:80,y:hero.y,id:cave.id},clock())
  while (clock()<warning.at) {
    if (warning.at-clock()<=100) {
      const evade = ()=>mineCommand(dodging,farm,0,{op:'dash',x:1,y:0,id:cave.id},clock())
      evade()
      assert.throws(evade)
      assert.equal(dodging.heroes[0].energy,100-dodgeCost)
    }
    tick()
    stepCave(walking,farm,clock())
    stepCave(dodging,farm,clock())
    if (clock()<warning.at) assert.equal(hero.hp,hp)
  }
  assert.ok(hero.hp<hp)
  for (const other of [walking,dodging]) {
    assert.ok(distance(other.heroes[0],warning)>warning.size)
    assert.equal(other.heroes[0].hp,hp)
  }
  until(()=>!cave.level,600)
  assert.equal(cave.summary.result,'down')
  assert.equal(farm.mine.best,0)
  assert.throws(()=>act('food'))
})

for (const repeat of [false,true]) test((repeat?'重玩':'首次')+'组队下完十五层，普通层、首领和终点均按对应奖励只结算一次',t=>{
  const {farm,cave,act,until,clock} = expedition(t)
  if (repeat) Object.assign(farm.mine,{best:15,clears:1})
  const start = farm.coins
  let foes=0, mined=0, earned=0
  for (let slot=0;slot<4;slot++) act('enter',{level:1},slot)
  for (let level=1;level<=15;level++) {
    assert.equal(cave.level,level)
    const boss=level%5===0
    assert.equal(cave.enemies.some(e=>e.kind===3),boss)
    assert.equal(cave.need,boss?1:2)
    foes+=cave.enemies.length
    earned+=cave.enemies.reduce((coins,e)=>{
      if (repeat) return coins+(e.kind===3 ? 6 : 1)
      return coins+(e.kind===3 ? 30 : 4+e.kind)
    },0)
    // Each player picks a nearby target. No direct health, position or gear edits.
    until(()=>{
      for (const h of cave.heroes) {
        if (!h.hp || !cave.enemies.length) continue
        const enemy=closest(h,cave.enemies)
        if (h.pulse<=clock() && h.energy>=pulseCost && distance(h,enemy)<=22) {
          act('pulse',{},h.slot)
        } else if (!h.aim) {
          act('aim',{target:enemy.id},h.slot)
        }
      }
      return cave.enemies?.length===0
    })
    assert.equal(cave.gate.open,false)
    assert.equal(farm.mine.slain,foes)
    assert.equal(farm.coins,start+earned)
    assert.throws(()=>act('aim',{target:'gate'}))
    const id=cave.id
    for (const h of cave.heroes.filter(h=>h.hp)) {
      const rock=cave.rocks[h.slot%cave.need]
      act('aim',{target:rock.id},h.slot)
    }
    until(()=>cave.gate.open)
    mined+=cave.need
    if (level===15) earned+=repeat ? 20 : 100
    assert.equal(farm.mine.rocks,mined)
    assert.equal(farm.mine.best,repeat ? 15 : level)
    assert.equal(farm.mine.paid,undefined)
    assert.equal(farm.mine.cores,Math.floor(level/5))
    assert.equal(count(farm,'pearl'),farm.mine.cores)
    assert.equal(farm.coins,start+earned)
    for (const h of cave.heroes.filter(h=>h.hp)) act('aim',{target:'gate'},h.slot)
    until(()=>cave.id!==id)
    assert.throws(()=>act('aim',{target:'gate',id}))
    if (boss) assert.ok(cave.heroes.every(h=>h.hp===maxLife(farm.mine)))
  }
  assert.equal(farm.mine.clears,repeat ? 2 : 1)
  assert.equal(cave.level,0)
  assert.equal(cave.summary.result,'win')
  const {found}=cave.summary
  assert.equal(found.coins,earned)
  assert.equal(found.ore,count(farm,'ore'))
  assert.equal(found.stone,count(farm,'stone'))
  assert.equal(found.shards,farm.mine.shards)
  assert.equal(found.slain,foes)
  assert.throws(()=>act('enter',{level:15}))
  act('enter',{level:11})
  assert.equal(cave.level,11)
  assert.equal(farm.mine.clears,repeat ? 2 : 1)
})

test('同层退出重进不能刷新生命、精力、技能冷却和倒地状态',t=>{
  const {cave,act,tick} = expedition(t)
  act('enter',{level:1})
  act('enter',{},1)
  act('dash',{x:1,y:0})
  act('aim',{target:'r0'})
  cave.heroes[0].hp=11
  const {x,y,hp,dodge,immune,energy} = cave.heroes[0]
  act('leave')
  tick()
  act('enter')
  const returned=cave.heroes.find(h=>h.slot===0)
  assert.equal(returned.hp,hp)
  assert.equal(returned.energy,energy)
  assert.equal(returned.dodge,dodge)
  assert.equal(returned.immune,immune)
  assert.equal(returned.x,x)
  assert.equal(returned.y,y)
  assert.equal(returned.aim,null)
  assert.throws(()=>act('dash'))
  returned.hp=0
  withdraw(cave,0)
  act('enter')
  assert.throws(()=>act('go',{x:50,y:40}))
  withdraw(cave,1)
  assert.equal(cave.level,0)
  assert.equal(cave.summary.result,'down')
})

test('单人用基础装备完成苔光矿道，击破守卫并采矿才可从第六层重新出发',t=>{
  const {cave,farm,act,until} = expedition(t)
  act('enter',{level:1})
  for (let n=1;n<=5;n++) {
    const [hero]=cave.heroes
    assert.equal(cave.level,n)
    until(()=>{
      const enemy=closest(hero,cave.enemies)
      if (!enemy) return true
      if (!hero.aim) act('aim',{target:enemy.id})
      return false
    })
    assert.equal(farm.mine.best,n-1)
    if (n===5) {
      assert.equal(farm.mine.cores,1)
      assert.equal(count(farm,'pearl'),1)
    }
    until(()=>{
      if (cave.gate.open) return true
      if (!hero.aim) act('aim',{target:closest(hero,cave.rocks).id})
      return false
    })
    assert.equal(farm.mine.best,n)
    if (n<5) {
      act('aim',{target:'gate'})
      until(()=>cave.level!==n)
    }
  }
  act('leave')
  assert.throws(()=>act('enter',{level:11}))
  act('enter',{level:6})
  assert.equal(cave.level,6)
  assert.equal(cave.found.shards,0)
  assert.ok(farm.mine.shards>=5)
})

test('升级会提高实际生命、铃音伤害和采矿效率，技能不能透支精力',t=>{
  const {farm,cave,act,until} = expedition(t)
  Object.assign(farm.mine,{lamp:2,bell:1,pick:1})
  act('enter',{level:1})
  const [hero]=cave.heroes
  assert.equal(hero.hp,56)
  const enemy=cave.enemies[0]
  act('aim',{target:enemy.id})
  until(()=>enemy.hp<enemy.max)
  assert.equal(enemy.max-enemy.hp,7)
  const rock=cave.rocks.find(r=>r.kind===1)
  act('aim',{target:rock.id})
  until(()=>rock.hp<rock.max)
  assert.equal(rock.max-rock.hp,2)
  hero.energy=dodgeCost-1
  assert.throws(()=>act('dash'))
  assert.throws(()=>act('pulse'))
  until(()=>hero.energy>=pulseCost)
  act('pulse')
  assert.ok(hero.energy>=0)
})
