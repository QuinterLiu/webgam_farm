// One coordinate space for simulating and drawing every attack. Centres and
// angles are fixed when the cue starts. A cast never follows a moving hero.
export const perfectWindow=450
export const patterns={
  leap:['扑跳','移出圆圈'],
  echo:['声弹','移出圆圈'],
  rush:['冲刺','侧身躲开'],
  smash:['落岩','离开落点'],
  ring:['地鸣','进内圈或退远'],
  cross:['裂隙','往斜角走']
}

export function cast(e,prey,level,now) {
  const enraged=e.kind===3 && e.hp<=e.max/2
  const cycle= level===5 ? ['smash','ring'] : level===10 ? ['cross','smash','ring'] : ['ring','cross','rush','smash']
  const turn=e.turn || 0
  const shape=['leap','echo','rush',cycle[turn%cycle.length]][e.kind]
  e.turn=turn+1
  const wait=enraged?1050:[980,1070,1250,1440][e.kind]
  const w={shape,x:prey.x,y:prey.y,at:now+wait,wait,size:[8,7,6,enraged?17:14][e.kind]}
  if (shape==='ring') {
    Object.assign(w,{x:e.x,y:e.y,size:31,inside:enraged?8:11})
  } else if (shape==='rush') {
    const a=Math.atan2(prey.y-e.y,prey.x-e.x)
    Object.assign(w,{angle:a,half:22,size:e.kind===3?9:6})
  } else if (shape==='cross') {
    Object.assign(w,{half:32,size:enraged?6:5})
  }
  return w
}

export function inDanger(w,p) {
  const x=p.x-w.x, y=p.y-w.y
  if (w.shape==='rush') {
    const c=Math.cos(w.angle),s=Math.sin(w.angle)
    return Math.abs(c*x+s*y)<=w.half && Math.abs(-s*x+c*y)<=w.size
  }
  if (w.shape==='cross') {
    return Math.min(Math.abs(x),Math.abs(y))<=w.size && Math.max(Math.abs(x),Math.abs(y))<=w.half
  }
  const range=Math.hypot(x,y)
  return range<=w.size && range>=(w.inside || 0)
}

export function threat(cave,hero,now) {
  let first=null
  for (const {wind:w} of cave.enemies) {
    if (w && w.at>=now && (!first || w.at<first.at) && inDanger(w,hero)) first=w
  }
  return first
}
