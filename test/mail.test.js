import test from 'node:test'
import assert from 'node:assert/strict'
import { newFarm, apply } from '../farm.js'
import { letters } from '../public/mail.js'
import { count, items } from '../public/items.js'
import { advance, clockAt } from '../public/time.js'
import { npcs } from '../public/story.js'

test('同一人每天一幕，次日六点来信，异地仅能领取一次，旧信可重读', () => {
  let farm = newFarm()
  const now = farm.dawn
  const first = {action:'quest',npc:0,kind:'arc',index:0,choice:1}
  const second = {...first,index:1}
  const mail = {action:'mail',npc:0,index:0}
  farm.friends[0].bond = 5
  farm = apply(farm,first,now,'town')
  advance(farm,now,1)
  assert.throws(()=>apply(farm,second,now,'woods'),/明天/)
  advance(farm,now,3)
  assert.deepEqual(letters(farm,clockAt(farm,now).day),[])
  assert.throws(()=>apply(farm,mail,now,'pier'),/尚未送达/)
  advance(farm,now,0)
  const [letter] = letters(farm,2)
  assert.equal(letter.claimed,false)
  assert.match(letter.text,/篱笆/)
  farm = apply(farm,second,now,'town')
  assert.deepEqual(letters(farm,2),[letter])
  const oldInk = count(farm,'ink')
  const oldPearls = count(farm,'pearl')
  farm = apply(farm,{...mail,id:'pearl'},now,'pier')
  assert.equal(count(farm,'ink'),oldInk+1)
  assert.equal(count(farm,'pearl'),oldPearls)
  farm = JSON.parse(JSON.stringify(farm))
  assert.throws(()=>apply(farm,mail,now,'farm'),/已领取/)
  assert.deepEqual(letters(farm,2),[{...letter,claimed:true}])
  advance(farm,farm.nextRestAt,0)
  const inbox = letters(farm,3)
  assert.deepEqual(inbox.map(entry=>entry.index),[1,0])
  assert.deepEqual(inbox.map(entry=>entry.claimed),[false,true])
})

test('缺少邮件字段的旧存档可以收取此前的信件，伪造索引不能领取', () => {
  let farm = newFarm()
  farm.friends[7] = {bond:3,spoken:0,given:0,path:[0]}
  const request = {action:'mail',npc:7,index:0}
  assert.equal(letters(farm,1).length,1)
  for (const bad of [{index:1},{index:'0'},{index:-1},{npc:8},{npc:'7'}]) {
    assert.throws(()=>apply(farm,{...request,...bad},farm.dawn,'woods'), /尚未送达/)
  }
  farm = apply(farm,request,farm.dawn,'woods')
  assert.equal(count(farm,'shell'),1)
  assert.equal(letters(farm,1)[0].claimed,true)
})

test('每个分支都有独立回信，24 封信的 48 种内容无重复且回礼有效', () => {
  const farm = newFarm()
  const texts = new Set()
  for (const choice of [0,1]) {
    farm.friends.forEach((friend,npc)=>{
      friend.path = npcs[npc].arc.map(()=>choice)
      friend.sceneDays = [1,2,3]
    })
    const inbox = letters(farm,4)
    assert.equal(inbox.length,24)
    assert.equal(new Set(inbox.map(letter=>letter.title)).size,24)
    for (const {text,id} of inbox) {
      assert.ok(Object.hasOwn(items,id),id)
      assert.ok(text.trim())
      texts.add(text)
    }
  }
  assert.equal(texts.size,48)
})
