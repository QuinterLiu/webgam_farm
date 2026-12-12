import { crops, order, reward, stage } from './public/rules.js'

export function newFarm() {
  const plots = Array(24).fill(null)
  for (const [index, crop] of [[0,0],[1,0],[6,1],[7,1],[4,2],[5,2]]) {
    plots[index] = { crop, ready: 1 }
  }
  plots[12] = { crop: 0, ready: 0 }
  return { plots, coins: 30, stock: [0,0,0], round: 0, picked: 0, version: 0 }
}

// Each successful command produces a new snapshot. Stale clicks never change intent.
export function apply(farm, command, now) {
  const { action, index, crop } = command
  const next = structuredClone(farm)
  next.version++
  const type = Number.isInteger(crop) && crops[crop]
  if (action === 'deliver') {
    const need = order(farm.round)
    if (command.round !== farm.round || need.some((n,i) => n > farm.stock[i])) {
      throw Error('请查看最新订单和库存')
    }
    next.stock = farm.stock.map((n,i) => n - need[i])
    next.coins += reward(next.round++)
  } else if (action === 'sell') {
    if (!type || !farm.stock[crop]) throw Error('仓库里没有这种作物')
    next.stock[crop]--
    next.coins += type.price
  } else {
    if (!Number.isInteger(index) || index < 0 || index >= farm.plots.length) throw Error('地块无效')
    const plot = next.plots[index]
    if (action !== stage(plot, now)) throw Error('地块状态已更新')
    if (action === 'plant') {
      if (!type || type.cost > farm.coins) throw Error('金币不足，可免费种胡萝卜')
      next.coins -= type.cost
      next.plots[index] = { crop, ready: 0 }
    } else if (action === 'water') {
      plot.ready = now + crops[plot.crop].seconds * 1000
    } else if (action === 'harvest') {
      next.stock[plot.crop]++
      next.picked++
      next.plots[index] = null
    } else throw Error('还在生长中')
  }
  return next
}
