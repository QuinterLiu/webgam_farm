import { change, count, items } from './items.js'

// A pet's stage belongs to the farm. Each player independently chooses a
// companion and earns its combat charge for the current expedition.
export const companions = [
  {
    name:'嫩芽兔',skill:'春露',description:'全队治疗',habitat:'moss',
    meals:[null,{carrot:1,herb:1},{cake:1,shards:2}],
    notes:[
      '窗台上留一截胡萝卜，就会有小爪印。',
      '它把第一片嫩叶盖在了你的擦伤上。',
      '每次铃响，它都会挨个数一遍同伴。',
      '花冠绽开，花瓣落在每个人肩上，结成小小的护盾。'
    ]
  },
  {
    name:'霜羽鸮',skill:'霜息',description:'全场冻结',habitat:'ice',
    meals:[{fish:1,reed:1},{strawberry:1,tea:1},{pie:1,shards:2}],
    notes:[
      '码头的芦苇丛里，有双眼睛正盯着你的鱼篓。',
      '它叼来一根芦苇，把鱼仔细串好。',
      '茶沿结了一圈霜。它喜欢把草莓冻成冰球。',
      '三颗冰晶在它头顶亮起。一阵凉风吹过，伙伴们又有了精神。'
    ]
  },
  {
    name:'炭尾狐',skill:'星火',description:'全场伤害',habitat:'ember',
    meals:[{corn:1,berry:1},{bread:1,egg:1},{soup:1,shards:2}],
    notes:[
      '林子里飘来烤玉米的香味，野莓却少了两颗。',
      '它用尾尖的火星，把玉米烤得噼啪响。',
      '半夜有热面包落在枕头旁。它轻轻摇着尾巴。',
      '金色尾焰一分为二，第二团火专追漏网的矿灵。'
    ]
  }
]

export function petDefaults() {
  return {levels:[1,0,0],trips:[0,0,0]}
}

export function petPower(id,level) {
  const power={heal:0,shield:0,freeze:0,energy:0,damage:0,follow:0}
  if (!Number.isInteger(level) || level<1 || level>3) return power
  if (id===0) {
    power.heal=4+4*level
    if (level===3) power.shield=6
  } else if (id===1) {
    power.freeze=900+600*level
    if (level===3) power.energy=25
  } else if (id===2) {
    power.damage=3+3*level
    if (level===3) power.follow=10
  }
  return power
}

export function petGoal(farm,id) {
  const level=farm.pets.levels[id]
  const trips=farm.pets.trips[id]
  const need=[0,1,3][level]
  const meal=companions[id].meals[level]
  if (!meal) return null
  const supplies=Object.entries(meal).map(([key,cost])=>({
    key,cost,
    name:key==='shards'?'星晶':items[key].name,
    have:key==='shards'?farm.mine.shards:count(farm,key)
  }))
  return {trips,need,supplies,ready:trips>=need && supplies.every(s=>s.have>=s.cost)}
}

// Bind each feed to the stage the player saw. Shared supplies must cover the
// complete meal before any of them are taken, even on concurrent submissions.
export function applyPet(farm,{action,id,index}) {
  if (action!=='pet' || !Number.isInteger(id) || !companions[id] || !Number.isInteger(index)) {
    throw Error('伙伴操作无效')
  }
  if (index!==farm.pets.levels[id]) throw Error('伙伴已经成长，请重新查看')
  const goal=petGoal(farm,id)
  if (!goal) throw Error('伙伴已长大')
  if (goal.trips<goal.need) throw Error('还需要与伙伴一起探索矿洞')
  if (!goal.ready) throw Error('还缺少伙伴需要的材料')
  for (const {key,cost} of goal.supplies) {
    if (key==='shards') farm.mine.shards-=cost
    else change(farm,key,-cost)
  }
  farm.pets.levels[id]++
}
