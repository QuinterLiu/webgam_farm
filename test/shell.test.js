import test from 'node:test'
import assert from 'node:assert/strict'
import { newFarm } from '../farm.js'
import { emptyCave, mineCommand, stepCave } from '../delve.js'
import { companions } from '../public/companions.js'

function expedition(party=[0]) {
  const farm=newFarm()
  const cave=emptyCave()
  let now=farm.dawn
  const act=(op,fields={},slot=0)=>mineCommand(cave,farm,slot,{op,id:cave.id,...fields},now)
  const step=(ms=100)=>stepCave(cave,farm,now+=ms)
  party.forEach((pet,slot)=>{
    farm.pets.levels[pet]=1
    act('enter',{level:1,pet},slot)
  })
  function reach(target) {
    act('aim',{target:target.id})
    for (let i=0; i<100 && cave.heroes[0].aim; i++) step()
    assert.equal(cave.heroes[0].aim,null)
  }
  return {farm,cave,act,step,reach}
}

test('仅每座矿洞的第 3、4 层生成一只三层晶甲矿灵，首领层不生成',()=>{
  const {cave,reach}=expedition()
  for (let level=1; level<=15; level++) {
    assert.equal(cave.level,level)
    const shells=cave.enemies.filter(e=>e.shell).map(e=>e.shell)
    assert.deepEqual(shells,[3,4,8,9,13,14].includes(level)?[3]:[], '矿层 '+level)
    // Skip clearing here so the coverage of all 15 spawns is independent of combat.
    if (level<15) {
      cave.gate.open=true
      reach(cave.gate)
    }
  }
})

test('实际开梯进入第三层，满血春露在矿灵存活时破甲并立即写入星晶',()=>{
  const {farm,cave,act,reach}=expedition()
  for (let level=1; level<=2; level++) {
    for (const enemy of [...cave.enemies]) reach(enemy)
    for (const rock of cave.rocks.filter(r=>r.kind!==2).slice(0,cave.need)) reach(rock)
    assert.equal(cave.gate.open,true)
    reach(cave.gate)
  }
  assert.equal(cave.level,3)
  const hero=cave.heroes[0]
  assert.deepEqual([hero.hp,hero.bond],[40,100])
  const elite=cave.enemies.find(e=>e.shell===3)
  const slain=farm.mine.slain
  assert.equal(act('assist'),true)
  assert.equal(elite.shell,0)
  assert.equal(elite.hp,elite.max)
  assert.equal(hero.bond,0)
  assert.equal(farm.mine.slain,slain)
  assert.deepEqual([farm.mine.shards,cave.found.shards],[1,1])
  assert.equal(cave.gate.open,false)
})

function encounter(party) {
  const run=expedition(party)
  const elite=run.cave.enemies[0]
  Object.assign(elite,{shell:3,x:50,y:73,hp:30,max:30})
  return {...run,elite}
}

test('强化装备也只能逐层磨损晶甲，磨尽后恢复常规伤害且没有破甲奖励',()=>{
  const {farm,cave,elite,act,step}=encounter([1])
  farm.mine.bell=3
  act('aim',{target:elite.id})
  assert.equal(step(),false)
  assert.deepEqual([elite.shell,elite.hp],[2,29])
  assert.equal(act('pulse'),false)
  assert.deepEqual([elite.shell,elite.hp],[1,28])
  assert.equal(step(600),false)
  assert.deepEqual([elite.shell,elite.hp],[0,27])
  assert.equal(step(600),false)
  assert.equal(elite.hp,16)
  cave.heroes[0].bond=100
  assert.equal(act('assist'),false)
  assert.deepEqual([farm.mine.shards,cave.found.shards],[0,0])
  assert.ok(!cave.events.some(e=>e.type==='shatter'))
})

test('两人同一帧用金铃破甲，只保存一份星晶，两击均造成双倍伤害',()=>{
  const {farm,cave,elite,act,step}=encounter([0,0])
  for (const h of cave.heroes) {
    h.counter=farm.dawn+4500
    act('aim',{target:elite.id},h.slot)
  }
  assert.equal(step(),true)
  assert.deepEqual([elite.shell,elite.hp],[0,10])
  assert.equal(cave.events.filter(e=>e.type==='shatter').length,1)
  assert.deepEqual([farm.mine.shards,cave.found.shards,farm.mine.slain],[1,1,0])
  assert.deepEqual(cave.heroes.map(h=>h.counter),[0,0])
  assert.equal(step(600),true)
  assert.deepEqual([farm.mine.shards,cave.found.shards,farm.mine.slain],[1,1,1])
})

for (const pet of [0,1,2]) {
  test(companions[pet].skill+'可击碎残余晶甲，队友紧接施法不重复发放星晶',()=>{
    const {farm,cave,elite,act}=encounter([pet,1])
    assert.equal(act('pulse'),false)
    assert.equal(elite.shell,2)
    assert.throws(()=>act('assist'),/默契未满/)
    assert.deepEqual([farm.mine.shards,cave.found.shards],[0,0])
    for (const h of cave.heroes) h.bond=100
    assert.equal(act('assist'),true)
    assert.equal(elite.shell,0)
    assert.equal(elite.hp,pet===2?23:29)
    assert.equal(farm.mine.slain,0)
    assert.equal(act('assist',{},1),false)
    assert.equal(cave.events.filter(e=>e.type==='shatter').length,1)
    assert.deepEqual([farm.mine.shards,cave.found.shards],[1,1])
  })
}
