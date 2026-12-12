// Positions use percentages of the playable scene. A day on the farm never
// accelerates dodges, rescue windows, or the creatures' attacks underground.
export const caverns = [
  {title:'苔光矿道',image:'mine-moss',start:1},
  {title:'霜晶洞',image:'mine-ice',start:6},
  {title:'熔心窟',image:'mine-ember',start:11}
]
export const monsters = ['小苔灵','夜翼蝠','石甲虫','守护巨像']
export const minerals = ['灰岩','铜矿','星晶矿']
export const bounds = {left:7,right:93,top:28,bottom:81}
export const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y)
export const maxLife = mine => 40+8*mine.lamp
export const pulseCost = 35
export const dodgeCost = 20
export const food = {tea:12,bread:16,soup:22,pie:26,cake:32}
export const cavern = level => caverns[Math.floor((level-1)/5)]
export const closest = (hero, list) => list.reduce((a,b)=>!a || distance(hero,b)<distance(hero,a)?b:a,null)
export const veinEffects=['护盾 +4，最多 8','下一击远程双倍','重置震波并恢复 25 精力']
