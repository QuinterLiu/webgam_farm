import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, newFarm } from '../farm.js'
import { crops, reward, fishReward, eggReward } from '../public/rules.js'

for (const [crop, type] of crops.entries()) {
  test(type.name + ' 播种、浇水、成熟、收获和出售', () => {
    const act = (action, time = 100) => apply(farm, {action, crop, index: 10}, time)
    let farm = newFarm()
    farm = act('plant')
    assert.equal(farm.coins, 30 - type.cost)
    assert.throws(() => act('plant'))
    farm = act('water')
    const end = 100 + type.seconds * 1000
    assert.throws(() => act('harvest', end - 1))
    farm = act('harvest', end)
    assert.throws(() => act('harvest', end))
    assert.equal(farm.stock[crop], 1)
    farm = act('sell')
    assert.equal(farm.coins, 30 - type.cost + (crop===0 ? 3 : type.price))
    assert.throws(() => act('sell'))
  })
}

test('订单只结算一次且保留多余库存', () => {
  let farm = newFarm()
  const deliver = () => apply(farm, {action:'deliver',round:0}, 10)
  assert.throws(deliver)
  for (const index of [0,1,4,5,6]) farm = apply(farm, {action:'harvest',index}, 10)
  farm = deliver()
  assert.equal(reward(0),61)
  assert.equal(farm.coins, 30 + reward(0))
  assert.deepEqual(farm.stock,[0,0,1])
  assert.throws(deliver)
})

test('拒绝越界地块、无效作物与透支', () => {
  const farm = newFarm()
  farm.coins = 0
  for (const [index,crop] of [[24,0],[-1,0],[10,-1],[10,2],[10,1.5]]) {
    assert.throws(() => apply(farm, {action:'plant',index,crop}, 10))
  }
  assert.ok(apply(farm, {action:'plant',index:10,crop:0}, 10))
})

test('喂食、收蛋和一次性灌溉升级，禁止提前或重复领取', () => {
  let farm = newFarm()
  const act = (action, now=10) => apply(farm, {action,index:9,crop:0},now)
  assert.throws(()=>act('feed'))
  assert.throws(()=>act('upgrade'))
  farm = apply(farm,{action:'harvest',index:4},10)
  farm = act('feed')
  assert.equal(farm.stock[2],0)
  assert.throws(()=>act('eggs',30009))
  farm = act('eggs',30010)
  assert.equal(farm.coins,75)
  assert.throws(()=>act('eggs',30011))
  farm.coins = 240
  farm = act('upgrade')
  assert.equal(farm.coins,120)
  assert.equal(farm.plots[12].ready,30010)
  assert.throws(()=>act('upgrade'))
  farm = act('plant',20)
  assert.equal(farm.plots[9].ready,30020)
  assert.throws(()=>act('bonus'))
  farm.round = 1
  farm.catches[1]++
  farm = act('bonus')
  assert.equal(farm.coins,220)
  assert.throws(()=>act('bonus'))
})

test('四季轮换，现货和订单同步按旺季加价', () => {
  let farm = newFarm()
  for (const [round, prices] of [[3,6,10],[2,9,10],[2,6,15],[2,6,10],[3,6,10]].entries()) {
    farm.stock = [10,10,10]
    for (const [crop, price] of prices.entries()) {
      const next = apply(farm,{action:'sell', crop},100)
      assert.equal(next.coins-farm.coins,price)
    }
    const next = apply(farm,{action:'deliver',round},100)
    const total = prices.reduce((sum, price, i)=>sum+price*(10-next.stock[i]),round===0 ? 39 : 5)
    assert.equal(next.coins-farm.coins,total)
    farm = next
  }
})

test('鸡舍和湖面只给全队一次全额奖励，再次收蛋仍有收益和实物', () => {
  let farm = newFarm()
  assert.equal(eggReward(farm),45)
  assert.deepEqual([0,1].map(kind=>fishReward(farm,kind)),[6,24])
  for (const catches of [[1,0],[0,1],[3,10]]) {
    farm.catches = catches
    assert.deepEqual([0,1].map(kind=>fishReward(farm,kind)),[0,4])
  }
  farm.stock[2]=2
  const eggs = farm.bag.egg
  for (const [now, expected] of [[0,45],[30000,12]]) {
    const coins=farm.coins
    farm=apply(farm,{action:'feed'},now)
    farm=apply(farm,{action:'eggs'},now+30000)
    assert.equal(farm.coins-coins,expected)
  }
  assert.equal(farm.bag.egg,eggs+2)
  assert.equal(farm.stock[2],0)
})
