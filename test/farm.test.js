import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, newFarm } from '../farm.js'
import { crops, reward } from '../public/rules.js'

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
    assert.equal(farm.coins, 30 - type.cost + type.price)
    assert.throws(() => act('sell'))
  })
}

test('订单只结算一次且保留多余库存', () => {
  let farm = newFarm()
  const deliver = () => apply(farm, {action:'deliver',round:0}, 10)
  assert.throws(deliver)
  for (const index of [0,1,4,5,6]) farm = apply(farm, {action:'harvest',index}, 10)
  farm = deliver()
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
