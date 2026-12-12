// A day starts at 06:00. Store only its real-time anchor, never the client's clock.
const hourMs = 25000
export const periods = ['清晨','白昼','黄昏','夜晚']
export const starts = [6,10,17,21]
export const locations = { farm:'农场', town:'汀铃镇', woods:'松影林', pier:'归帆埠', mine:'回声矿洞' }

export function clockAt(farm, now) {
  const minutes = Math.max(0, Math.floor((now-farm.dawn)*60/hourMs))
  const day = 1 + Math.floor(minutes/1440)
  const hour = (6 + Math.floor(minutes/60)) % 24
  const minute = minutes % 60
  const period = hour < 6 ? 3 : starts.findLastIndex(start => hour >= start)
  return {day, hour, minute, period, cycle:(day-1)*4+period}
}

export function advance(farm, now, target) {
  const {day,period} = clockAt(farm,now)
  if (!Number.isInteger(target) || target<0 || target>3) throw Error('时间无效')
  const days = day - 1 + (target <= period ? 1 : 0)
  farm.dawn = now - (days*24 + starts[target]-6)*hourMs
}
