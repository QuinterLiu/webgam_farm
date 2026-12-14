import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, newFarm } from '../farm.js'
import { growth, guideDetail } from '../public/growth.js'
import { applyPet } from '../public/companions.js'
import { applyFoundry } from '../public/foundry.js'
import { order, reward } from '../public/rules.js'
import { hourMs } from '../public/time.js'

const ids=['order','coop','fish','chest','sprinkler','story','mine','bell','pet','moss','ice','ember']

function check(farm,done) {
  const {steps,current,total}=growth(farm)
  assert.deepEqual(steps.map(s=>s.id),ids)
  assert.deepEqual(steps.filter(s=>s.done).map(s=>s.id),done)
  assert.equal(total,done.length)
  assert.equal(current,ids.find(id=>!done.includes(id)) ?? null)
}

test('成长手记只读存档，初始十二步均可预览，购买的鱼和开局的蛋不算完成',()=>{
  const f=newFarm()
  f.bag.fish=1
  const before=structuredClone(f)
  check(f,[])
  for (const id of ids) {
    const detail=guideDetail(f,id,f.dawn)
    assert.ok(detail.text && detail.gain && detail.action.label,id)
    assert.ok(Array.isArray(detail.needs),id)
  }
  assert.deepEqual(f,before)
})

test('首单只在交付后完成，库存、待收蛋与宝箱领取各自对应实际操作',()=>{
  let f=newFarm()
  const now=f.dawn
  const first=guideDetail(f,'order',now)
  assert.deepEqual(first.needs.map(n=>n.need),order(0))
  assert.deepEqual(first.action.plots,[0,1,4,6])
  assert.match(first.gain,new RegExp(String(reward(0))))
  for (const index of [0,1,6,4,5]) f=apply(f,{action:'harvest',index},now)
  check(f,[])
  const ready=guideDetail(f,'order',now)
  assert.deepEqual(ready.needs.map(n=>n.have),f.stock)
  assert.equal(ready.action.target,'deliver')
  assert.equal(guideDetail(f,'chest',now).action.target,'step:order')
  f=apply(f,{action:'deliver',round:0},now)
  check(f,['order'])
  f=apply(f,{action:'feed'},now)
  check(f,['order'])
  assert.equal(f.stock[2],0)
  const due=f.eggsAt
  const waiting=guideDetail(f,'coop',due-1)
  assert.equal(waiting.action.target,'lake')
  assert.equal(waiting.until,due)
  assert.equal(guideDetail(f,'coop',due).action.target,'coop')
  assert.equal(guideDetail(f,'chest',due).action.target,'step:coop')
  f=apply(f,{action:'eggs'},due)
  check(f,['order','coop'])
  assert.equal(guideDetail(f,'chest',due).action.target,'step:fish')
  f.catches[1]++
  assert.equal(guideDetail(f,'chest',due).action.target,'chest')
  check(f,['order','coop','fish'])
  f=apply(f,{action:'bonus'},due)
  check(f,ids.slice(0,4))
  f=apply(f,{action:'upgrade'},due)
  check(f,ids.slice(0,5))
})

test('乱序开梯和通关可跳过已完成的路线，击败首领本身不算开梯',()=>{
  const f=newFarm()
  f.mine.cores=3
  f.main.push(0)
  check(f,['story'])
  f.mine.best=4
  check(f,['story','mine'])
  f.mine.best=5
  check(f,['story','mine','moss'])
  f.mine.best=10
  check(f,['story','mine','moss','ice'])
  f.mine.best=15
  f.mine.clears=1
  check(f,['story','mine','moss','ice','ember'])
  Object.assign(f,{round:2,catches:[1,0],nests:3,bonus:true,sprinkler:true})
  check(f,[...ids.slice(0,7),'moss','ice','ember'])
  f.mine.bell=2
  f.pets.levels[2]=3
  check(f,ids)
  check(JSON.parse(JSON.stringify(f)),ids)
  for (const id of ids) assert.equal(guideDetail(f,id).action,null,id)
})

test('铜铃道具和其他装备不能代替共鸣铃，实际强化消耗材料后仍算完成',()=>{
  const f=newFarm()
  f.bag.bell=1
  f.mine.lamp=1
  f.mine.pick=1
  f.mine.shards=1
  f.bag.ore=1
  check(f,[])
  const need=guideDetail(f,'bell').needs.find(n=>n.label==='铜矿')
  assert.equal(need.have,1)
  assert.equal(need.need,2)
  assert.equal(guideDetail(f,'bell').action.target,'mine-start')
  f.bag.ore++
  assert.equal(guideDetail(f,'bell').action.target,'gear')
  applyFoundry(f,{action:'foundry',op:'upgrade',id:'bell',index:0})
  check(f,['bell'])
})

test('出战历练和邀请不直接升级，任选一只伙伴首次喂养后即可完成',()=>{
  for (let id=0;id<3;id++) {
    const f=newFarm()
    f.pets.levels[id]=1
    f.pets.trips[id]=1
    f.stock=[1,1,1]
    Object.assign(f.bag,{bread:1,tea:1})
    check(f,[])
    assert.equal(guideDetail(f,'pet').action.pet,id)
    applyPet(f,{action:'pet',id,index:1})
    check(f,['pet'])
  }
})

test('首单缺货时按实际地块状态推荐播种、浇水和收获',()=>{
  let f=newFarm()
  f.plots.fill(null)
  f.stock=[2,1,0]
  const now=f.dawn
  const empty=guideDetail(f,'order',now)
  assert.equal(empty.action.target,'seed2')
  f=apply(f,{action:'plant',index:7,crop:2},now)
  const dry=guideDetail(f,'order',now)
  assert.deepEqual(dry.action.plots,[7])
  assert.match(dry.text,/浇水/)
  f=apply(f,{action:'water',index:7,crop:2},now)
  const ripe=f.plots[7].ready
  const waiting=guideDetail(f,'order',ripe-1)
  const ready=guideDetail(f,'order',ripe)
  assert.notDeepEqual(waiting,ready)
  assert.match(ready.text+ready.action.label,/收获/)
  f=apply(f,{action:'harvest',index:7},ripe)
  assert.equal(guideDetail(f,'order',ripe).action.target,'deliver')
})

test('阿笺的第一章随时段推荐镇、林、码头和夜间等候',()=>{
  const f=newFarm()
  const story=hour=>guideDetail(f,'story',f.dawn+(hour-6)*hourMs)
  for (const [hour,zone] of [[6,'town'],[10,'woods'],[17,'pier']]) {
    assert.equal(story(hour).action.zone,zone)
  }
  const night=story(21)
  assert.equal(night.action.target,'clock')
  assert.equal(night.action.zone,null)
  assert.equal(story(30).action.zone,'town')
})

test('已售出作物且金币不足时提示免费种子，满田时避免要求在空地播种',()=>{
  const f=newFarm()
  f.stock=[2,1,0]
  f.coins=0
  f.plots.fill(null)
  assert.equal(guideDetail(f,'order').action.target,'seed0')
  f.plots.fill({crop:0,ready:1})
  const full=guideDetail(f,'order')
  assert.equal(full.action.target,'field')
  assert.match(full.text,/田地已满/)
})

test('喷灌不足 120 金时，区分领过和未领取宝箱的农场',()=>{
  const f=newFarm()
  f.coins=119
  assert.equal(guideDetail(f,'sprinkler').action.target,'step:chest')
  f.bonus=true
  assert.equal(guideDetail(f,'sprinkler').action.target,'order')
  f.coins=120
  assert.equal(guideDetail(f,'sprinkler').action.target,'shop')
})

test('伙伴材料齐备的部分无需重复收集，技能收益与推荐的伙伴相符',()=>{
  const f=newFarm()
  f.pets.trips[0]=1
  const rabbit=guideDetail(f,'pet')
  assert.match(rabbit.text,/种胡萝卜/)
  assert.doesNotMatch(rabbit.text,/采药草/)
  assert.match(rabbit.gain,/春露.*12 生命/)
  f.pets.levels[1]=1
  f.pets.trips[1]=1
  f.stock[1]=f.bag.tea=1
  const owl=guideDetail(f,'pet')
  assert.match(owl.text,/霜羽鸮/)
  assert.match(owl.gain,/霜息.*2.1 秒/)
  f.bag.tea=0
  f.pets.levels[2]=1
  f.pets.trips[2]=f.bag.bread=1
  assert.match(guideDetail(f,'pet').gain,/星火.*9 点伤害/)
})

test('预览深层目标只推荐已解锁的升降梯起点',()=>{
  const f=newFarm()
  for (const [best,from] of [[0,'苔光矿道」第 1 层'],[5,'霜晶洞」第 6 层'],[14,'熔心窟」第 11 层']]) {
    f.mine.best=best
    assert.ok(guideDetail(f,'ember').text.includes(from))
  }
})
