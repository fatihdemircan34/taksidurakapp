import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import pino from 'pino'
import {
  makeWASocket,
  useMultiFileAuthState,
  makeCacheableSignalKeyStore,
  DisconnectReason,
  Browsers,
  jidDecode,
  isJidGroup,
  isJidBroadcast,
  isJidNewsletter,
  isJidStatusBroadcast,
  normalizeMessageContent,
  getContentType
} from 'baileys'

// Karşılama mesajıyla cevaplanacak mesaj türleri (tepki, silme vb. sistem mesajları hariç)
const CEVAPLANACAK_TURLER = new Set([
  'conversation',
  'extendedTextMessage',
  'imageMessage',
  'videoMessage',
  'audioMessage',
  'stickerMessage',
  'documentMessage',
  'contactMessage',
  'contactsArrayMessage'
])

const ESKI_MESAJ_SN = 5 * 60 // bundan eski yazılara karşılama gönderilmez
const ESKI_KONUM_SN = 30 * 60 // bundan eski konumlar çağrı sayılmaz

export function telefonNormalize(girdi) {
  let d = String(girdi || '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.length === 11 && d.startsWith('0')) d = '90' + d.slice(1)
  else if (d.length === 10 && d.startsWith('5')) d = '90' + d
  return d
}

export class WhatsAppBot extends EventEmitter {
  constructor({ authDir, getSettings }) {
    super()
    this.authDir = authDir
    this.getSettings = getSettings
    this.sock = null
    this.state = { durum: 'kapali', qr: null, numara: null, ad: null, hata: null }
    this.sonKarsilama = new Map()
    this.islenenler = new Set()
    this.yenidenTimer = null
    this.deneme = 0
    this.durduruldu = false
    this.nesil = 0
    this.logger = pino({ level: process.env.TAKSI_LOG || 'silent' })
  }

  #setState(patch) {
    this.state = { ...this.state, ...patch }
    this.emit('state', this.state)
  }

  async start() {
    this.durduruldu = false
    clearTimeout(this.yenidenTimer)
    const nesil = ++this.nesil
    this.#setState({ durum: 'baglaniyor', hata: null })

    let auth
    try {
      auth = await useMultiFileAuthState(this.authDir)
    } catch (err) {
      this.#setState({ durum: 'kapali', hata: 'Oturum dosyaları okunamadı: ' + err.message })
      return
    }
    if (nesil !== this.nesil) return

    const sock = makeWASocket({
      auth: {
        creds: auth.state.creds,
        keys: makeCacheableSignalKeyStore(auth.state.keys, this.logger)
      },
      logger: this.logger,
      browser: Browsers.windows('Chrome'),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false
    })
    this.sock = sock

    sock.ev.on('creds.update', auth.saveCreds)

    sock.ev.on('connection.update', update => {
      if (nesil !== this.nesil) return
      const { connection, lastDisconnect, qr } = update

      if (qr) this.#setState({ durum: 'qr', qr })

      if (connection === 'open') {
        this.deneme = 0
        const numara = jidDecode(sock.user?.id)?.user || null
        this.#setState({
          durum: 'bagli',
          qr: null,
          numara,
          ad: sock.user?.name || null,
          hata: null
        })
      }

      if (connection === 'close') {
        const kod = lastDisconnect?.error?.output?.statusCode
        this.sock = null
        if (this.durduruldu) return

        if (kod === DisconnectReason.loggedOut) {
          // Telefondan çıkış yapıldı: oturumu sil, yeni karekod üret
          this.#oturumuSil()
          this.#setState({
            durum: 'baglaniyor',
            qr: null,
            numara: null,
            ad: null,
            hata: 'WhatsApp oturumu kapatıldı. Lütfen yeniden bağlayın.'
          })
          this.#yenidenBaglan(1000)
          return
        }

        if (kod === DisconnectReason.connectionReplaced) {
          this.#setState({
            durum: 'kapali',
            qr: null,
            hata: 'Bu numara başka bir yerde açıldı. Tekrar bağlanmak için "Yeniden bağlan"a basın.'
          })
          return
        }

        if (kod === DisconnectReason.restartRequired) {
          this.#yenidenBaglan(0)
          return
        }

        this.deneme++
        const bekle = Math.min(30000, 1000 * 2 ** Math.min(this.deneme - 1, 5))
        this.#setState({
          durum: 'baglaniyor',
          qr: null,
          hata: this.state.numara ? 'Bağlantı koptu, yeniden bağlanılıyor…' : null
        })
        this.#yenidenBaglan(bekle)
      }
    })

    sock.ev.on('messages.upsert', ({ messages, type }) => {
      if (type !== 'notify') return
      for (const msg of messages) {
        this.#mesajIsle(sock, msg).catch(err => this.emit('log', 'Mesaj işlenemedi: ' + err.message))
      }
    })
  }

  #yenidenBaglan(ms) {
    clearTimeout(this.yenidenTimer)
    this.yenidenTimer = setTimeout(() => {
      if (!this.durduruldu) this.start()
    }, ms)
  }

  #oturumuSil() {
    try {
      fs.rmSync(this.authDir, { recursive: true, force: true })
    } catch {}
  }

  #kapat() {
    clearTimeout(this.yenidenTimer)
    this.nesil++
    const sock = this.sock
    this.sock = null
    if (sock) {
      try {
        sock.ev.removeAllListeners('connection.update')
        sock.ev.removeAllListeners('messages.upsert')
        sock.end(undefined)
      } catch {}
    }
  }

  async stop() {
    this.durduruldu = true
    this.#kapat()
    this.#setState({ durum: 'kapali', qr: null })
  }

  async restart() {
    this.#kapat()
    this.deneme = 0
    await this.start()
  }

  /** Telefondaki bağlı cihazı da kaldırır ve oturumu siler. */
  async logout() {
    const sock = this.sock
    this.durduruldu = true
    if (sock) {
      try {
        await sock.logout()
      } catch {}
    }
    this.#kapat()
    this.#oturumuSil()
    this.#setState({ durum: 'kapali', qr: null, numara: null, ad: null, hata: null })
    await this.start()
  }

  /** Karekod yerine telefon numarasıyla eşleştirme kodu ister. */
  async pairingCode(telefon) {
    const numara = telefonNormalize(telefon)
    if (numara.length < 10 || numara.length > 15) {
      throw new Error('Telefon numarasını ülke koduyla yazın. Örnek: 90 532 123 45 67')
    }
    if (!this.sock || this.state.durum === 'bagli') {
      throw new Error('Şu anda eşleştirme kodu alınamıyor. Birkaç saniye sonra tekrar deneyin.')
    }
    const kod = await this.sock.requestPairingCode(numara)
    return { kod: kod?.match(/.{1,4}/g)?.join('-') || kod, numara }
  }

  async #mesajIsle(sock, msg) {
    const jid = msg.key?.remoteJid
    if (!jid || msg.key.fromMe) return
    if (isJidGroup(jid) || isJidBroadcast(jid) || isJidStatusBroadcast(jid) || isJidNewsletter(jid)) return
    if (!msg.message) return

    const mesajId = msg.key.id
    if (mesajId) {
      if (this.islenenler.has(mesajId)) return
      this.islenenler.add(mesajId)
      if (this.islenenler.size > 2000) {
        this.islenenler = new Set([...this.islenenler].slice(-1000))
      }
    }

    const ayar = this.getSettings()
    if (!ayar.botAktif) return

    const icerik = normalizeMessageContent(msg.message)
    const tur = getContentType(icerik)
    if (!tur) return

    const zaman = Number(msg.messageTimestamp) || Math.floor(Date.now() / 1000)
    const yasSn = Math.floor(Date.now() / 1000) - zaman
    const durak = ayar.durakAdi || 'Taksi Durağı'
    const doldur = metin => String(metin || '').replaceAll('{durak}', durak)

    const konum = icerik.locationMessage || icerik.liveLocationMessage
    if (konum && typeof konum.degreesLatitude === 'number' && typeof konum.degreesLongitude === 'number') {
      if (yasSn > ESKI_KONUM_SN) return
      const pnJid = [msg.key.remoteJidAlt, jid].find(j => j && j.endsWith('@s.whatsapp.net'))
      const cagri = {
        id: mesajId || String(Date.now()),
        jid,
        telefon: pnJid ? jidDecode(pnJid)?.user || null : null,
        ad: msg.pushName || null,
        lat: konum.degreesLatitude,
        lng: konum.degreesLongitude,
        yer: [konum.name, konum.address].filter(Boolean).join(' — ') || null,
        canli: Boolean(icerik.liveLocationMessage),
        zaman: zaman * 1000,
        durum: 'yeni'
      }
      this.emit('call', cagri)
      const cevap = doldur(ayar.konumAlindiMesaji).trim()
      if (cevap) await sock.sendMessage(jid, { text: cevap })
      return
    }

    if (!CEVAPLANACAK_TURLER.has(tur)) return
    if (yasSn > ESKI_MESAJ_SN) return

    const simdi = Date.now()
    const bekleMs = Math.max(0, Number(ayar.karsilamaBeklemeSn) || 0) * 1000
    const son = this.sonKarsilama.get(jid) || 0
    if (simdi - son < bekleMs) return
    this.sonKarsilama.set(jid, simdi)
    if (this.sonKarsilama.size > 5000) this.sonKarsilama.clear()

    const cevap = doldur(ayar.karsilamaMesaji).trim()
    if (cevap) await sock.sendMessage(jid, { text: cevap })
  }
}
