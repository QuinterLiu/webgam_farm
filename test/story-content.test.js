import test from 'node:test'
import assert from 'node:assert/strict'
import { chapters, endings, npcs } from '../public/story.js'
import { items } from '../public/items.js'
import { locations, periods } from '../public/time.js'

function meaningful(line) {
  assert.equal(typeof line,'string')
  assert.ok(line.trim().length >= 2, line)
}

function inventory(bundle) {
  for (const [id, number] of Object.entries(bundle)) {
    assert.ok(Object.hasOwn(items,id), id)
    assert.ok(Number.isSafeInteger(number) && number > 0, id)
  }
}

test('汀铃镇居民在各时段有有效地点、可用赠礼和独立闲谈，夜访仍有去处', () => {
  assert.equal(npcs.length,8)
  assert.equal(new Set(npcs.map(npc=>npc.name)).size,npcs.length)
  const seen = new Set()
  for (const npc of npcs) {
    meaningful(npc.bio)
    assert.ok(Object.hasOwn(items,npc.favorite), npc.name)
    assert.equal(npc.lines.length,periods.length)
    assert.equal(npc.places.length,periods.length)
    assert.equal(npc.arc.length,3)
    npc.places.forEach((place,i)=>{
      assert.ok(place === 'home' || Object.hasOwn(locations, place), place)
      assert.ok(npc.lines[i].length >= 2)
      for (const line of npc.lines[i]) {
        meaningful(line)
        assert.ok(!seen.has(line),line)
        seen.add(line)
      }
    })
  }
  for (const period of periods.keys()) {
    for (const place of ['town','woods','pier']) {
      assert.ok(npcs.some(npc=>npc.places[period] === place), periods[period]+place)
    }
  }
})

test('主线、羁绊的时段能找到当事人，交付资源与奖励在图鉴内，两条路线均有回应', () => {
  assert.equal(chapters.length,16)
  assert.deepEqual(chapters[0].need,{})
  const seen = new Set()
  function check(scene) {
    meaningful(scene.title)
    assert.ok(!seen.has(scene.title),scene.title)
    seen.add(scene.title)
    assert.ok(Number.isInteger(scene.npc) && npcs[scene.npc])
    if (scene.period !== undefined) {
      assert.ok(Number.isInteger(scene.period) && periods[scene.period])
      assert.notEqual(npcs[scene.npc].places[scene.period], 'home', scene.title)
    }
    inventory(scene.need)
    inventory(scene.reward)
    assert.ok(Number.isSafeInteger(scene.coins) && scene.coins >= 0)
    assert.ok(scene.lines.length >= 2 && scene.lines.length <= 5)
    scene.lines.forEach(meaningful)
    assert.equal(scene.choices.length,2)
    for (const key of ['label','reply']) {
      scene.choices.forEach(choice => meaningful(choice[key]))
      assert.notEqual(scene.choices[0][key],scene.choices[1][key])
    }
  }
  chapters.forEach(check)
  npcs.forEach((npc,i)=>{
    assert.ok(chapters.some(chapter=>chapter.npc === i))
    npc.arc.forEach(scene=>{
      assert.equal(scene.npc,i)
      check(scene)
    })
  })
  assert.equal(endings.length,2)
  for (const ending of endings) {
    meaningful(ending.title)
    meaningful(ending.text)
  }
  assert.notEqual(endings[0].text,endings[1].text)
})
