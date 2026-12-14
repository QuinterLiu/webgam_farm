import { setupGuide } from './guide-ui.js'
import { letters } from './mail.js'
import { festivals, hasStamp } from './festivals.js'
import { chapters, endings, npcs } from './story.js'
import { locations, periods, starts } from './time.js'
import { available, ending, hearts } from './adventure.js'
import { count, items } from './items.js'
import { localIcon } from './atlas.js'
import { itemIcon } from './bag.js'

function add(parent,tag,text,style) {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  if (style) el.className = style
  parent.append(el)
  return el
}
function button(parent,label,click,style) {
  const btn = add(parent,'button',label,style)
  btn.onclick = click
  return btn
}
function title(dialog,text) {
  dialog.replaceChildren()
  const row = add(dialog,'h2',text)
  button(row,'返回',()=>dialog.close(),'dismiss')
}
function show(dialog) {
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function at(npc,period) {
  const place = npc.places[period]
  if (place!=='home') return locations[place]
  for (let i=1;i<4;i++) {
    const later = (period+i)%4
    if (npc.places[later]!=='home') return '休息中 · '+periods[later]+'在'+locations[npc.places[later]]
  }
}

export function setupJournal({getFarm,getClock,bag,visit,wait,act,notice,now,mine}) {
  const book = document.querySelector('#book')
  const talk = document.querySelector('#talk')
  const roster = document.querySelector('#roster')
  const task = document.querySelector('#quest-card')
  let zone, revision, tab='main', person=0, view, reply, pending=false

  const guide=setupGuide({book,getFarm,now,notice,visit,wait,mine,open})

  function requireItems(parent,quest) {
    const row = add(parent,'div','','needs')
    if (quest.period!==undefined) {
      const btn = button(row,periods[quest.period]+'交付',wait)
      btn.classList.toggle('lack',quest.period!==getClock().period)
    }
    for (const [id,n] of Object.entries(quest.need)) {
      const owned = count(getFarm(),id)
      const btn = button(row,items[id].name+' '+owned+'/'+n,()=>bag.open(items[id].ingredients?'craft':'bag',id))
      btn.prepend(itemIcon(id))
      btn.classList.toggle('lack',owned<n)
    }
  }

  function locate(parent,i) {
    const npc = npcs[i]
    const where = npc.places[getClock().period]
    if (where==='home') {
      button(parent,'等候 · '+at(npc,getClock().period),wait,'go')
    } else if (zone===where) {
      button(parent,'与'+npc.name+'交谈',()=>{
        book.close()
        document.querySelector('.local[data-npc="'+i+'"]')?.click()
      },'go')
    } else {
      button(parent,'前往'+locations[where]+' · '+npc.name,()=>{
        book.close()
        visit(where)
      },'go')
    }
  }

  function main(parent,full) {
    const f = getFarm()
    const index = f.main.length
    const quest = chapters[index]
    add(add(parent,'h2','雾里第七声'),'small',index+' / '+chapters.length)
    if (!quest) {
      const result = ending(f)
      add(parent,'h3',result.title)
      if (full) {
        const cover = add(parent,'div','','story-cover '+(result===endings[0]?'tower':'bells'))
        cover.setAttribute('role','img')
        cover.setAttribute('aria-label',result.title)
        add(parent,'p',result.text)
      } else button(parent,'回看结局',()=>open('main'))
      return
    }
    add(parent,'h3','第 '+(index+1)+' 章 · '+quest.title)
    if (full) {
      add(parent,'p',index===0 ? '暮钟停了七年，今早有人把农场的门牌写在了一封旧信上。先去找邮差。' :
        '上一幕　'+chapters[index-1].choices[f.main[index-1]].reply)
      add(parent,'p','线索人物 · '+npcs[quest.npc].name+'　'+at(npcs[quest.npc],getClock().period))
    }
    requireItems(parent,quest)
    locate(parent,quest.npc)
    if (full) add(parent,'small','全队共享选择。每一章的回答都会影响镇民最后的决定，平票时以最后一章为准。点材料可查来源与配方。')
  }

  function rosterList(parent) {
    const list = add(parent,'div','','faces')
    for (const [i,npc] of npcs.entries()) {
      const btn = button(list,npc.name,()=>open('friends',i))
      btn.prepend(localIcon(i))
      const f = getFarm().friends[i]
      add(btn,'small','♥ '+f.bond)
      btn.classList.toggle('here',zone===npc.places[getClock().period])
      btn.title = at(npc,getClock().period)
      if (book.open && tab==='friends' && parent!==roster) btn.setAttribute('aria-pressed',person===i)
    }
  }

  function profile() {
    const npc = npcs[person], friend = getFarm().friends[person]
    const line = add(book,'div','','bio')
    line.append(localIcon(person))
    const info = add(line,'div')
    add(info,'h3',npc.name+' · '+npc.role+'　♥ '+friend.bond)
    add(info,'p',npc.bio)
    add(info,'small','偏爱'+items[npc.favorite].name+'　每天问候和赠礼各一次')
    const schedule = add(book,'div','','schedule')
    for (const [p,place] of npc.places.entries()) {
      const row = add(schedule,'div',periods[p]+' '+starts[p]+'时')
      add(row,'b',locations[place] || '在家')
      if (getClock().period===p) row.className = 'here'
    }
    const path = friend.path.length
    if (path<npc.arc.length) {
      const quest = npc.arc[path]
      if (friend.lastScene===getClock().day) add(book,'small','今天的故事已完成，明早有信。')
      add(book,'b','羁绊 '+(path+1)+'/3 · '+quest.title+'　需要 ♥ '+hearts[path])
      requireItems(book,quest)
    } else add(book,'p','三幕故事均已完成，可以在回忆中重读。')
    locate(book,person)
    rosterList(book)
  }

  function festival() {
    const f = getFarm(), round=f.round, season=round%4
    const event=festivals[season], npc=npcs[event.npc]
    const {period}=getClock()
    const done=f.stamps?.[season]===round
    const row=add(book,'div','','bio')
    row.append(localIcon(event.npc))
    const info=add(row,'div')
    add(info,'h3',event.title+' · '+npc.name)
    add(info,'b',locations[event.zone]+'　'+periods[event.period]+' '+starts[event.period]+':00')
    add(info,'p',event.intro)
    if (done) {
      add(book,'p',event.reply)
      add(book,'b','本季已完成 · 金币 +35，'+npc.name+'好感 +2')
    } else {
      requireItems(book,event)
      add(book,'small','每季可参加一次，答对后才扣除物品。交付小镇订单将换季。')
      if (period!==event.period) button(book,'等到'+periods[event.period],wait,'go')
      else if (zone!==event.zone) locate(book,event.npc)
      else {
        add(book,'p',event.question)
        event.options.forEach((label,answer)=>{
          const btn=button(book,label,()=>interact('festival',{round,answer}),'go')
          btn.disabled=!available(f,event,getClock())
        })
        if (!available(f,event,getClock())) add(book,'small','还缺节会用品，点物品查看来源。')
      }
    }
    add(book,'small','','error')
    add(book,'h3','节会印章 · 首次完成永久生效')
    for (const [i,fest] of festivals.entries()) {
      const earned=hasStamp(f,i)
      const perk=add(book,'p',(earned?'✓ ':'○ ')+fest.title+'　'+fest.perk)
      if (earned) perk.className='earned'
    }
  }

  function inbox() {
    const mail=letters(getFarm(),getClock().day)
    if (!mail.length) add(book,'p','信箱空空的。每位居民每天可推进一幕羁绊，第二天清晨会寄来回信和一份小礼物。')
    for (const {npc,index,id,title,text,claimed} of mail) {
      const row=add(book,'details')
      row.dataset.key='letter-'+npc+'-'+index
      const heading=add(row,'summary',npcs[npc].name+' · '+title+(claimed?'':'　●'))
      heading.prepend(localIcon(npc))
      add(row,'p',text)
      const claim=button(row,(claimed?'已领取':'收下')+' · '+items[id].name,()=>interact('mail',{npc,index}),'claim')
      claim.prepend(itemIcon(id))
      claim.disabled=claimed
    }
    add(book,'small','','error')
  }

  function history() {
    const f = getFarm()
    function list(scenes,path,who) {
      if (!path.length) return
      add(book,'h3',who)
      path.forEach((choice,i)=>{
        const quest = scenes[i]
        const detail = add(book,'details')
        add(detail,'summary',quest.title+' · '+npcs[quest.npc].name)
        for (const text of quest.lines) add(detail,'p',text)
        add(detail,'b','你们选择了「'+quest.choices[choice].label+'」')
        add(detail,'p',quest.choices[choice].reply)
      })
    }
    if (!f.main.length && !f.friends.some(fr=>fr.path.length)) add(book,'p','还没有回忆。完成故事后，可以在这里重读对话与选择。')
    list(chapters,f.main,'雾里第七声')
    f.friends.forEach((fr,i)=>list(npcs[i].arc,fr.path,npcs[i].name))
  }

  function open(page='growth',i=person) {
    tab=page
    person=i
    title(book,'成长手记')
    const tabs = add(book,'div','','tabs')
    for (const [key,label] of [['growth','成长'],['main','主线'],['friends','居民'],['festival','节会'],['history','回忆'],['mail','来信']]) {
      button(tabs,label,()=>open(key)).setAttribute('aria-pressed',tab===key)
    }
    if (document.querySelector('#journal').classList.contains('has-post')) tabs.lastChild.classList.add('has-post')
    if (tab==='growth') guide.show()
    if (tab==='main') main(book,true)
    if (tab==='friends') profile()
    if (tab==='festival') festival()
    if (tab==='mail') inbox()
    if (tab==='history') history()
    show(book)
  }

  function meet(i) {
    const npc = npcs[i]
    if (npc.places[getClock().period]!==zone) return notice('居民已离开，打开手记查看行程')
    view = {i,mode:'hello'}
    reply = ''
    drawTalk()
    show(talk)
  }
  async function interact(action,fields) {
    if (pending) return
    pending=true
    try {
      return await act(action,fields)
    } finally { pending=false }
  }
  function drawTalk() {
    const {i,mode} = view
    const npc=npcs[i], f=getFarm(), friend=f.friends[i]
    const clock=getClock()
    title(talk,npc.role+' · '+npc.name)
    const line=add(talk,'div','','bio')
    line.append(localIcon(i))
    const info=add(line,'div')
    add(info,'b',npc.name+'　♥ '+friend.bond)
    if (mode==='result') {
      add(info,'p',reply)
      add(talk,'p',view.reward,'gains')
      if (view.kind==='arc') add(talk,'small','第二天清晨记得打开手记收信。')
      button(talk,ending(f) && view.final?'查看结局':'翻开手记',()=>{talk.close();open(view.kind==='main'?'main':'friends',i)},'go')
    } else if (npc.places[clock.period]!==zone) {
      add(info,'p','我得出发了。我们下次再聊！')
      button(talk,'查看行程',()=>{talk.close();open('friends',i)})
    } else if (mode==='quest') {
      const {kind,index,page} = view
      const quest = kind==='main' ? chapters[index] : npc.arc[index]
      const path = kind==='main' ? f.main : friend.path
      if (path.length!==index) {
        add(info,'p','伙伴已经完成这段故事。')
        button(talk,'看看他们的选择',()=>{talk.close();open('history')})
        return
      }
      add(info,'small',quest.title+'　'+(page+1)+' / '+quest.lines.length)
      add(info,'p',quest.lines[page])
      if (page===0 && kind==='main' && [0,10].includes(index)) {
        add(talk,'div','','story-cover '+(index===0?'town':'pier'))
      }
      if (page<quest.lines.length-1) {
        button(talk,'继续 ›',()=>{view.page++;drawTalk()},'go next')
      } else {
        requireItems(talk,quest)
        const ok = available(f,quest,clock)
        add(talk,'small',ok?'全队将保留这次决定，选择后提交所需物品。':'尚未符合交付条件。点上方物品查看来源。')
        quest.choices.forEach(({label,reply:answer},choice)=>{
          const btn=button(talk,label,async()=>{
            const original=view
            if (!(await interact('quest',{npc:i,kind,index,choice})) || view!==original) return
            const loot=Object.entries(quest.reward).map(([id,n])=>items[id].name+' ×'+n)
            view={mode:'result',i,kind,final:kind==='main' && index===chapters.length-1,
              reward:['金币 +'+quest.coins,'好感 +1',...loot].join('　')}
            reply=answer
            drawTalk()
          },'go choice')
          btn.disabled=!ok
        })
      }
      if (page) button(talk,'‹ 上一页',()=>{view.page--;drawTalk()},'minor')
    } else {
      const lines = npc.lines[clock.period]
      add(info,'p',reply || lines[(clock.day-1)%lines.length])
      if (mode==='gift') {
        add(talk,'p','偏爱'+items[npc.favorite].name+' · 选择一件送出')
        const grid=add(talk,'div','','gifts')
        for (const [id,item] of Object.entries(items)) {
          const n=count(f,id)
          if (!n) continue
          const btn=button(grid,item.name+' ×'+n,async()=>{
            if (!await interact('gift',{npc:i,id})) return
            reply = npc.favorite===id ? '你怎么知道我一直惦记着'+item.name+'？谢谢你！' : '给我的？谢谢，我会好好收着。'
            view.mode='hello'
            drawTalk()
          })
          btn.prepend(itemIcon(id))
          if (id===npc.favorite) btn.className='here'
        }
        if (!grid.childElementCount) add(grid,'p','背包空了，先去收集一些物品吧。')
        button(talk,'再想想',()=>{view.mode='hello';drawTalk()},'minor')
      } else {
        const bar = add(talk,'div','','tabs')
        const spoken = friend.spoken===clock.day
        const given = friend.given===clock.day
        button(bar,spoken?'已问候':'问候 +1',async()=>{
          if (await interact('talk',{npc:i})) {
            reply=lines[clock.day%lines.length]
            drawTalk()
          }
        }).disabled=spoken
        button(bar,given?'已赠礼':'赠礼',()=>{view.mode='gift';drawTalk()}).disabled=given
        button(bar,'行程',()=>{talk.close();open('friends',i)})
        function start(kind,index) {
          view={i,mode:'quest',kind,index,page:0}
          drawTalk()
        }
        const current=chapters[f.main.length]
        if (current?.npc===i) button(talk,'主线 · '+current.title,()=>start('main',f.main.length),'go story')
        const n=friend.path.length
        if (npc.arc[n]) {
          const tomorrow=friend.lastScene===clock.day
          const locked=friend.bond<hearts[n]
          button(talk,'羁绊 · '+npc.arc[n].title+(tomorrow?'　明日再来':locked?'　需要 ♥ '+hearts[n]:''),()=>start('arc',n),'go arc').disabled=tomorrow||locked
        }
      }
    }
    add(talk,'small','','error')
  }

  function refresh(place) {
    zone=place
    guide.tick(place)
    const f=getFarm()
    const key=[zone,getClock().cycle,f.version].join('/')
    if (key===revision) return
    revision=key
    const count=letters(f,getClock().day).filter(letter=>!letter.claimed).length
    document.querySelector('#journal').classList.toggle('has-post',count>0)
    task.replaceChildren()
    roster.replaceChildren()
    if (zone!=='farm' && zone!=='mine') {
      main(task,false)
      add(roster,'h2','镇民行程')
      rosterList(roster)
    }
    if (book.open && tab==='growth') {
      book.querySelector('.tabs').lastChild.classList.toggle('has-post',count>0)
    } else if (book.open) {
      const scroll = book.scrollTop
      const expanded = [...book.querySelectorAll('details')].filter(d=>d.open).map(d=>d.dataset.key || d.firstChild.textContent)
      open(tab)
      for (const d of book.querySelectorAll('details')) d.open = expanded.includes(d.dataset.key || d.firstChild.textContent)
      book.scrollTop = scroll
    }
    if (talk.open) drawTalk()
  }
  function leave() {
    talk.close()
    book.close()
  }
  return {open,meet,refresh,leave}
}
