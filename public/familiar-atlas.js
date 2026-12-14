// Source x, y and square side. Each pair shares scale and a 93% foot line.
const frames = [
  [63,62,450], [535,56,450], [1020,44,466],
  [63,526,450], [534,526,450], [1031,512,466]
]

export function familiarIcon(index) {
  const [x,y,side] = frames[index]
  const span = document.createElement('span')
  span.setAttribute('aria-hidden','true')
  Object.assign(span.style, {
    display:'inline-block', aspectRatio:'1', backgroundImage:'var(--art-familiars,url(familiars.png))',
    backgroundRepeat:'no-repeat', backgroundSize:1536 / side * 100 + '% auto',
    backgroundPosition:x / (1536-side) * 100 + '% ' + y / (1024-side) * 100 + '%'
  })
  return span
}
