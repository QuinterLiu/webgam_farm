// A day starts at 06:00. Only the shared calendar uses this time scale.
export const hourMs = 150000
const restCooldown = 5 * 60 * 1000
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

export function restWait(farm, now, target) {
  if (target > clockAt(farm, now).period) return 0
  return Math.max(0, Math.ceil(((farm.nextRestAt || 0) - now) / 1000))
}

export function advance(farm, now, target) {
  const {day,period} = clockAt(farm,now)
  if (!Number.isInteger(target) || target<0 || target>3) throw Error('时间无效')
  const wait = restWait(farm,now,target)
  if (wait) throw Error('请在 '+wait+' 秒后再等到次日')
  const tomorrow = target <= period
  if (tomorrow) farm.nextRestAt = now + restCooldown
  const days = day - 1 + Number(tomorrow)
  farm.dawn = now - (days*24 + starts[target]-6)*hourMs
}
