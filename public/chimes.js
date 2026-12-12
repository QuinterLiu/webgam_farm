import { goodsIcon } from './atlas.js'
import { change } from './items.js'

const prize = 28
const names = ['低','中','高']
const pitches = [293.66, 369.99, 440]

// The first phrase sounds each bell once. The last has six strikes plus a
// softer seventh echo that is never part of the submitted score.
export function chimeScore(day) {
  if (!Number.isSafeInteger(day) || day < 1) throw Error('日期无效')
  const start = day % 3
  const order = day % 2 ? 1 : 2
  const intro = [start, (start+order)%3, (start+order*2)%3]
  let seed = day
  function phrase(length) {
    return Array.from({length}, () => {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
      return Math.floor(seed / 4294967296 * 3)
    })
  }
  return [intro, phrase(5), phrase(6)]
}

export function applyChimes(farm, { day, notes }, clock) {
  if (day !== clock.day) throw Error('已是新的一天，请重听钟谱')
  if ((farm.chimeDay ?? 0) >= day) throw Error('今天的钟楼奖励已领取')
  const expected = chimeScore(day).flat()
  if (!Array.isArray(notes) || notes.length !== expected.length || expected.some((n,i) => n !== notes[i])) {
    throw Error('钟谱不符，回声不算一拍')
  }
  change(farm, 'bell', 1)
  farm.coins += prize
  farm.chimeDay = day
}
