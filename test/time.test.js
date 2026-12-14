import test from 'node:test'
import assert from 'node:assert/strict'
import {clockAt,advance,hourMs,restWait} from '../public/time.js'

test('跨午夜仍属同一个夜晚，六点重置每日互动', () => {
  const farm = {dawn:400}
  for (const [h,p,day] of [[0,0,1],[4,1,1],[11,2,1],[15,3,1],[18,3,1],[23,3,1],[24,0,2],[72,0,4]]) {
    const clock = clockAt(farm,400+h*hourMs)
    assert.deepEqual([clock.hour,clock.period,clock.day],[(6+h)%24,p,day])
  }
})
test('等候只能前进，休息至同一时段抵达次日', () => {
  const farm = {dawn:0}
  for (const [target,day,hour] of [[1,1,10],[3,1,21],[0,2,6],[0,3,6]]) {
    const now=farm.nextRestAt ?? 10000
    advance(farm,now,target)
    const clock = clockAt(farm,now)
    assert.deepEqual([clock.day,clock.hour],[day,hour])
  }
  assert.throws(()=>advance(farm,10000,-1))
})

test('一小时过一天，手动跨日后 5 分钟内只允许切换当天时段', () => {
  const farm={dawn:0}
  assert.equal(clockAt(farm,3599999).day,1)
  assert.equal(clockAt(farm,3600000).day,2)
  advance(farm,3600000,0)
  assert.equal(restWait(farm,3600000,0),300)
  assert.equal(restWait(farm,3600000,2),0)
  advance(farm,3600000,2)
  assert.equal(restWait(farm,3899999,1),1)
  const before = structuredClone(farm)
  assert.throws(()=>advance(farm,3899999,1),/次日/)
  assert.deepEqual(farm,before)
  assert.equal(restWait(farm,3900000,1),0)
  advance(farm,3900000,1)
  assert.equal(clockAt(farm,3900000).day,4)
})
