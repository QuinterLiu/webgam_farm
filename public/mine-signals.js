// Coordinates are percentages of the arena, just like inDanger(). Scale the
// two axes separately so a warning still lines up on a narrow phone.
function circle(r) {
  return 'M '+r+' 0 A '+r+' '+r+' 0 1 0 '+(-r)+' 0 A '+r+' '+r+' 0 1 0 '+r+' 0 Z '
}
export function outline({shape,size:r,inside,half:a}) {
  if (shape==='rush') return `M${-a} ${-r}H${a}V${r}H${-a}Z`
  if (shape==='cross') return `M${-r} ${-a}H${r}V${-r}H${a}V${r}H${r}V${a}H${-r}V${r}H${-a}V${-r}H${-r}Z`
  return circle(r)+(inside?circle(inside):'')
}
function draw(node,d,transform) {
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 100 100')
  svg.setAttribute('preserveAspectRatio','none')
  svg.setAttribute('aria-hidden','true')
  const mark=document.createElementNS(ns,'path')
  mark.setAttribute('d',d)
  mark.setAttribute('vector-effect','non-scaling-stroke')
  mark.setAttribute('fill-rule','evenodd')
  if (transform) mark.setAttribute('transform',transform)
  svg.append(mark)
  node.replaceChildren(svg)
  return mark
}

export function tell(node,w,now,perfect) {
  if (node.at!==w.at) {
    node.at=w.at
    node.dataset.shape=w.shape
    draw(node,outline(w),`translate(${w.x} ${w.y}) rotate(${(w.angle || 0)*180/Math.PI})`)
  }
  node.classList.toggle('perfect',perfect)
  node.style.setProperty('--heat',Math.max(.2,.75-.55*(w.at-now)/w.wait))
}

export function impact(node,event) {
  if (event.shape) tell(node,event.shape,event.shape.at,false)
  else draw(node,`M ${event.x} ${event.y} L ${event.to.x} ${event.to.y}`)
}

// A short curved trail to each actual target. An empty centre leaves the
// health bar and the foot position readable while the effect plays.
export function linkPet(node,event,to) {
  node.dataset.pet=event.pet
  const x=event.x-5, y=event.y-2
  const bend=(x+to.x)/2
  const height=Math.min(y,to.y)-Math.min(14,6+Math.abs(to.x-x)*.3)
  draw(node,`M ${x} ${y} Q ${bend} ${height} ${to.x} ${to.y-2}`).setAttribute('pathLength','100')
}
