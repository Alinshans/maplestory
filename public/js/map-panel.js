import { stages, chapters, CITY, BOSS, edges, openMap, questStatus, route, species } from './atlas.js'
import { icon } from './art.js'

export function quest(q) {
  const { chapter: c, done, finished, progress, index, next, onSite } = questStatus(q)
  const stage = stages[c.zone]
  const action = finished ? (q.zone === CITY ? '继续冒险' : '回到风铃城') :
    done || !onSite ? '前往' + stages[next].name : '继续冒险'
  return '<div class="chapter-art" style="background-image:url(/art/' + stage.art + '.webp)"><span>' +
    (finished ? '主线通关' : '第 ' + (index + 1) + ' 章　·　' + c.zones.map(id => stages[id].name).join(' / ')) + '</span><h2>' +
    (finished ? '明天见，冒险家！' : c.title) + '</h2></div>' +
    '<section class="dialogue">' + icon(stage.guide, 'creatures') + '<div><b>' + stage.npc + '</b><p>' +
    (done ? c.after : c.story) + '</p></div></section>' +
    '<div class="row objective"><strong>' + (done ? '✓ 已完成' : '当前目标') + '</strong> 击败' + c.target +
    ' <b>' + progress + ' / ' + c.count + '</b></div>' +
    (done && !finished ? '<p class="muted">下一章　' + chapters[q.cleared].title + ' · ' + stages[next].name + '</p>' : '') +
    '<div class="actions"><button data-panel="map" class="soft">世界地图</button><button class="gold" data-action="continue">' + action + '</button></div>'
}

const coords = id => stages[id].point.map((n,i) => (n + 0.5) * (i ? 25 : 100 / 6))
const areaLevel = s => s.safe ? '安全区' : 'Lv.' + s.min + (s.min === s.max ? '' : '–' + s.max)
export function worldMap(q, focus, players) {
  const objective = chapters[q.cleared]
  const path = route(q,focus)
  const selected = stages[focus]
  const parts = ['<div class="atlas"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">']
  for (const [from,to] of edges) {
    const [x1,y1] = coords(from), [x2,y2] = coords(to)
    const linked = path.includes(from) && path.includes(to)
    const seen = q.visited.includes(from) && q.visited.includes(to)
    parts.push('<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" class="' +
      (linked ? 'route' : seen ? 'seen' : '') + '"/>')
  }
  parts.push('</svg>')
  for (const s of stages) {
    const id = s.zone
    const [x,y] = coords(id)
    const mark = q.zone === id ? '我' : objective?.zones.includes(id) ? '!' : s.safe ? '城' : s.boss ? '王' : ''
    const count = players.filter(p => p.zone === id).length
    parts.push('<button data-focus="' + id + '" class="pin' + (id === q.zone ? ' here' : '') +
      (s.safe ? ' safe' : s.boss ? ' elite' : '') + (q.visited.includes(id) ? ' visited' : '') +
      '" aria-pressed="' + (focus === id) + '" style="left:' + x + '%;top:' + y + '%;">' +
      '<i style="background-image:url(/art/thumb/' + s.art + '.webp)">' + (mark ? '<b>' + mark + '</b>' : '') +
      (count && q.zone !== id ? '<u>' + count + '人</u>' : '') + '</i>' +
      '<strong>' + s.name + '</strong><small>' + (openMap(q,id) ? areaLevel(s) : '未解锁') + '</small></button>')
  }
  parts.push('</div>')
  const enemies = selected.safe ? '恢复生命和魔法 · 补给商人' :
    [...(selected.species ?? []).map(kind => species[kind][0]),selected.boss?.name].filter(Boolean).join(' · ')
  const next = path[1]
  const here = q.zone === focus
  const note = !path.length ? '主线击败极夜龙皇后开放' : here ? '相邻地图　' + selected.neighbors.map(n => stages[n].name).join('、') :
    path.length > 2 ? '路线　' + path.map(n => stages[n].name).join(' → ') :
    q.visited.includes(focus) ? '已探索 · 可以直接传送' : objective?.zones.includes(focus) ? '主线目的地 · 可以直接传送' : '沿相邻传送门前往'
  parts.push('<div class="map-detail row"><i style="background-image:url(/art/thumb/' + selected.art + '.webp)"></i><div><b>' +
    selected.name + '　' + areaLevel(selected) + '</b><p>' + enemies + '</p><small>' + note + '</small></div>' +
    '<button class="gold" data-zone="' + (next ?? focus) + '" ' + (next == null ? 'disabled' : '') + '>' +
    (here ? '当前位置' : next == null ? '未解锁' : next === focus ? '前往' : '先到' + stages[next].name) + '</button></div>')
  parts.push('<div class="row map-legend"><span>我 当前位置　 ! 主线　 城 补给　 王 首领</span>' +
    (q.zone !== CITY ? '<button class="soft" data-zone="' + CITY + '">回风铃城</button>' : '') +
    (objective ? '<button class="soft" data-panel="quest">主线指引</button>' : '<button class="soft" data-focus="' + BOSS + '">无声王座</button>') + '</div>')
  return parts.join('')
}
