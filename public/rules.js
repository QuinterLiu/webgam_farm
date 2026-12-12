export const crops = [
  { name: '胡萝卜', cost: 0, seconds: 10, price: 4 },
  { name: '草莓', cost: 3, seconds: 20, price: 12 },
  { name: '玉米', cost: 6, seconds: 35, price: 22 }
]

export function order(round) {
  return [2 + round % 3, 1 + Math.floor(round / 2) % 3, 1 + round % 2]
}

export function reward(round) {
  return order(round).reduce((total, count, i) => total + count * marketPrice(i, round), 15)
}

export function stage(plot, now) {
  if (!plot) return 'plant'
  if (!plot.ready) return 'water'
  return plot.ready <= now ? 'harvest' : 'grow'
}

export const seasons = [
  {name:'春', image:'lake', crop:0},
  {name:'夏', image:'summer', crop:1},
  {name:'秋', image:'autumn', crop:2},
  {name:'冬', image:'winter', crop:null}
]

export function marketPrice(crop, round) {
  const season = seasons[round % seasons.length]
  return crops[crop].price * (season.crop === crop ? 1.5 : 1)
}
