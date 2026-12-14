// The journal reads the same durable milestones as the farm. No separate
// tutorial flags, rewards or prerequisites for joining an existing room.
import { crops, order, reward, stage, eggSeconds } from './rules.js'
import { count } from './items.js'
import { npcs, chapters } from './story.js'
import { clockAt, locations, periods } from './time.js'
import { equipment, upgrades } from './foundry.js'
import { companions, petGoal, petPower } from './companions.js'
import { cavern } from './mine-rules.js'

const goals = [
  ['order','交付第一单',f=>f.round>0],
  ['coop','从鸡舍收蛋',f=>f.nests>0],
  ['fish','钓到第一条鱼',f=>f.catches.some(Boolean)],
  ['chest','领取宝箱',f=>f.bonus],
  ['sprinkler','开启喷灌',f=>f.sprinkler],
  ['story','找邮差阿笺',f=>f.main.length>0],
  ['mine','开启首层阶梯',f=>f.mine.best>=1],
  ['bell','强化共鸣铃',f=>f.mine.bell>=1],
  ['pet','伙伴升到 2 级',f=>f.pets.levels.some(level=>level>=2)],
  ['moss','通过第 5 层',f=>f.mine.best>=5],
  ['ice','通过第 10 层',f=>f.mine.best>=10],
  ['ember','通过第 15 层',f=>f.mine.best>=15]
]

export function growth(farm) {
  const steps=goals.map(([id,title,check])=>({id,title,done:check(farm)}))
  return {steps,current:steps.find(s=>!s.done)?.id ?? null,total:steps.filter(s=>s.done).length}
}

const action=(label,target,zone='farm')=>({label,zone,target})
const need=(label,have,need=1)=>({label,have,need})
const camp=()=>action('前往矿洞营地','mine-start','mine')

// Point to the exact plots needed, including farms where someone sold crops
// before the first delivery. Highlighting a plot never spends shared stock.
function produce(f,now,required) {
  const missing=required.map((n,i)=>Math.max(0,n-f.stock[i]))
  const tiles=f.plots.map((plot,i)=>({i,crop:plot?.crop,state:stage(plot,now)}))
  for (const state of ['harvest','water','grow']) {
    const plots=tiles.filter(t=>{
      if (t.state!==state || !missing[t.crop]) return false
      missing[t.crop]--
      return true
    })
    if (!plots.length) continue
    const [label,text]={
      harvest:['标出要收的作物','点下方按钮，田里会亮起金框。点框里的成熟作物收获，先留够订单所需的数量。'],
      water:['标出缺水的作物','点下方按钮找出缺水的地块。再点地里的水壶浇水，作物就会开始生长。'],
      grow:['查看生长中的作物','等田里的倒计时结束，点成熟作物收获。']
    }[state]
    return {text,action:{...action(label,'field'),plots:plots.map(t=>t.i)}}
  }
  const index=missing.findIndex(n=>n)
  if (index<0) return null
  const crop=crops[index]
  if (!tiles.some(t=>t.state==='plant')) {
    return {text:'田地已满。先给缺水的作物浇水，收获一格后再种'+crop.name+'。',action:action('查看田地','field')}
  }
  if (crop.cost>f.coins) {
    return {text:'种'+crop.name+'还缺 '+(crop.cost-f.coins)+' 金。先种免费胡萝卜，收获后在共享仓库卖出多余的部分。',action:action('查看免费种子','seed0')}
  }
  return {text:'在田地下方选'+crop.name+'，点空地播种。'+(f.sprinkler?'喷灌器会自动浇水。':'再点一次浇水。'),action:action('找到'+crop.name+'种子','seed'+index)}
}

function companionTask(f) {
  // Prefer a companion that can already grow, otherwise one with field experience.
  const options=companions.map((pet,i)=>({pet,i,goal:petGoal(f,i)})).filter(o=>f.pets.levels[o.i]===1)
  const {pet,i,goal}=options.find(o=>o.goal.ready) || options.find(o=>o.goal.trips) || options[0]
  const needs=[need('随队开梯',goal.trips),...goal.supplies.map(s=>need(s.name,s.have,s.cost))]
  const sources={
    carrot:'在农场种胡萝卜',herb:'去松影林采药草',strawberry:'在农场种草莓',
    tea:'用两株药草泡茶',bread:'用面粉和鸡蛋制作面包，另留一枚鸡蛋',egg:'去鸡舍收蛋'
  }
  const missing=goal.supplies.filter(s=>s.have<s.cost).map(s=>sources[s.key])
  const text=goal.ready?'材料齐了，在伙伴小屋选'+pet.name+'，点「喂养升级」。':
    !goal.trips?'在小屋选'+pet.name+'出战，带它开启一次阶梯，再回营地喂养。':
    pet.name+'已完成历练。'+missing.join('，')+'。备齐后回小屋喂养。'
  const power=petPower(i,2)
  const gain=pet.skill+' · '+['全队回复 '+power.heal+' 生命','全场冻结 '+power.freeze/1000+' 秒','全场造成 '+power.damage+' 点伤害'][i]
  return {text,needs,gain,pet:i,action:{...action('查看'+pet.name,'companion'),pet:i}}
}

export function guideDetail(f,id,now=Date.now()) {
  const done=goals.find(g=>g[0]===id)[2](f)
  // Completion depends on milestones, never on still holding spent ingredients.
  function card(gain,text,action,needs=[],extra={}) {
    return done ? {gain,text:'全队已完成这一目标。',needs:[],action:null} : {gain,text,needs,action,...extra}
  }
  if (id==='order') {
    const amounts=order(0)
    const task=produce(f,now,amounts)
    return card('全队 +'+reward(0)+' 金，进入夏季',task?.text || '作物已备齐。在「小镇订单」点交付。交单会换季，想参加春季节会可先看「节会」。',
      task?.action || action('找到交付按钮','deliver'),amounts.map((n,i)=>need(crops[i].name,f.stock[i],n)))
  }
  if (id==='coop') {
    const gain='鸡蛋 ×1，首窝 +45 金，之后每窝 +12 金'
    if (f.eggsAt>now) {
      const fish=!f.catches.some(Boolean)
      return card(gain,'小鸡正在下蛋，倒计时结束后点鸡舍收蛋。'+(fish?'这时可以先去湖边钓鱼。':''),
        fish?action('先去湖边钓鱼','lake'):action('查看鸡舍','coop'),[],{until:f.eggsAt})
    }
    if (f.eggsAt) return card(gain,'蛋已准备好。点鸡舍，再点「收蛋」即可入库。',action('去鸡舍收蛋','coop'))
    const task=produce(f,now,[0,0,1])
    return card(gain,task?'鸡舍需要 1 根玉米。'+(task.action.plots && task.action.plots.every(i=>stage(f.plots[i],now)==='harvest')?'先收一根成熟玉米，再点鸡舍喂食。':task.text):'点鸡舍喂一根玉米，'+eggSeconds+' 秒后再来收蛋。背包里的鸡蛋不计入收蛋次数。',
      task?.action || action('去鸡舍喂食','coop'),[need('玉米',f.stock[2])])
  }
  if (id==='fish') return card('湖鱼 ×1，全队首条蓝鲫 +6 金或锦鲤 +24 金','点水面选落点抛竿。浮漂下沉、溅起水花时，在 1.8 秒内再点一次水面或按空格收竿。此后每条都能入库，锦鲤另奖 4 金。',action('去湖边钓鱼','lake'))
  if (id==='chest') {
    const needs=[need('订单',f.round),need('收蛋',f.nests),need('钓鱼',f.catches[0]+f.catches[1])]
    const missing=needs.findIndex(n=>!n.have)
    return card('全队 +100 金，仅领一次',missing<0?'三个条件已满足。点农场右侧的「成就」，再点「领取奖励」。':'先完成下方三项，再到农场的「成就」领取奖励。',
      missing<0?action('找到成就宝箱','chest'):action('查看前置目标','step:'+goals[missing][0]),needs)
  }
  if (id==='sprinkler') {
    const enough=f.coins>=120
    return card('永久自动浇水',enough?'点农场右侧的喷灌器，花 120 金购买。已播种的旱地也会自动浇水。':
      f.bonus?'继续交付订单或出售多余作物，攒够 120 金。':'优先完成成就宝箱，再攒够 120 金购买喷灌器。',
      enough?action('找到喷灌器','shop'):f.bonus?action('查看小镇订单','order'):action('查看宝箱条件','step:chest'),[need('金币',f.coins,120)])
  }
  if (id==='story') {
    const {period}=clockAt(f,now)
    const place=npcs[0].places[period]
    const home=place==='home'
    return card('金币 +8，木材 ×2，阿笺好感 +1',home?'阿笺已休息。等到清晨，去汀铃镇找红帽邮差。多人等候需要全员同意。':
      periods[period]+'的阿笺在'+locations[place]+'。点红帽邮差，选「主线 · '+chapters[0].title+'」。答案由全队共享。',
      home?action('打开时钟','clock',null):action('去'+locations[place]+'找阿笺','post',place))
  }
  if (id==='mine') return card('矿石入库，随行伙伴历练 +1','点矿灵持续鸣铃，预警变金时闪避。击退全部矿灵并挖两处矿，建议各挖一处铜矿和蓝色星晶矿，为强化做准备。',camp())
  if (id==='bell') {
    const price=upgrades[0]
    const needs=[need('铜矿',count(f,'ore'),price.material),need('星晶',f.mine.shards,price.shards),need('金币',f.coins,price.coins)]
    const ready=needs.every(n=>n.have>=n.need)
    return card('鸣铃和震波伤害 +'+equipment.bell.step,ready?'回到营地，点「装备升级」强化共鸣铃。背包中的手作铜铃是另一件物品。':'在矿洞开采铜矿和星晶矿，击退矿灵赚金币。备齐后回营地升级。',
      ready?action('找到装备升级','gear','mine'):camp(),needs)
  }
  if (id==='pet') {
    return done?card('伙伴升到 2 级，技能增强'):companionTask(f)
  }
  const depth={moss:5,ice:10,ember:15}[id]
  const gain=depth===15?'首次通关 +100 金，再次通关 +20 金':'解锁第 '+(depth+1)+' 层升降梯'
  const {title,start}=cavern(Math.min(f.mine.best+1,15))
  return card(gain,'从「'+title+'」第 '+start+' 层出发。第 '+depth+' 层击退巨像和其他矿灵，再采一处矿即可开梯。'+
    (depth===5?'地鸣时进内圈或退远。':depth===10?'十字裂隙朝斜角躲。':'巨像激怒后出招更快，留好闪避。'),camp(),[need('最深通关',f.mine.best,depth)])
}
