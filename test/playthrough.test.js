import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, newFarm } from '../farm.js'
import { advance, clockAt, locations, restWait } from '../public/time.js'
import { count, items } from '../public/items.js'
import { letters } from '../public/mail.js'
import { ending } from '../public/adventure.js'
import { chapters, endings, npcs } from '../public/story.js'

test('从新农场收获、采集、购物和制作，完成停钟主线与八人的全部羁绊', () => {
  let farm = newFarm()
  let now = farm.dawn
  const clock = () => clockAt(farm,now)
  function act(zone,command) {
    assert.ok(Object.hasOwn(locations,zone), '不能拜访居民的家')
    farm = apply(farm,command,now,zone)
    assert.ok(farm.coins >= 0)
    now += 1000
  }
  function rest(period) {
    now+=restWait(farm,now,period)*1000
    const previous = clock()
    advance(farm,now,period)
    assert.equal(clock().day, previous.day + Number(period <= previous.period))
    assert.equal(clock().period,period)
  }
  function item(op,id) {
    const before = farm.coins
    act('town',{action:'item',op,id})
    if (op === 'buy') assert.equal(farm.coins,before-items[id].buy)
  }
  function visit(npc) {
    return npcs[npc].places[clock().period]
  }
  function quest(kind,index,npc,choice) {
    const scene = kind === 'main' ? chapters[index] : npcs[npc].arc[index]
    const before = farm
    act(visit(npc),{action:'quest',kind,index,npc,choice})
    assert.equal(farm.coins,before.coins+scene.coins,scene.title)
    for (const id of new Set([...Object.keys(scene.need),...Object.keys(scene.reward)])) {
      const delta = (scene.reward[id] || 0) - (scene.need[id] || 0)
      assert.equal(count(farm,id),count(before,id)+delta,scene.title+' · '+items[id].name)
    }
  }
  function main(number) {
    const i = number-1
    // Split the vote evenly. The final response breaks the tie.
    quest('main',i,chapters[i].npc,i%2)
  }

  // Day one. Only the starting field, gathered items and quest rewards fund the main story.
  for (const index of [0,1,6,7]) act('farm',{action:'harvest',index})
  main(1)
  main(2)
  main(3)
  main(4)
  act('town',{action:'gather',id:'stone'})
  act('woods',{action:'gather',id:'stone'})
  main(5)
  rest(1)
  main(6)
  main(7)
  act('woods',{action:'gather',id:'ore'})
  act('pier',{action:'gather',id:'shell'})
  item('craft','lantern')
  main(8)
  main(9)
  main(10)
  assert.throws(()=>main(11), /时段或材料/)
  rest(3)
  assert.throws(()=>item('buy','ore'), /营业时间/)
  main(11)

  // Day two. A night's rest does not bypass the ore respawn timer.
  rest(0)
  item('craft','plank')
  main(12)
  main(13)
  assert.throws(()=>act('woods',{action:'gather',id:'ore'}), /稍后再来/)
  now += 12000
  act('woods',{action:'gather',id:'ore'})
  item('craft','rope')
  item('craft','bell')
  rest(2)
  main(14)
  main(15)
  assert.equal(ending(farm),null)
  main(16)
  assert.equal(ending(farm),endings[1])
  assert.equal(count(farm,'charm'),1)

  // Use only the shop and the crafting recipes to cover missing non-crop materials.
  // The remaining carrot and strawberry come from day one.
  function stock(id,quantity) {
    const start = count(farm,id)
    for (let n=start; n<quantity; n++) {
      const itemDef = items[id]
      if (itemDef.ingredients) {
        for (const [key,qty] of Object.entries(itemDef.ingredients)) stock(key,qty)
        item('craft',id)
      } else {
        assert.ok(itemDef.buy, '缺少农作物：'+itemDef.name)
        item('buy',id)
      }
      assert.equal(count(farm,id),n+1)
    }
  }
  rest(1)
  assert.equal(clock().day,3)
  for (const [npc,person] of npcs.entries()) {
    const before = farm.friends[npc].bond
    stock(person.favorite,1)
    act(visit(npc),{action:'talk',npc})
    act(visit(npc),{action:'gift',npc,id:person.favorite})
    assert.equal(farm.friends[npc].bond,before+7,person.name)
  }
  // Visit everyone once per day. Do errands before the evening shop closure.
  function collectMail() {
    const delivered = letters(farm,clock().day).filter(letter=>!letter.claimed)
    assert.equal(delivered.length,8)
    for (const {npc,index,id} of delivered) {
      const before = count(farm,id)
      act('farm',{action:'mail',npc,index})
      assert.equal(count(farm,id),before+1)
    }
  }
  for (const index of [0,1,2]) {
    if (index>0) {
      rest(0)
      collectMail()
    }
    const visits = npcs.map(person=>person.arc[index])
    for (const period of [0,1,2,3]) {
      const errands = visits.filter(scene=>(scene.period ?? 1)===period)
      if (!errands.length) continue
      if (period!==3 && period!==clock().period) rest(period)
      for (const scene of errands) {
        for (const [id,n] of Object.entries(scene.need)) stock(id,n)
        if (period===3 && clock().period!==3) rest(3)
        quest('arc',index,scene.npc,index%2)
        assert.equal(farm.friends[scene.npc].lastScene,3+index)
      }
    }
  }
  rest(0)
  collectMail()
  assert.equal(clock().day,6)
  assert.equal(letters(farm,clock().day).filter(letter=>letter.claimed).length,24)
  assert.equal(farm.main.length,16)
  assert.equal(farm.friends.reduce((total,f)=>total+f.path.length,0),24)
  assert.equal(ending(farm),endings[1])
})
