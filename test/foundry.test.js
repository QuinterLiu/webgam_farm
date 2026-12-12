import test from 'node:test'
import assert from 'node:assert/strict'
import { newFarm } from '../farm.js'
import { mineDefaults, applyFoundry, upgrades, equipment, errands } from '../public/foundry.js'
import { count, change } from '../public/items.js'
import { npcs } from '../public/story.js'

const make = () => ({...newFarm(),mine:mineDefaults()})
const upgrade = (id,index) => ({action:'foundry',op:'upgrade',id,index})
const claim = index => ({action:'foundry',op:'errand',id:'errand',index})
function reject(farm,command) {
  const before = structuredClone(farm)
  assert.throws(()=>applyFoundry(farm,command))
  assert.deepEqual(farm,before)
}

test('营地按当前等级收取三种费用，旧点击不能连升，且仅有三级',()=>{
  const farm = make()
  farm.coins = 1000
  farm.mine.shards = 100
  Object.assign(farm.bag,{ore:100,stone:100})
  for (const [key,gear] of Object.entries(equipment)) {
    assert.equal(farm.mine[key],0)
    for (const [i,cost] of upgrades.entries()) {
      const {coins,mine:{shards}} = farm
      const held = count(farm,gear.material)
      applyFoundry(farm,{...upgrade(key,i),coins:0,shards:0,material:0})
      assert.equal(farm.mine[key],i+1)
      assert.equal(farm.coins,coins-cost.coins)
      assert.equal(farm.mine.shards,shards-cost.shards)
      assert.equal(count(farm,gear.material),held-cost.material)
      reject(farm,upgrade(key,i))
    }
    assert.equal(farm.mine[key],3)
    reject(farm,upgrade(key,3))
  }
})

test('营地拒绝越权字段、错序和缺料操作，不扣资源',()=>{
  const farm = make()
  farm.mine.shards = 10
  reject(farm,upgrade('bell',0))
  farm.bag.ore = 10
  farm.coins = 0
  reject(farm,upgrade('lamp',0))
  farm.coins = 100
  farm.mine.shards = 0
  reject(farm,upgrade('bell',0))
  farm.mine.shards = 1
  for (const id of ['best','errands','__proto__','toString',['bell'],null]) reject(farm,upgrade(id,0))
  for (const index of ['0',1,1.1,-1,null]) reject(farm,upgrade('bell',index))
  reject(farm,{...upgrade('bell',0),action:'item'})
  reject(farm,{...upgrade('bell',0),op:'errand'})
  reject(farm,{...claim(0),op:'upgrade'})
  reject(farm,claim(1))
})

test('五幕矿洞委托先检查累计目标与交付，再结算团队回报，全程只能领取一次',()=>{
  const farm = make()
  assert.equal(errands.length,5)
  for (const [index,job] of errands.entries()) {
    assert.ok(npcs[job.npc])
    const {coins,mine:{shards}} = farm
    change(farm,job.item,-count(farm,job.item))
    change(farm,job.item,1)
    farm.mine[job.goal] = job.amount-1
    reject(farm,claim(index))
    farm.mine[job.goal]++
    change(farm,job.item,-1)
    reject(farm,claim(index))
    change(farm,job.item,1)
    const previous = job.gift ? count(farm,job.gift) : 0
    applyFoundry(farm,{...claim(index),gift:'pearl',coins:1e6,shards:1e6})
    assert.equal(farm.mine.errands,index+1)
    assert.equal(count(farm,job.item),0)
    assert.equal(farm.coins,coins+job.coins)
    assert.equal(farm.mine.shards,shards+(job.shards??0))
    if (job.gift) assert.equal(count(farm,job.gift),previous+1)
    assert.equal(count(farm,'pearl'),0)
    reject(farm,claim(index))
  }
  reject(farm,claim(errands.length))
})
