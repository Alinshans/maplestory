import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

export const nameKey = name => name.normalize('NFKC').toLowerCase()
export const validName = name => typeof name === 'string' && /^[\p{L}\p{N}_]{1,10}$/u.test(name)
export const digest = value => createHash('sha256').update(value).digest('hex')
const secret = () => randomBytes(24).toString('hex')
const BAD = '角色名或密码不正确。'
const EXPIRED = '登录已过期，请重新输入密码。'
const BUSY = '尝试过于频繁，请稍后再试。'
const validPassword = value => typeof value === 'string' && [...value].length >= 8 && [...value].length <= 128
const matches = (bytes, account) => timingSafeEqual(bytes, Buffer.from(account.hash, 'hex'))
const validToken = token => typeof token === 'string' && /^[a-f0-9]{48}$/.test(token)

// All password work stays off the simulation thread. Bound simultaneous KDF
// jobs as well as per-address / per-account attempts. No credentials in logs.
const derive = (password, salt) => new Promise((resolve, reject) => {
  scrypt(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 },
    (error, bytes) => error ? reject(error) : resolve(bytes))
})

export class Accounts {
  #names = new Map()
  #owners = new Map()
  #attempts = new Map()
  #active = 0

  constructor(saves, records, credentials) {
    this.saves = saves
    this.records = records
    for (const [key, account] of credentials) {
      const user = records.get(key)
      if (!user || !validName(user.name) || this.#names.has(nameKey(user.name))) throw new Error('Invalid account index')
      this.#names.set(nameKey(user.name), key)
      this.#owners.set(key, account)
    }
  }

  serialize() { return [...this.#owners] }

  rename(key, name) {
    if (!validName(name)) return false
    const occupied = this.#names.get(nameKey(name))
    if (occupied && occupied !== key) return false
    const q = this.records.get(key)
    this.#names.delete(nameKey(q.name))
    this.#names.set(nameKey(name), key)
    q.name = name
    this.saves.touch()
    return true
  }

  logout(key) {
    const account = this.#owners.get(key)
    if (account) {
      delete account.session
      this.saves.touch()
    }
  }

  #limit(key, cap, now) {
    if (this.#attempts.size > 5000) {
      for (const [id, v] of this.#attempts) if (v.expires <= now) this.#attempts.delete(id)
      if (this.#attempts.size > 5000) return true
    }
    let state = this.#attempts.get(key)
    if (!state || state.expires <= now) {
      state = { expires: now + 60000, count: 0 }
      this.#attempts.set(key, state)
    }
    return ++state.count > cap
  }

  #rotateSession(account) {
    const token = secret()
    account.session = { hash: digest(token), until: Date.now() + 12 * 3600000 }
    this.saves.touch()
    this.saves.flush()
    return token
  }

  async change(key, { current, next }, connected) {
    const account = this.#owners.get(key)
    const session = account?.session
    if (!session || !connected()) return { error: EXPIRED }
    if (!validPassword(current)) return { error: '当前密码不正确。' }
    if (!validPassword(next)) return { error: '新密码长度需要 8–128 个字符。' }
    if (current === next) return { error: '请设置不同的新密码。' }
    if (this.#active >= 4 || this.#limit('change:' + key,6,Date.now())) return { error: BUSY }
    this.#active++
    try {
      const verified = await derive(current,account.salt)
      if (!matches(verified,account)) return { error: '当前密码不正确。' }
      const salt = secret()
      const bytes = await derive(next,salt)
      // A second device or a logout may have superseded this request while
      // the two password derivations were running.
      if (this.#owners.get(key) !== account || account.session !== session || !connected()) return { error: EXPIRED }
      const replacement = { salt, hash: bytes.toString('hex') }
      this.#owners.set(key,replacement)
      try {
        return { token: this.#rotateSession(replacement) }
      } catch (error) {
        this.#owners.set(key,account)
        throw error
      }
    } finally { this.#active-- }
  }

  async open(msg, address, create) {
    const { password, mode, legacy, token } = msg
    const name = typeof msg.name === 'string' ? msg.name.trim().normalize('NFC') : ''
    const now = Date.now()
    if (!validName(name)) return { error: '角色名限 1–10 个汉字、字母、数字或下划线。' }
    const id = nameKey(name)
    let key = this.#names.get(id)
    let account = this.#owners.get(key)
    if (mode === 'resume') {
      if (!validToken(token) || !account?.session || account.session.until <= now ||
        account.session.hash !== digest(token)) return { error: EXPIRED }
      return { key, token, profile: this.records.get(key) }
    }
    if (mode !== 'login' && mode !== 'register') return { error: '请先登录。' }
    if (!validPassword(password)) {
      return { error: '密码长度需要 8–128 个字符。' }
    }
    if (this.#active >= 4 || this.#limit('addr:' + address, 36, now) ||
        this.#limit('name:' + id, 10, now)) return { error: BUSY }
    const salt = account?.salt ?? secret()
    let bytes
    this.#active++
    try { bytes = await derive(password, salt) } finally { this.#active-- }
    if (mode === 'register') {
      // Recheck after the async derivation. Only one registration can acquire
      // a name or an old anonymous save, even on simultaneous requests.
      if (this.#names.has(id)) return { error: '这个名字已被使用，请登录或换个名字。' }
      const oldKey = validToken(legacy) ? digest(legacy) : null
      if (legacy && (!this.records.has(oldKey) || this.#owners.has(oldKey))) {
        return { error: '旧存档不存在或已绑定，请登录或取消继承。' }
      }
      key = oldKey ?? secret()
      const profile = create(name, this.records.get(key))
      this.records.set(key, profile)
      this.#names.set(id, key)
      account = { salt, hash: bytes.toString('hex') }
      this.#owners.set(key, account)
    } else if (!account || this.#names.get(id) !== key || this.#owners.get(key) !== account || !matches(bytes,account)) {
      return { error: BAD }
    }
    this.#attempts.delete('name:' + id)
    return { key, token: this.#rotateSession(account), profile: this.records.get(key) }
  }
}
