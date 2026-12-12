// Bounding boxes in the source PNGs. Index order follows the inventory and village roster.
const goods = [
  [59,87,281,242], [422,99,254,216], [769,54,255,288], [1114,84,276,241],
  [65,410,260,256], [415,425,261,227], [770,384,256,299], [1122,424,268,228],
  [84,782,211,211], [390,783,306,188], [788,762,205,250], [1114,737,269,279],
  [54,71,282,268], [411,82,261,257], [774,76,254,250], [1109,77,283,249],
  [52,430,280,248], [431,382,216,316], [782,395,216,293], [1144,390,247,301],
  [46,765,286,260], [392,772,290,250], [770,754,252,264], [1156,733,191,326]
]
const centers = [278,670,1093,1510,266,675,1077,1514]

function sprite(file, width, height, x, y, side) {
  const span = document.createElement('span')
  span.setAttribute('aria-hidden','true')
  Object.assign(span.style, {
    display:'inline-block', aspectRatio:'1', backgroundImage:'url('+file+'.png)',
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
