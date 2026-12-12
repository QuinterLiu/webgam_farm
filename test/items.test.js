import test from 'node:test'
import assert from 'node:assert/strict'
import { initialBag, items, itemAction, count, change } from '../public/items.js'

const state = () => ({ bag:initialBag(), stock:[0,0,0], coins:30 })
const trade = (farm, op, id, hour = 12) => itemAction(farm,{op,id},{hour})

test('背包独立初始化，拒绝非法数量和未知物品', () => {
  const farm = state()
  change(farm, 'wood', -2)
  assert.equal(count(farm,'wood'),0)
  assert.equal(count(state(),'wood'),2)
  for (const delta of [-1,0.5,'1',NaN,Infinity]) assert.throws(() => change(farm,'wood',delta))
  for (const id of ['__proto__','constructor','toString',['wood'],'gold']) {
    assert.throws(() => trade(farm,'buy',id))
  }
  assert.throws(() => trade(farm,'duplicate','wood'))
})

test('仅在营业时间按目录价格交易，不透支，不接受客户端报价', () => {
  const farm = state()
  for (const hour of [0,5.99,21,23]) {
    assert.throws(() => trade(farm,'sell','wood',hour))
    assert.throws(() => trade(farm,'buy','wood',hour))
  }
  itemAction(farm,{id:'pearl',op:'buy',price:0,quantity:10},{hour:6})
  assert.equal(farm.coins,10)
  assert.equal(count(farm,'pearl'),1)
  assert.throws(() => trade(farm,'buy','pearl'))
  trade(farm,'sell','pearl',20.99)
  assert.equal(farm.coins,20)
  assert.throws(() => trade(farm,'sell','pearl'))
  assert.throws(() => trade(farm,'buy','lantern'))
})

test('十二种配方均能制作，不可原价套现，成品与原材料不同', () => {
  const recipes = Object.entries(items).filter(([,item])=>item.ingredients)
  assert.equal(recipes.length,12)
  for (const [id, item] of recipes) {
    const farm = {...state(),bag:{}}
    let cost = 0
    for (const [key, n] of Object.entries(item.ingredients)) {
      change(farm,key,n)
      cost += n * (items[key].buy ?? items[key].sell ?? Infinity)
    }
    assert.ok(item.sell < cost)
    trade(farm,'craft',id,1)
    assert.equal(count(farm,id),1)
    for (const key of Object.keys(item.ingredients)) assert.equal(count(farm,key),0)
    assert.throws(() => trade(farm,'craft',id))
  }
})

test('仓库与配方共用作物数量，缺材料不扣款', () => {
  const farm = state()
  assert.throws(() => trade(farm,'craft','cake'))
  assert.deepEqual(farm,state())
  farm.stock[1] = 1
  trade(farm,'craft','cake')
  assert.equal(farm.stock[1],0)
  assert.equal(count(farm,'cake'),1)
  assert.throws(() => trade(farm,'sell','strawberry'))
})

test('餐食延时累加，增益过期后重新计时且不重复消耗', () => {
  const farm = state()
  function eat(id, now) { itemAction(farm,{op:'eat',id},{hour:3},now) }
  assert.throws(() => eat('herb',10))
  trade(farm,'craft','tea')
  trade(farm,'craft','bread')
  eat('tea',100)
  assert.equal(farm.buffUntil,45100)
  assert.throws(() => eat('tea',101))
  eat('bread',102)
  assert.equal(farm.buffUntil,120100)
  change(farm,'soup',1)
  eat('soup',130000)
  assert.equal(farm.buffUntil,235000)
})
