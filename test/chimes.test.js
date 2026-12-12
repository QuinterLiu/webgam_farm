import test from 'node:test'
import assert from 'node:assert/strict'
import { chimeScore, applyChimes } from '../public/chimes.js'

test('钟谱按游戏日固定，三段旋律从辨音到六响', () => {
  for (let day = 1; day <= 120; day++) {
    const score = chimeScore(day)
    assert.deepEqual(score, chimeScore(day))
    assert.notDeepEqual(score, chimeScore(day+1))
    assert.deepEqual(score.map(row=>row.length),[3,5,6])
    assert.equal(new Set(score[0]).size,3)
    assert.ok(score.flat().every(n=>[0,1,2].includes(n)))
  }
})

test('错音、回声、缺段、跨日提交均不发奖', () => {
  const farm = { bag:{}, coins:12 }
  const clock = {day:3}
  const score = chimeScore(3).flat()
  for (const notes of [null, score.join(''),score.slice(0,3),[...score,score.at(-1)],score.map(String),Array(14),score.with(8,9)]) {
    assert.throws(() => applyChimes(farm,{day:3,notes},clock))
  }
  assert.throws(() => applyChimes(farm,{day:2,notes:chimeScore(2).flat()},clock))
  assert.deepEqual(farm,{bag:{},coins:12})
})

test('旧存档通关与多人重复结算，每天全队仅领一次', () => {
  const farm = { bag:{bell:1}, coins:12 }
  const solve = day => applyChimes(farm,{day,notes:chimeScore(day).flat(),coins:999},{day})
  solve(1)
  assert.throws(()=>solve(1))
  assert.deepEqual(farm,{bag:{bell:2}, coins:40, chimeDay:1})
  solve(2)
  assert.deepEqual(farm,{bag:{bell:3}, coins:68, chimeDay:2})
})
