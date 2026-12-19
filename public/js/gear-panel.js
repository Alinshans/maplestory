import { icon } from './art.js'
import { skills } from './content.js'
import { describe, grades, power, price, qualityColors, requiredLevel, setCounts, setEffects, sets, slotNames, statLabels, stats } from './equipment.js'

const materialIcons = [2,3,2,7,5,4,6,7,8,9,3,10,3,11,6,4,2,5,9,15,12,13,14,15]
export function lootIcon(entry, q) {
  if (entry.kind === 'gear') return describe(entry.item, q.job)
  if (entry.kind === 'material') return { icon: materialIcons[entry.sprite] ?? 8, name: entry.material, sheet: 'supplies' }
  if (entry.kind === 'coins') return { icon: 6, name: '金币', sheet: 'icons' }
  return { icon: skills[entry.kind].icon, name: skills[entry.kind].label, sheet: 'icons' }
}

export function attributes(q) {
  const s = stats(q)
  return '<div class="attributes"><span>攻击 <b>' + s.attack + '</b></span><span>生命 <b>' + s.health +
    '</b></span><span>魔法 <b>' + s.mana + '</b></span><span>速度 <b>' + s.speed + '</b></span></div>'
}
const signed = n => (n > 0 ? '+' : '') + n
function gearButton(q, item, selected, compact) {
  const gear = describe(item, q.job)
  const active = q.equipped.includes(gear.id)
  const current = q.inventory.find(e => e.id === q.equipped[gear.slot])
  const better = current && power(item) > power(current) && q.level >= gear.level
  return '<button class="gear-cell ' + (active ? 'worn' : '') + '" data-gear="' + item.id +
    '" style="--tint:' + qualityColors[item.grade] + '" aria-pressed="' + (selected === gear.id) +
    '" aria-label="' + gear.name + ' ' + (active ? '已装备' : '等级 ' + gear.level) + '">' + icon(gear.icon, gear.sheet) +
    '<small>' + (compact ? slotNames[item.slot] : 'Lv.' + gear.level) + '</small>' +
    (!compact && better ? '<strong>↑</strong>' : '') + '</button>'
}

function bonuses(q, tier) {
  const count = setCounts(q).get(tier) || 0
  return '<div class="set-list"><b>' + sets[tier] + '套装　' + count + ' / 6</b>' +
    setEffects(tier).map(({ pieces, stat, amount }) => '<p class="' + (count >= pieces ? 'active' : '') + '">' +
      (count >= pieces ? '✓ ' : '○ ') + pieces + ' 件　' + statLabels[stat] + ' +' + amount + (stat === 'crit' ? '%' : '') + '</p>').join('') + '</div>'
}

export function setOverview(q) {
  return '<div class="set-overview">' + [...setCounts(q)].map(([tier]) => bonuses(q,tier)).join('') + '</div>'
}

function detail(q, selected) {
  const item = describe(q.inventory.find(e => e.id === selected), q.job)
  const wearing = q.equipped.includes(selected)
  const locked = q.level < item.level
  const current = q.inventory.find(e => e.id === q.equipped[item.slot])
  const diff = Math.round((power(item) - power(current)) * 10) / 10
  return '<section class="gear-detail"><div class="gear-title" style="--tint:' + qualityColors[item.grade] + '">' +
    icon(item.icon, item.sheet) + '<span><b>' + item.name + '</b><small>Lv.' + item.level + '　' + grades[item.grade] + ' · ' +
    (wearing ? '已装备' : slotNames[item.slot]) + '</small></span></div>' +
    '<div class="roll-head"><span>属性</span><span>基础</span><span>随机</span><span>合计</span></div>' +
    Object.entries(item.base).map(([stat, base]) => {
      const bonus = item.bonus[stat] || 0
      return '<div class="roll"><span>' + statLabels[stat] + '</span><span>' + base + '</span><span class="' +
        (bonus < 0 ? 'minus' : 'plus') + '">' + signed(bonus) + '</span><strong>' + (base + bonus) + (stat === 'crit' ? '%' : '') + '</strong></div>'
    }).join('') +
    '<small>评分 ' + power(item) + (wearing ? '' : '　对比身上 ' + signed(diff)) + '</small>' +
    bonuses(q, item.tier) + (wearing ? '' : '<div class="gear-actions"><button class="gold" data-item="' + selected + '" ' +
    (locked ? 'disabled>需要 Lv.' + item.level : '>穿戴') + '</button><button class="soft" data-sell="' + selected + '">出售 · ' +
    price(item) + '</button></div>') + '</section>'
}

function equipment(q, panel) {
  const wearing = q.equipped.map(id => q.inventory.find(e => e.id === id))
  const unequipped = q.inventory.filter(e => !q.equipped.includes(e.id)).sort((a, b) => b.id - a.id)
  const pick = q.inventory.find(item => item.id === panel.gearId) || unequipped[0] || wearing[0]
  panel.gearId = pick.id
  return '<div class="row gear-tools"><label><input id="auto-equip" type="checkbox" ' + (q.autoEquip ? 'checked' : '') +
    '> 自动穿戴高分装备</label><button class="soft" data-action="sortGear">一键穿戴</button></div>' +
    '<div class="equipment-layout"><div class="equipment-items"><h3>已装备</h3><div class="gear-grid wearing">' +
    wearing.map(e => gearButton(q, e, pick.id, true)).join('') + '</div><h3>装备背包　' + q.inventory.length +
    ' / 120</h3><div class="gear-grid">' + unequipped.map(e => gearButton(q,e,pick.id,false)).join('') +
    '</div>' + (!unequipped.length ? '<p class="muted">打倒怪物，走近地上的装备即可拾取。</p>' : '') +
    '</div>' + detail(q,pick.id) + '</div>'
}

function supplies(q) {
  return '<div class="row bag-heading"><h2>药水补给</h2><span>' + icon(6) + ' ' + q.coins + '</span></div><div class="inventory">' +
    ['potion', 'ether'].map(key => '<div class="stock">' + icon(skills[key].icon) + '<div><b>' + skills[key].label +
      ' × ' + q[key] + '</b><p>' + (key === 'potion' ? '恢复 60% 生命' : '恢复全部魔法') + '</p><div class="actions">' +
      '<button class="soft" data-use="' + key + '">使用</button><button class="gold" data-buy="' + key +
      '">50 金币 · 买 5 瓶</button></div></div></div>').join('') + '</div>'
}

function materials(q) {
  const entries = Object.entries(q.materials)
  if (!entries.length) return '<p class="hint">背包里还没有材料。走近战利品，可以拾取羽毛、爪子、齿轮和首领信物。</p>'
  return '<div class="inventory materials">' + entries.map(([name, m]) => '<div class="stock">' +
    icon(materialIcons[m.sprite] ?? 8, 'supplies') + '<span><b>' + name + '</b><small>怪物材料</small></span><strong>× ' +
    m.count + '</strong></div>').join('') + '</div>'
}

export function bag(q, panel) {
  const tab = panel.bagTab ?? 'gear'
  return attributes(q) + '<nav class="subtabs">' +
    [['gear','装备'],['supplies','消耗品'],['materials','其他']].map(([key,label]) =>
      '<button data-tab="' + key + '" aria-pressed="' + (tab === key) + '">' + label + '</button>').join('') +
    '</nav>' + (tab === 'gear' ? equipment(q, panel) : tab === 'supplies' ? supplies(q) : materials(q))
}
