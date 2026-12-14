import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newFarm,apply} from '../farm.js'
import {advance,restWait} from '../public/time.js'
import {festivals,hasStamp} from '../public/festivals.js'
import {npcs} from '../public/story.js'
import {change} from '../public/items.js'
import {reward,order} from '../public/rules.js'

test('节会人物如期出席，错答不扣料，印章跨年保留并影响农事',()=>{
  let f=newFarm()
  let now=f.dawn
  for (const [round,event] of festivals.entries()) {
    assert.equal(npcs[event.npc].places[event.period],event.zone)
    const cmd={action:'festival',round,answer:event.answer}
    now+=restWait(f,now,event.period)*1000
    advance(f,now,event.period)
    assert.throws(()=>apply(f,cmd,now,event.zone),/材料不足/)
    for (const [id,n] of Object.entries(event.need)) change(f,id,n)
    const snapshot=structuredClone(f)
    assert.throws(()=>apply(f,{...cmd,answer:-1},now,event.zone),/没扣除/)
    assert.throws(()=>apply(f,cmd,now,'farm'),/日程/)
    assert.deepEqual(f,snapshot)
    f=apply(f,cmd,now,event.zone)
    assert.equal(f.coins,snapshot.coins+35)
    assert.throws(()=>apply(f,cmd,now,event.zone),/已结束/)
    f.stock=order(round)
    const coins=f.coins
    f=apply(f,{action:'deliver',round},now)
    assert.equal(f.coins-coins,reward(round)+(round>=2?10:0))
  }
  assert.ok(festivals.every((_,i)=>hasStamp(f,i)))
  const herb=f.bag.herb
  f=apply(f,{action:'gather',id:'herb'},now,'woods')
  assert.equal(f.bag.herb,herb+2)
  f=apply(f,{action:'water',index:12},now)
  assert.equal(f.plots[12].ready,now+24000)
})
