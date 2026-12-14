// Source squares [x, y, side], centered on the complete icon including motion cues.
const frames = [
  [39,35,380], [458,39,410], [898,22,420], [1323,19,434],
  [33,462,394], [458,452,420], [912,467,392], [1339,459,420]
]

export function techniqueIcon(index) {
  const [x,y,side] = frames[index]
  const span = document.createElement('span')
  span.setAttribute('aria-hidden','true')
  Object.assign(span.style, {
    display:'inline-block', aspectRatio:'1', backgroundImage:'var(--art-techniques,url(techniques.png))',
    backgroundRepeat:'no-repeat', backgroundSize:1774 / side * 100 + '% auto',
    backgroundPosition:x / (1774-side) * 100 + '% ' + y / (887-side) * 100 + '%'
  })
  return span
}
