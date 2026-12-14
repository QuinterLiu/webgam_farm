import { engine } from './engine.js'

const W=288, H=144
const clamp=t=>Math.max(0,Math.min(t,1))
function surface() {
  const el=document.createElement('canvas')
  el.width=W
  el.height=H
  return el
}
function disc(c,color,x,y,r,h=r) {
  c.beginPath()
  c.ellipse(x,y,r,h,0,0,2*Math.PI)
  c.fillStyle=color
  c.fill()
}
function rect(c,color,x,y,w,h) {
  c.fillStyle=color
  c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
}
function gradient(c,y,h,top,bottom) {
  const g=c.createLinearGradient(0,y,0,y+h)
  g.addColorStop(0,top)
  g.addColorStop(1,bottom)
  rect(c,g,0,y,W,h)
}

// Paint a fixed shoreline once per outing. Animated water and fish are separate.
function landscape(c,period) {
  const night=period===3
  const [sky,haze,light,shallow,deep]=[
    ['#79c8ef','#ffdfa6','#fff8be','#79dac8','#105480'],
    ['#58b6ee','#c2f2f7','#fff8c5','#58ccc4','#124e80'],
    ['#a074bb','#ffb572','#ffeb9b','#ec9e7c','#354778'],
    ['#141e4a','#71639d','#ebf8ff','#525694','#0c2948']
  ][period]
  gradient(c,0,48,sky,haze)
  const sun=night?226:58
  disc(c,light+'35',sun,22,18)
  disc(c,light,sun,22,10)
  if (night) {
    disc(c,'#383662',sun-4,18,9)
    for(let i=0;i<56;i++) rect(c,'#fff8cf',i*67%W,i*i*7%29,1,1)
  } else {
    for (const [x,y] of [[10,13],[85,26],[211,11],[256,23]]) {
      rect(c,'#fffee2b0',x,y,33,2)
      rect(c,'#ffffefb0',x+6,y-2,17,2)
      rect(c,'#ffffefb0',x+11,y-4,8,2)
    }
  }
  for(let x=0;x<W;x+=2) {
    const ridge=Math.floor(33+6*Math.sin(x/16)+3*Math.cos(x/6)+2*Math.sin(x*1.7))
    rect(c,night?'#3a396a':'#6d9ca5',x,ridge,2,48-ridge)
    rect(c,night?'#52527a':'#a2c1b2',x,ridge,2,2)
    const hill=40+Math.sin(x/23)*4+Math.sin(x)*1.5
    rect(c,night?'#232f56':'#366c75',x,hill,2,48-hill)
  }
  gradient(c,47,97,shallow,deep)
  for(let x=0;x<W;x+=4) {
    const edge=Math.abs(x-W/2)/144
    const h=3+Math.pow(edge,4)*(15+12*Math.cos(x*2))+Math.sin(x)*2
    for(let i=0;i<h;i+=2) {
      const w=1+Math.floor(i/3)%4
      rect(c,night?'#102642':'#235653',x-w,46-h+i,w*2+1,3)
      rect(c,night?'#284467':'#58a56a',x-w,46-h+i,w,1)
    }
    rect(c,night?'#1b365c':'#bed577',x,46,4,1+edge*2)
    rect(c,'#122e5255',x,49,4,h/2)
  }
  for (let i=0;i<90;i++) {
    rect(c,i%3?'#acfff52e':'#04324a24',i*71%W,49+(i*37)%89,2+i%11,1)
    if (i<30) rect(c,light+'65',sun+Math.sin(i*49)*i*.8-i/5,49+i*1.3,3+i%9,1)
  }
  // Dock planks, knots and two mooring posts.
  for(let i=0;i<6;i++) {
    const x=59-i*9,y=105+7*i
    rect(c,'#40252a',-1,y,x,9)
    rect(c,'#ad633a',0,y+1,x-2,6)
    rect(c,'#f4b861',0,y+1,x-2,2)
    rect(c,'#733d31',x-8,y+4,2,2)
    rect(c,'#87412b',6,y+4,14+i%3*5,1)
  }
  for (const [x,y] of [[8,85],[43,101]]) {
    rect(c,'#4f2d26',x,y,11,20)
    rect(c,'#c88441',x+2,y,5,17)
    disc(c,'#ffe296',x+5,y,6,2)
    disc(c,'#b46734',x+5,y,3,1)
    for(let i=0;i<3;i++) rect(c,'#f2bf67',x-1,y+5+i*3,13,2)
  }
  for (const [x,y,r] of [[244,120,14],[269,88,10],[260,126,10],[231,129,8],[28,76,9],[18,70,6]]) {
    disc(c,'#092f4577',x,y+3,r,r*.47)
    disc(c,night?'#27746b':'#508837',x,y,r,r*.43)
    disc(c,night?'#639660':'#99cb4a',x,y-1,r-1,r*.33)
    if (r>=10) {
      for (let i=-1;i<=1;i++) disc(c,i?'#fc86ac':'#fff2cf',x+i*3,y-4,2,3)
      rect(c,'#ffc545',x-2,y-3,5,2)
    }
  }
  for(let i=0;i<31;i++) {
    const x=246+i*19%44, h=6+(x-245)*(.45+.5*Math.sin(i*8))
    for(let y=0;y<h;y++) rect(c,i%2?'#42723b':'#84a640',x+Math.sin(i)*y/3,143-y,2,1)
    if (i%6===0) rect(c,'#bd6331',x+Math.sin(i)*h/3,137-h,3,7)
  }
  if (night) rect(c,'#04113e4d',0,0,W,H)
}

function fish(c,x,y,dir,tail,color) {
  c.save()
  c.translate(x,y)
  c.scale(dir,1)
  const rare=color==='gold'
  const body=!color?'#063448':rare?'#ff9631':'#73ddf5'
  if (!color) c.globalAlpha=.5
  for(let i=0;i<6;i++) rect(c,body,-8-i,tail-i*.6,1,2+i)
  rect(c,body,-4,-5,6,4)
  disc(c,body,0,0,9,4)
  if (color) {
    rect(c,rare?'#ffd65b':'#318fbf',-6,-3,11,2)
    rect(c,'#fff4d4',-4,1,11,2)
    rect(c,'#fff',4,-3,3,3)
    rect(c,'#25243e',5,-2,2,2)
    rect(c,rare?'#e56328':'#268bbe',-2,-1,3,2)
  }
  c.restore()
}
function draw(c,base,s,t,reduce) {
  const now=s.now(), p=s.phase
  const caught=p==='gold'||p==='blue', bite=p==='bite'
  const waiting=p==='waiting'||p==='casting'
  const age=Math.max(0,now-s.changed)
  const targetX=s.x, targetY=s.y
  const flying=waiting?clamp((now-s.started)/550):1
  const approach=p==='waiting'?clamp((now-s.started-550)/(s.bite-s.started-550)):1
  const pull=p==='pulling'||caught
  const a=reduce?0:t/1000
  c.drawImage(base,0,0)
  for(let i=0;i<42;i++) {
    const fade=.52+.42*Math.sin(a*2+i*5)
    c.globalAlpha=fade
    rect(c,'#b1ffff',i*43%W+Math.sin(a+i)*3,50+i*53%80,2+i%6,1)
  }
  c.globalAlpha=1
  for(let i=0;i<3;i++) {
    const dir=i%2?1:-1
    fish(c,144+dir*((a*15+i*101)%334-167),66+i*22+3*Math.cos(a+i),dir,Math.sin(5*a+i)*2)
  }
  if (waiting || bite || p==='lost' && age<600) {
    const distance=p==='lost'?age/4:(1-approach)*103
    const side=targetX>160?-1:1
    fish(c,targetX+side*distance,targetY+3+5*Math.sin(distance*.1),p==='lost'?side:-side,2*Math.cos(10*a))
  }
  // A falling float follows a parabolic cast, then takes up slack on the strike.
  const tipX=pull?44:81, tipY=pull?16:41+Math.sin(a*2)
  const x=tipX+(targetX-tipX)*flying
  const y=tipY+(targetY-tipY)*flying-72*flying*(1-flying)
  for(let i=0;i<70;i++) {
    const u=i/69
    const px=15+(tipX-15)*u, py=121+(tipY-121)*u-(pull?25:12)*u*(1-u)
    rect(c,'#3f2a20',px-1,py-1,4,4)
    rect(c,i%15<3?'#623721':'#ffbc4a',px,py,2,3)
  }
  disc(c,'#633627',27,104,5)
  disc(c,'#ffc94f',27,104,3)
  if (p==='idle'||p==='lost') {
    const dx=targetX+Math.sin(a)*8
    c.strokeStyle='#fff5a5'
    c.beginPath(); c.ellipse(dx,targetY,16+Math.cos(a*2),6,0,0,Math.PI*2);c.stroke()
    rect(c,'#fff7b4',dx-4,targetY,9,1)
    rect(c,'#fff7b4',dx,targetY-4,1,9)
  } else if (!pull) {
    const by=y+(bite?4+Math.sin(a*21)*2:Math.sin(a*4)*1.5)
    c.beginPath();c.moveTo(tipX,tipY)
    c.quadraticCurveTo((tipX+x)/2,by+(bite?-8:4),x,by)
    c.strokeStyle='#fff9db';c.stroke()
    if (flying===1) {
      for(let j=0;j<3;j++) {
        const r=5+(a*(bite?34:12)+j*7)%21
        c.beginPath();c.ellipse(x,y,r,r*.32,0,0,Math.PI*2)
        c.strokeStyle=bite?'#fff8b1':'#dbffff93';c.stroke()
      }
    }
    rect(c,'#443439',x-1,by-13,3,11)
    rect(c,'#ff5c37',x,by-13,1,10)
    disc(c,'#473536',x,by-4,5)
    disc(c,'#ff4324',x,by-4,4)
    rect(c,'#fff5bd',x-4,by-5,8,3)
    if (bite) {
      rect(c,'#ffdf40',x-2,by-32,5,12)
      rect(c,'#ffdf40',x-2,by-18,5,4)
    }
  }
  if (bite || pull || p==='lost' && age<650) {
    for(let i=0;i<16;i++) {
      const u=((reduce?180:age)+i*37)%630/630
      const dx=targetX+(i%2?1:-1)*(6+i*2)*u
      rect(c,'#ebffff',dx,targetY-(55+i*4)*u*(1-u),2,3)
    }
  }
  if (caught) {
    const u=reduce?1:clamp(age/580)
    c.save()
    c.translate(x+(144-x)*u,y+(80-y)*u-27*Math.sin(u*Math.PI)+Math.sin(3*a)*2)
    c.scale(1+u*2.4,1+u*2.4)
    c.rotate(-.24)
    fish(c,0,0,1,Math.sin(a*5),p)
    c.restore()
    for(let i=0;i<9;i++) {
      const px=144+50*Math.sin(i*2.4),py=79+26*Math.cos(i*2.4)
      if (Math.sin(i+a*4)>0) {
        rect(c,'#ffed78',px-2,py,5,1)
        rect(c,'#fff4b6',px,py-3,1,7)
      }
    }
  }
}

export function mountPond(holder,state,period) {
  const base=surface(), image=surface(), c=image.getContext('2d')
  const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches
  const gauge=document.getElementById('bite-time')
  let game,closed=false,raf,previous=-100
  landscape(base.getContext('2d'),period)
  holder.replaceChildren(image)
  function render(t) {
    if (t-previous < (reduce?90:31)) return
    previous=t
    draw(c,base,state,t,reduce)
    if (state.phase==='bite') gauge.style.transform='scaleX('+clamp((state.bite+1800-state.now())/1800)+')'
  }
  // A player may open the lake while the engine is still in transit.
  function fallback(t) {
    render(t)
    raf=requestAnimationFrame(fallback)
  }
  fallback(performance.now())
  engine().then(Phaser=>{
    if (closed) return
    class Angling extends Phaser.Scene {
      create() {
        this.textures.addCanvas('water',image)
        this.add.image(0,0,'water').setOrigin(0)
        cancelAnimationFrame(raf)
        if (!closed) holder.replaceChildren(this.game.canvas)
      }
      update(time) { render(time) }
    }
    game=new Phaser.Game({
      // Boot off the DOM. Swap in the renderer only after its texture is ready.
      type:Phaser.CANVAS, parent:document.createElement('div'), width:W,height:H,
      scene:Angling, pixelArt:true, banner:false,autoFocus:false,
      fps:{target:reduce?10:30,forceSetTimeOut:true},
      input:{keyboard:false,mouse:false,touch:false,gamepad:false,windowEvents:false},
      scale:{mode:Phaser.Scale.NONE,expandParent:false},audio:{noAudio:true}
    })
  }).catch(()=>{}) // The canvas fallback still runs if the engine cannot load.
  return ()=>{
    closed=true
    cancelAnimationFrame(raf)
    game?.destroy(true)
    holder.replaceChildren()
  }
}
