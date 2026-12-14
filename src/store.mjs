import fs from 'node:fs'
import path from 'node:path'

export const DEFAULT_SETTINGS = {
  durakAdi: 'Taksi Durağı',
  hazirMesaj: 'Merhaba',
  karsilamaMesaji:
    'Merhaba 👋 {durak} hattına hoş geldiniz.\n\n🚕 Taksi çağırmak için lütfen *konumunuzu* gönderin.\n\n📎 (Ataş) ➜ Konum ➜ "Mevcut konumunu gönder"',
  konumAlindiMesaji:
    '✅ Konumunuz alındı. Taksiniz en kısa sürede yola çıkacak.\n\n{durak} olarak bizi tercih ettiğiniz için teşekkür ederiz.',
  karsilamaBeklemeSn: 30,
  botAktif: true,
  bildirimAktif: true,
  alarmAktif: true,
  alarmSurekli: true,
  alarmSes: 80,
  windowsIleBaslat: false
}

const MAX_CAGRI = 300

export class Store {
  constructor(dir) {
    this.dir = dir
    fs.mkdirSync(dir, { recursive: true })
    this.settingsFile = path.join(dir, 'ayarlar.json')
    this.callsFile = path.join(dir, 'cagrilar.json')
    this.settings = { ...DEFAULT_SETTINGS, ...this.#read(this.settingsFile, {}) }
    const calls = this.#read(this.callsFile, [])
    this.calls = Array.isArray(calls) ? calls : []
  }

  #read(file, fallback) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch {
      return fallback
    }
  }

  #write(file, data) {
    const tmp = file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2))
    fs.renameSync(tmp, file)
  }

  saveSettings(patch) {
    const clean = {}
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (patch[key] === undefined) continue
      if (typeof patch[key] !== typeof DEFAULT_SETTINGS[key]) continue
      clean[key] = patch[key]
    }
    this.settings = { ...this.settings, ...clean }
    this.#write(this.settingsFile, this.settings)
    return this.settings
  }

  addCall(call) {
    this.calls.unshift(call)
    if (this.calls.length > MAX_CAGRI) this.calls.length = MAX_CAGRI
    this.#write(this.callsFile, this.calls)
  }

  updateCall(id, patch) {
    const call = this.calls.find(c => c.id === id)
    if (!call) return null
    Object.assign(call, patch)
    this.#write(this.callsFile, this.calls)
    return call
  }

  clearCalls() {
    this.calls = []
    this.#write(this.callsFile, this.calls)
  }
}
