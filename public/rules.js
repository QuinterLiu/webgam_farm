export const crops = [
  { name: '胡萝卜', cost: 0, seconds: 30, price: 2 },
  { name: '草莓', cost: 3, seconds: 40, price: 6 },
  { name: '玉米', cost: 6, seconds: 70, price: 10 }
]

// Introductory rewards are shared by the whole farm, even across reconnects.
export const eggSeconds = 30
export function eggReward(farm) {
  return farm.nests ? 12 : 45
}

export function fishReward(farm, kind) {
  if (farm.catches.some(Boolean)) return kind === 1 ? 4 : 0
  return kind === 1 ? 24 : 6
}

export function order(round) {
  return [2 + round % 3, 1 + Math.floor(round / 2) % 3, 1 + round % 2]
}

export function reward(round) {
  const bonus = round === 0 ? 39 : 5
  return order(round).reduce((total, count, i) => total + count * marketPrice(i, round), bonus)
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
