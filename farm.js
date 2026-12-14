import { petDefaults } from './public/companions.js'
import { mineDefaults } from './public/foundry.js'
import { crops, order, reward, stage, marketPrice, eggSeconds, eggReward } from './public/rules.js'

import { adventureDefaults, adventureAction } from './public/adventure.js'
import { attend, hasStamp } from './public/festivals.js'
import { change } from './public/items.js'

export function ranchDefaults() {
  return { ...adventureDefaults(), mine:mineDefaults(), pets:petDefaults(), dawn: Date.now(), eggsAt:0, nests:0, sprinkler:false, catches:[0,0], bonus:false }
}

export function newFarm() {
  const plots = Array(24).fill(null)
  for (const [index, crop] of [[0,0],[1,0],[6,1],[7,1],[4,2],[5,2]]) {
    plots[index] = { crop, ready: 1 }
  }
  plots[12] = { crop: 0, ready: 0 }
  return { ...ranchDefaults(), plots, coins: 30, stock: [0,0,0], round: 0, picked: 0, version: 0 }
}

// Each successful command produces a new snapshot. Stale clicks never change intent.
export function apply(farm, command, now, zone='farm') {
  const { action, index, crop } = command
  const next = structuredClone(farm)
  next.version++
  const type = Number.isInteger(crop) && crops[crop]
  const duration = type => type.seconds * (hasStamp(farm,3) ? 800 : 1000)
  if (action==='festival') {
    attend(next,command,now,zone)
  } else if (['item','gather','talk','gift','quest','mail'].includes(action)) {
    adventureAction(next,command,now,zone)
    if (action==='gather' && command.id==='herb' && zone==='woods' && hasStamp(farm,0)) change(next,'herb',1)
  } else if (action === 'feed') {
    if (farm.eggsAt || !farm.stock[2]) throw Error('需要一根玉米和空蛋窝')
    next.stock[2]--
    next.eggsAt = now + eggSeconds * 1000
  } else if (action === 'eggs') {
    if (!farm.eggsAt || farm.eggsAt > now) throw Error('还没有鸡蛋')
    next.eggsAt = 0
    next.nests++
    change(next,'egg',1)
    next.coins += eggReward(farm)
  } else if (action === 'upgrade') {
    if (farm.sprinkler || farm.coins < 120) throw Error('需要 120 金币且只能购买一次')
    next.coins -= 120
    next.sprinkler = true
    for (const plot of next.plots) {
      if (plot && !plot.ready) plot.ready = now + duration(crops[plot.crop])
    }
  } else if (action === 'bonus') {
    if (farm.bonus || !farm.round || !farm.nests || !farm.catches.some(Boolean)) {
      throw Error('尚未达成目标或奖励已领取')
    }
    next.bonus = true
    next.coins += 100
  } else if (action === 'deliver') {
    const need = order(farm.round)
    if (command.round !== farm.round || need.some((n,i) => n > farm.stock[i])) {
      throw Error('请查看最新订单和库存')
    }
    next.stock = farm.stock.map((n,i) => n - need[i])
    next.coins += reward(next.round++) + (hasStamp(farm,2) ? 10 : 0)
  } else if (action === 'sell') {
    if (!type || !farm.stock[crop]) throw Error('仓库里没有这种作物')
    next.stock[crop]--
    next.coins += marketPrice(crop, farm.round)
  } else {
    if (!Number.isInteger(index) || index < 0 || index >= farm.plots.length) throw Error('地块无效')
    const plot = next.plots[index]
    if (action !== stage(plot, now)) throw Error('地块状态已更新')
    if (action === 'plant') {
      if (!type || type.cost > farm.coins) throw Error('金币不足，可免费种胡萝卜')
      next.coins -= type.cost
      next.plots[index] = { crop, ready: farm.sprinkler ? now + duration(type) : 0 }
    } else if (action === 'water') {
      plot.ready = now + duration(crops[plot.crop])
    } else if (action === 'harvest') {
      next.stock[plot.crop]++
      next.picked++
      next.plots[index] = null
    } else throw Error('还在生长中')
  }
  return next
}
