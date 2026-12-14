import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, newFarm } from '../farm.js'
import { count, items } from '../public/items.js'
import { advance, clockAt, restWait } from '../public/time.js'
import { ending } from '../public/adventure.js'
import { npcs, chapters, endings } from '../public/story.js'

test('采集跨区无效，夜间风灯和食物生效，冷却跨日有效', () => {
  let f = newFarm()
  const now = f.dawn, pick = {action:'gather',id:'wood'}
  assert.throws(()=>apply(f,pick,now,'town'))
  advance(f,now,3)
  f.bag.lantern = 1
  f.buffUntil = now+9000
  const before = f.bag.wood
  f = apply(f,pick,now,'woods')
  assert.equal(f.bag.wood,before+4)
  advance(f,now,0)
  assert.throws(()=>apply(f,pick,now,'woods'))
  assert.equal(apply(f,pick,now+12000,'woods').bag.wood,before+5)
})

test('送礼问候以游戏日为准，护符和偏好叠加', () => {
  let f = newFarm()
  const now = f.dawn
  const id = npcs[0].favorite
  const gift = {action:'gift',npc:0,id}
  const talk = {action:'talk',npc:0}
  f.bag[id] = 2
  f.bag.charm = 1
  f = apply(f,gift,now,'town')
  f = apply(f,talk,now,'town')
  assert.equal(f.friends[0].bond,7)
  assert.throws(()=>apply(f,gift,now,'town'))
  assert.throws(()=>apply(f,talk,now,'town'))
  advance(f,now,0)
  f = apply(f,gift,now,'town')
  assert.equal(count(f,id),0)
  assert.equal(f.friends[0].bond,13)
})

test('章节校验地点、顺序、时段、好感和材料，失败不改变库存', () => {
  const f = newFarm()
  const cmd = {action:'quest',npc:0,kind:'main',index:0,choice:0}
  assert.throws(()=>apply(f,cmd,f.dawn,'pier'))
  assert.throws(()=>apply(f,{...cmd,choice:2},f.dawn,'town'))
  assert.throws(()=>apply(f,{...cmd,kind:'arc'},f.dawn,'town'))
  const next = apply(f,cmd,f.dawn,'town')
  assert.throws(()=>apply(next,cmd,f.dawn,'town'))
  assert.throws(()=>apply(next,{...cmd,npc:1,index:1},f.dawn,'pier'))
  assert.equal(next.coins,38)
  assert.deepEqual(next.main,[0])
})

for (const choice of [0,1]) test('全主线和个人故事可结算，结局 '+choice,()=>{
  let f = newFarm()
  let now = f.dawn
  function rest(target) {
    now += restWait(f,now,target) * 1000
    advance(f,now,target)
  }
  f.stock.fill(100)
  for (const id of Object.keys(items)) if (items[id].crop===undefined) f.bag[id]=100
  for (const friend of f.friends) friend.bond = 10
  function play(scenes,kind) {
    for (const [index,quest] of scenes.entries()) {
      const places = npcs[quest.npc].places
      const target = quest.period ?? places.findIndex(p=>p!=='home')
      assert.notEqual(places[target],'home')
      if (kind==='arc' && f.friends[quest.npc].lastScene===clockAt(f,now).day) {
        rest(0)
      }
      if (clockAt(f,now).period!==target) rest(target)
      f = apply(f,{action:'quest',kind,index,choice,npc:quest.npc},now,places[target])
    }
  }
  play(chapters,'main')
  assert.equal(ending(f),endings[choice])
  for (const npc of npcs) play(npc.arc,'arc')
  assert.ok(f.friends.every(person=>person.path.length===3))
})
