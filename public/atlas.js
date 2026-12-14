// Bounding boxes in the source PNGs. Index order follows the inventory and village roster.
const goods = [
  [51, 88, 296, 254], [412, 98, 267, 240], [760, 67, 274, 289], [1103, 82, 300, 263],
  [62, 402, 271, 276], [401, 421, 290, 249], [747, 390, 293, 308], [1110, 420, 288, 249],
  [75, 774, 227, 233], [373, 772, 330, 226], [778, 756, 220, 266], [1105, 734, 283, 288],
  [63, 80, 272, 260], [414, 73, 265, 277], [761, 80, 263, 258], [1102, 78, 282, 255],
  [52, 413, 290, 278], [426, 379, 238, 324], [767, 385, 236, 310], [1125, 386, 259, 309],
  [41, 753, 297, 285], [388, 761, 302, 275], [751, 739, 273, 292], [1134, 727, 218, 338]
]
const centers = [278,670,1093,1510,266,675,1077,1514]

function sprite(file, width, height, x, y, side) {
  const span = document.createElement('span')
  span.setAttribute('aria-hidden','true')
  Object.assign(span.style, {
    display:'inline-block', aspectRatio:'1', backgroundImage:'var(--art-'+file+',url('+file+'.png))',
    backgroundRepeat:'no-repeat', backgroundSize:width / side * 100 + '% auto',
    backgroundPosition:x / (width-side) * 100 + '% ' + y / (height-side) * 100 + '%'
  })
  return span
}

export function goodsIcon(index) {
  const [x,y,w,h] = goods[index]
  const side = Math.max(w,h)+20
  return sprite(index < 12 ? 'goods' : 'crafts',1448,1086,x+(w-side)/2,y+(h-side)/2,side)
}

export function localIcon(index) {
  // Each row shares one ground line, regardless of hats and hairstyles.
  return sprite('locals',1774,887,centers[index]-219,index<4 ? 0 : 446,438)
}
