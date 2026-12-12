import test from 'node:test'
import assert from 'node:assert/strict'
import {clockAt,advance} from '../public/time.js'

test('跨午夜仍属同一个夜晚，六点重置每日互动', () => {
  const farm = {dawn:400}
  for (const [h,p,day] of [[0,0,1],[4,1,1],[11,2,1],[15,3,1],[18,3,1],[23,3,1],[24,0,2],[72,0,4]]) {
    const clock = clockAt(farm,400+h*25000)
    assert.deepEqual([clock.hour,clock.period,clock.day],[(6+h)%24,p,day])
  }
})
test('等候只能前进，休息至同一时段抵达次日', () => {
  const farm = {dawn:0}
  for (const [target,day,hour] of [[1,1,10],[3,1,21],[0,2,6],[0,3,6]]) {
    advance(farm,10000,target)
    const clock = clockAt(farm,10000)
    assert.deepEqual([clock.day,clock.hour],[day,hour])
  }
  assert.throws(()=>advance(farm,10000,-1))
})
