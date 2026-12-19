import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Accounts } from './accounts.js'

// Keep credentials separate from game profiles, which go out to clients.
// Version 1 is the anonymous save format. Old profiles stay claimable once
// from a browser that still has the matching private token.
export class Saves {
  #records = new Map()
  #dirty = false
  #file

  constructor(dir) {
    let credentials = []
    if (dir) {
      mkdirSync(dir, { recursive: true })
      this.#file = join(dir, 'players.json')
      try {
        const data = JSON.parse(readFileSync(this.#file, 'utf8'))
        if (![1, 2].includes(data.version) || !Array.isArray(data.records)) throw new Error('Unknown save format')
        this.#records = new Map(data.records)
        if (data.version === 2) credentials = data.accounts
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    }
    this.accounts = new Accounts(this, this.#records, credentials)
  }

  touch() { this.#dirty = true }

  flush() {
    if (!this.#file || !this.#dirty) return
    const body = JSON.stringify({ version: 2, records: [...this.#records], accounts: this.accounts.serialize() })
    writeFileSync(this.#file + '.tmp', body, { mode: 0o600 })
    renameSync(this.#file + '.tmp', this.#file)
    this.#dirty = false
  }
}
