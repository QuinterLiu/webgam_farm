import { count, change } from './items.js'
import { clockAt } from './time.js'

// One gathering per season. The last year attended is sufficient to retain each benefit.
export const festivals = [
  {
    title:'春信野餐', npc:0, period:1, zone:'woods',
    need:{bread:1,berry:2}, perk:'林间药草每次多采 1 株',
    intro:'阿笺把面包分成了八份，却只铺了七张餐巾。最后一位客人个头小，爱啄莓子，见到人就躲。它把邀请函塞进过窗缝。',
    question:'最后那份野莓留在哪儿？',
    options:['热闹的人群中间','远处一根平稳的树枝上','磨坊转动的水轮上'],answer:1,
    reply:'戴着一根白羽毛的小邮差跳了下来。它吃饱后，把一粒药草种子丢在你们的野餐布上。'
  },
  {
    title:'夏夜引航', npc:1, period:3, zone:'pier',
    need:{lantern:1,reed:2}, perk:'钓到锦鲤的概率从 20% 提至 35%',
    intro:'柏伯把风灯挂上桩头。芦苇荡里有刚出壳的水鸟，入睡前把所有亮光当成了月亮。今晚的船从西边来，鸟巢在东岸。',
    question:'怎样给船指路，又让幼鸟睡个好觉？',
    options:['把灯伸进芦苇荡','熄灭码头的灯','用苇帘遮住东侧灯光'],answer:2,
    reply:'船首划开了西边的一线金光。一个金灿灿的鱼尾巴跟在船尾后头，一路游回了港。'
  },
  {
    title:'秋分长桌', npc:3, period:2, zone:'town',
    need:{corn:1,soup:1}, perk:'每张小镇订单多得 10 金',
    intro:'阿焙把长桌接到广场尽头。第一排有位牙口不好的老人，第二排的孩子只要玉米，最后一排的客人拎着茶壶来换一张空杯。',
    question:'从前往后，先把这三样递给谁？',
    options:['汤、玉米、空杯','玉米、空杯、汤','空杯、汤、玉米'],answer:0,
    reply:'第三排把满杯的茶传回第一排，第一排又递来一张刚签好的长桌订货单。以后每季都办吧。'
  },
  {
    title:'冬晨校时', npc:5, period:0, zone:'town',
    need:{bell:1,tea:1}, perk:'浇水后作物生长时间缩短 20%',
    intro:'时安给育苗房装了定时铜铃。冷得发抖的小钟比钟楼慢五分钟。钟楼每天六点整开窗，育苗房也要同时开。',
    question:'小钟的闹铃应该拨到几点？',
    options:['六点整','五点五十五','六点零五'],answer:1,
    reply:'铃声和第一缕日光同时到了。玻璃窗里的水汽散开，嫩叶好像一夜之间长高了一截。'
  }
]

export function attend(farm,cmd,now,zone) {
  const {round,answer} = cmd
  const season = farm.round % 4
  const event = festivals[season]
  if (round!==farm.round || farm.stamps?.[season]===round) throw Error('本次节会已结束')
  if (zone!==event.zone || clockAt(farm,now).period!==event.period) throw Error('请按节会日程到场')
  if (answer!==event.answer) throw Error('再听一遍提示吧，没扣除物品')
  const costs = Object.entries(event.need)
  if (costs.some(([id,n])=>count(farm,id)<n)) throw Error('材料不足')
  for (const [id,n] of costs) change(farm,id,-n)
  farm.stamps ??= {}
  farm.stamps[season]=round
  farm.friends[event.npc].bond+=2
  farm.coins+=35
}

export function hasStamp(farm,season) {
  return Number.isInteger(farm.stamps?.[season])
}
