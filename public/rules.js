export const crops = [
  { name: '胡萝卜', cost: 0, seconds: 10, price: 4 },
  { name: '草莓', cost: 3, seconds: 20, price: 12 },
  { name: '玉米', cost: 6, seconds: 35, price: 22 }
]

export function order(round) {
  return [2 + round % 3, 1 + Math.floor(round / 2) % 3, 1 + round % 2]
}

export function reward(round) {
  return order(round).reduce((total, count, i) => total + count * crops[i].price, 15)
}

export function stage(plot, now) {
  if (!plot) return 'plant'
  if (!plot.ready) return 'water'
  return plot.ready <= now ? 'harvest' : 'grow'
}
