import { npcs, chapters, endings } from './story.js'
import { initialBag, count, change, itemAction } from './items.js'
import { letters } from './mail.js'
import { clockAt } from './time.js'

export const materials = {
  town:['flour','egg','stone','herb'],
  woods:['wood','herb','berry','mushroom','ore','stone'],
  pier:['shell','reed','pearl','fish']
}
export const hearts = [2,5,9]
export function adventureDefaults() {
  return {
    bag:initialBag(), buffUntil:0, gathered:{}, main:[],
    friends:npcs.map(()=>({ bond:0, spoken:0, given:0, path:[], lastScene:0, sceneDays:[], claimed:[] }))
  }
}
export function harvestSize(farm,now) {
  const lit = clockAt(farm,now).period===3 && count(farm,'lantern')
  return (farm.buffUntil > now ? 2 : 1) * (lit ? 2 : 1)
}
export function gatherKey(zone,id) {
  return zone+'-'+id
}
export function ending(farm) {
  if (farm.main.length < chapters.length) return null
  const votes = farm.main.reduce((sum,n)=>sum+n,0)
  return endings[votes===chapters.length/2 ? farm.main.at(-1) : Number(votes>chapters.length/2)]
}
export function available(farm,quest,clock) {
  return (quest.period===undefined || quest.period===clock.period) &&
    Object.entries(quest.need).every(([id,n])=>count(farm,id)>=n)
}

// Called on a private candidate snapshot. The server supplies time and player location.
export function adventureAction(farm,cmd,now,zone) {
  const { action, npc, id, index, choice } = cmd
  const clock = clockAt(farm,now)
  if (action==='mail') {
    const letter = letters(farm,clock.day).find(entry=>entry.npc===npc && entry.index===index)
    if (!letter || letter.claimed) throw Error('信件尚未送达或回礼已领取')
    change(farm,letter.id,1)
    farm.friends[npc].claimed ??= []
    farm.friends[npc].claimed.push(index)
    return
  }
  if (action==='item') return itemAction(farm,cmd,clock,now)
  if (action==='gather') {
    if (!materials[zone]?.includes(id)) throw Error('附近没有这种材料')
    const key = gatherKey(zone,id)
    if (farm.gathered[key]>now) throw Error('伙伴刚采完，稍后再来')
    change(farm,id,harvestSize(farm,now))
    farm.gathered[key] = now + (id==='pearl' ? 45000 : 12000)
    return
  }

  if (!Number.isInteger(npc) || !npcs[npc] || npcs[npc].places[clock.period]!==zone) {
    throw Error('居民已离开，可以在手记中查看行程')
  }
  const friend = farm.friends[npc]
  if (action==='talk') {
    if (friend.spoken === clock.day) throw Error('今天已经聊过了')
    friend.spoken = clock.day
    friend.bond++
  } else if (action==='gift') {
    if (friend.given === clock.day) throw Error('今天已经送过礼了')
    const points = (id===npcs[npc].favorite ? 3 : 1) * (count(farm,'charm') ? 2 : 1)
    change(farm,id,-1)
    friend.given = clock.day
    friend.bond += points
  } else if (action==='quest') {
    const personal = cmd.kind==='arc'
    if (!personal && cmd.kind!=='main') throw Error('任务类别无效')
    const path = personal ? friend.path : farm.main
    const quest = (personal ? npcs[npc].arc : chapters)[index]
    if (index!==path.length || quest?.npc!==npc || ![0,1].includes(choice)) throw Error('任务已更新')
    if (personal && friend.lastScene===clock.day) throw Error('今天已听过这位居民的故事，明天再来吧')
    if (personal && friend.bond<hearts[index]) throw Error('好感度还不够')
    if (!available(farm,quest,clock)) throw Error('时段或材料已变化')
    for (const [key,n] of Object.entries(quest.need)) change(farm,key,-n)
    for (const [key,n] of Object.entries(quest.reward)) change(farm,key,n)
    farm.coins += quest.coins
    friend.bond++
    if (personal) {
      friend.lastScene = clock.day
      friend.sceneDays ??= []
      friend.sceneDays[index] = clock.day
    }
    path.push(choice)
  } else throw Error('未知互动')
}
