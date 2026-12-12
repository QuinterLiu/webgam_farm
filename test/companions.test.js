import test from 'node:test'
import assert from 'node:assert/strict'
import { newFarm } from '../farm.js'
import { applyPet, companions, petDefaults, petGoal, petPower } from '../public/companions.js'
import { change, count, itemAction } from '../public/items.js'

function create() {
  const farm=newFarm()
  farm.pets=petDefaults()
  return farm
}

test('每个农场的嫩芽兔单独成长，同一次喂养不会扣两次菜',()=>{
  const farm=create()
  const other=create()
  const feed={action:'pet',id:0,index:1}
  assert.deepEqual(farm.pets,{levels:[1,0,0],trips:[0,0,0]})
  change(farm,'carrot',1)
  assert.throws(()=>applyPet(farm,feed),/一起探索/)
  assert.equal(count(farm,'carrot'),1)
  farm.pets.trips[0]++
  assert.equal(petGoal(farm,0).ready,true)
  applyPet(farm,feed)
  assert.equal(count(farm,'carrot'),0)
  assert.equal(count(farm,'herb'),1)
  const copy=structuredClone(farm)
  assert.throws(()=>applyPet(farm,feed),/已经成长/)
  assert.deepEqual(farm,copy)
  assert.deepEqual(other.pets,petDefaults())
})

test('拒绝伪造伙伴阶段和消耗，材料不足时保留库存及星晶',()=>{
  const farm=create()
  change(farm,'fish',1)
  const initial=structuredClone(farm)
  const invite={action:'pet',id:1,index:0}
  for (const data of [{id:3},{id:-1},{id:'1'},{id:0.5},{index:1},{index:'0'},{action:'gift'}]) {
    assert.throws(()=>applyPet(farm,{...invite,...data}))
  }
  assert.deepEqual(farm,initial)
  applyPet(farm,{...invite,supplies:[]})
  assert.equal(count(farm,'fish'),0)
  assert.equal(count(farm,'reed'),2)
  assert.throws(()=>applyPet(farm,invite))
  farm.pets.levels[0]=2
  farm.pets.trips[0]=4
  farm.mine.shards=1
  change(farm,'cake',1)
  const before=structuredClone(farm)
  assert.throws(()=>applyPet(farm,{action:'pet',id:0,index:2,shards:200}))
  assert.deepEqual(farm,before)
})

test('三种伙伴使用现有食材和料理成长，满级分别解锁护盾、精力和追击',()=>{
  const farm=create()
  for (const id of ['corn','berry','carrot','strawberry','egg','mushroom','herb','fish','flour']) change(farm,id,4)
  for (const id of ['cake','tea','pie','bread','soup']) itemAction(farm,{op:'craft',id})
  farm.mine.shards=6
  for (let id=0;id<companions.length;id++) {
    for (let index=farm.pets.levels[id];index<3;index++) {
      const goal=petGoal(farm,id)
      farm.pets.trips[id]=goal.need
      assert.ok(petGoal(farm,id).ready)
      applyPet(farm,{action:'pet',id,index})
    }
    assert.equal(petGoal(farm,id),null)
    assert.throws(()=>applyPet(farm,{action:'pet',id,index:3}))
  }
  assert.deepEqual(farm.pets.levels,[3,3,3])
  assert.equal(farm.mine.shards,0)
  for (const [id,base,bonus,max,extra] of [[0,'heal','shield',16,6],[1,'freeze','energy',2700,25],[2,'damage','follow',12,10]]) {
    assert.equal(petPower(id,0)[base],0)
    assert.ok(petPower(id,2)[base]>petPower(id,1)[base])
    assert.equal(petPower(id,2)[bonus],0)
    assert.equal(petPower(id,3)[base],max)
    assert.equal(petPower(id,3)[bonus],extra)
  }
})
