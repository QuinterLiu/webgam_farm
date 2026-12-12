import { change, count, items } from './items.js'

// Only these team records survive an expedition. All equipment starts at level zero.
export function mineDefaults() {
  return {
    best:0, shards:0, rocks:0, slain:0, cores:0, clears:0,
    bell:0, lamp:0, pick:0, errands:0
  }
}

export const equipment = {
  bell:{name:'共鸣铃', stat:'伤害', step:2, icon:'bell', material:'ore'},
  lamp:{name:'护身灯', stat:'生命上限', step:8, icon:'lantern', material:'ore'},
  pick:{name:'矿镐', stat:'采矿力', step:1, icon:'stone', material:'stone'}
}

export const upgrades = [
  {coins:8, shards:1, material:2},
  {coins:22, shards:3, material:4},
  {coins:42, shards:7, material:7}
]

// The mine letters can be played before or after either town ending.
export const errands = [
  {
    title:'会响的路标', npc:2,
    text:'进山那条岔路，雾一来就看不清。我想在木牌底下系一块石头。你采矿时帮我挑块敲起来最脆的。',
    reply:'挂好了。风一吹就响两下。可你听，山里怎么响了三下？',
    goal:'rocks', label:'采矿', amount:3, item:'stone', coins:10, shards:1
  },
  {
    title:'藏在第三响里', npc:0,
    text:'我追着那第三响，找到个旧信筒。矿灵围着它打转，我连信口都碰不到。帮我把它们引开，再留块铜矿修修筒盖吧。',
    reply:'里头有张皱巴巴的歌谱，背面粘满了种子。青栀认得这些小家伙。',
    goal:'slain', label:'击退矿灵', amount:5, item:'ore', coins:14, gift:'bread'
  },
  {
    title:'会唱歌的草', npc:4,
    text:'这是风哨草。第一处守卫身后的石缝里还长着几棵呢。带根芦苇来，我吹给你听。',
    reply:'听，三个音。镇上孩子从前会吹这首曲子，走在最后的人听见了，就知道前面有人在等。',
    goal:'cores', label:'击退首领', amount:1, item:'reed', coins:20, shards:2
  },
  {
    title:'冰封的最后一拍', npc:5,
    text:'旧谱上最后一个音被水洇了。听说第十层的冰壁能把声音留好久。带枚铜铃去，咱们给冰里的曲子找找调。',
    reply:'我记下来了，最后一拍足足空了三秒。小满小时候走得慢，大家总得等他一等。',
    goal:'best', label:'通关层数', amount:10, item:'bell', coins:32, gift:'cake'
  },
  {
    title:'等最后一盏灯', npc:7,
    text:'那张谱子是我塞进去的。以前我怕黑，总想让他们多等一会儿。现在轮到我守在洞口了。回来的路上，给我带块石头好吗？',
    reply:'一块挂在山口，一块挂在钟楼。以后哪怕最后一个人走得再慢，两边的风也会陪他把这支歌唱完。',
    goal:'clears', label:'通关第十五层', amount:1, item:'stone', coins:60, shards:4, gift:'charm'
  }
]

// The index binds a click to the exact price and commission visible at the time.
export function applyFoundry(farm, {action, op, id, index}) {
  const mine = farm.mine
  if (action!=='foundry' || typeof id!=='string' || !Number.isInteger(index) || index<0) {
    throw Error('营地操作无效')
  }
  if (op==='upgrade' && Object.hasOwn(equipment,id)) {
    if (index!==mine[id]) throw Error('装备等级已变动')
    if (index>=upgrades.length) throw Error('已升至最高级')
    const price = upgrades[index]
    const {material} = equipment[id]
    if (farm.coins<price.coins) throw Error('金币不足')
    if (mine.shards<price.shards) throw Error('星晶不足')
    if (count(farm,material)<price.material) throw Error(items[material].name+'不足')
    change(farm,material,-price.material)
    farm.coins -= price.coins
    mine.shards -= price.shards
    mine[id]++
  } else if (op==='errand' && id==='errand') {
    if (index!==mine.errands || index>=errands.length) throw Error('委托已更新或已完成')
    const job = errands[index]
    if (mine[job.goal]<job.amount) throw Error('尚未达成委托目标')
    change(farm,job.item,-1)
    if (job.gift) change(farm,job.gift,1)
    farm.coins += job.coins
    mine.shards += job.shards ?? 0
    mine.errands++
  } else {
    throw Error('营地操作无效')
  }
}
