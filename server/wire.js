import { encodeFrame } from '../public/js/wire.js'

const broadcasts = new Set(['act', 'hit', 'hurt', 'level', 'spell', 'chat', 'roster'])
const encoded = new WeakMap()

export function encoder(compact) {
  let inventory
  return data => {
    if (broadcasts.has(data.type)) {
      if (!encoded.has(data)) encoded.set(data, JSON.stringify(data))
      return encoded.get(data)
    }
    if (compact) {
      if (data.type === 'frame') return encodeFrame(data)
      if (data.type === 'welcome' || data.type === 'profile') {
        // The inventory is immutable between loot/sale events. Don't resend
        // hundreds of items on a level up, zone change or potion use.
        if (data.type === 'profile' && data.profile.inventory === inventory) {
          return JSON.stringify({ type: 'profile', profile: { ...data.profile, inventory: undefined } })
        }
        inventory = data.profile.inventory
      }
    }
    return JSON.stringify(data)
  }
}
