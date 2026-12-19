import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes, createHash } from 'node:crypto'

const keyOf = token => createHash('sha256').update(token).digest('hex')

// Resume tokens live in the browser. Only their digests are used as save keys.
// Batch dirty saves, then rename a complete file in the same directory.
export class Saves {
  #records = new Map()
  #dirty = false
  #file

  constructor(dir) {
    if (!dir) return
    mkdirSync(dir, { recursive: true })
    this.#file = join(dir, 'players.json')
    try {
      const { version, records } = JSON.parse(readFileSync(this.#file, 'utf8'))
      if (version !== 1 || !Array.isArray(records)) throw new Error('Unknown save format')
      this.#records = new Map(records)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }

  open(token, factory) {
    if (typeof token === 'string' && /^[0-9a-f]{48}$/.test(token)) {
      const key = keyOf(token)
      if (this.#records.has(key)) return { key, token, profile: this.#records.get(key) }
    }
    token = randomBytes(24).toString('hex')
    const key = keyOf(token)
    const profile = factory()
    this.#records.set(key, profile)
    this.touch()
    return { key, token, profile }
  }

  touch() {
    this.#dirty = true
  }

  flush() {
    if (!this.#file || !this.#dirty) return
    const body = JSON.stringify({ version: 1, records: [...this.#records] })
    writeFileSync(this.#file + '.tmp', body, { mode: 0o600 })
    renameSync(this.#file + '.tmp', this.#file)
    this.#dirty = false
  }
}
