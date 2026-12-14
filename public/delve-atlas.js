// Source-square x, y, side. Ground sprites share a baseline near 93%. The bat floats above it.
const frames = [
  [41,54,372], [442,0,444], [905,29,396], [1325,1,442],
  [22,444,412], [462,450,400], [907,467,390], [1325,444,436]
]

export function delveIcon(index) {
  const [x,y,side] = frames[index]
  const span = document.createElement('span')
  span.setAttribute('aria-hidden','true')
  Object.assign(span.style, {
    display:'inline-block', aspectRatio:'1', backgroundImage:'var(--art-delve,url(delve.png))',
    backgroundRepeat:'no-repeat', backgroundSize:1774 / side * 100 + '% auto',
    backgroundPosition:x / (1774-side) * 100 + '% ' + y / (887-side) * 100 + '%'
  })
  return span
}
