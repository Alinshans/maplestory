// Action -> physical key. One binding per action keeps swapping and
// validation deterministic on desktop, mobile keyboards and different IMEs.
export const defaultKeys = Object.freeze({
  slash: 'KeyA', gale: 'KeyS', meteor: 'KeyD', dash: 'KeyF',
  special: 'KeyQ', guard: 'KeyW', heal: 'KeyE', nova: 'KeyR',
  potion: 'Digit1', ether: 'Digit2',
  left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
  jump: 'Space', interact: 'KeyZ', bag: 'KeyB', quest: 'KeyV', map: 'KeyM', online: 'KeyO',
  profile: 'KeyC', help: 'KeyH', chat: 'Enter',
})
export const labels = {
  left: '向左', right: '向右', up: '向上 / 爬梯', down: '向下 / 下跳', jump: '跳跃',
  interact: '互动 / 继续', bag: '背包', quest: '主线任务', map: '世界地图', online: '冒险伙伴',
  profile: '角色资料', help: '操作指南', chat: '聊天',
}
const names = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: '空格', Enter: '回车',
  ControlLeft: 'Ctrl', ControlRight: '右Ctrl', ShiftLeft: 'Shift', ShiftRight: '右Shift',
  AltLeft: 'Alt', AltRight: '右Alt', Minus: '-', Equal: '=', Backslash: '＼', Backquote: '`',
  Comma: ',', Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']', Semicolon: '；', Quote: '’',
  PageUp: 'PgUp', PageDown: 'PgDn', Home: 'Home', End: 'End', Insert: 'Ins', Delete: 'Del',
}
export const keyLabel = code => names[code] || code.replace(/^Key|^Digit/, '').replace(/^Numpad/, '小')
export function validKey(code) {
  return typeof code === 'string' && (Object.hasOwn(names, code) || /^(?:Key[A-Z]|(?:Digit|Numpad)[0-9])$/.test(code))
}
export function validBindings(bindings) {
  if (!bindings || typeof bindings !== 'object' || Array.isArray(bindings)) return false
  const keys = Object.keys(defaultKeys)
  return Object.keys(bindings).length === keys.length &&
    keys.every(action => validKey(bindings[action])) && new Set(Object.values(bindings)).size === keys.length
}
export function swapKey(keys, action, code) {
  if (!Object.hasOwn(defaultKeys, action) || !validKey(code)) return null
  const existing = Object.keys(keys).find(key => keys[key] === code)
  const copy = { ...keys }
  if (existing) copy[existing] = keys[action]
  copy[action] = code
  return copy
}
export function resolveKey(keys, code) {
  const direct = Object.keys(keys).find(key => keys[key] === code)
  if (direct) return direct
  // Old combat shortcuts keep working only while the corresponding default
  // is unchanged and the player has not assigned that key to another action.
  const alias = {
    AltLeft: 'jump', ControlLeft: 'slash', KeyJ: 'slash', KeyK: 'gale', KeyL: 'meteor',
    ShiftLeft: 'dash', ShiftRight: 'dash', KeyI: 'bag',
  }[code]
  return alias && keys[alias] === defaultKeys[alias] ? alias : null
}
