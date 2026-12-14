import { app, BrowserWindow, ipcMain, Notification, Tray, Menu, dialog, shell, nativeImage } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import QRCode from 'qrcode'
import { Store, DEFAULT_SETTINGS } from './store.mjs'
import { WhatsAppBot } from './whatsapp.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ICON = path.join(__dirname, 'assets', 'icon.png')
const APP_ID = 'com.taksikarekod.app'

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

let win = null
let tray = null
let store = null
let bot = null
let cikiliyor = false
let trayUyarisiGosterildi = false

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', pencereyiGoster)
  app.whenReady().then(basla)
}

function gonder(kanal, veri) {
  if (win && !win.isDestroyed()) win.webContents.send(kanal, veri)
}

function pencereyiGoster() {
  if (!win || win.isDestroyed()) return pencereOlustur()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function pencereOlustur() {
  win = new BrowserWindow({
    width: 1060,
    height: 740,
    minWidth: 860,
    minHeight: 600,
    title: 'Taksi Karekod',
    icon: ICON,
    backgroundColor: '#f4f5f7',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  })
  win.setMenuBarVisibility(false)
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'))

  // Pencere kapatılınca bot çalışmaya devam etsin: sistem tepsisine küçült
  win.on('close', e => {
    if (cikiliyor) return
    e.preventDefault()
    win.hide()
    if (!trayUyarisiGosterildi && Notification.isSupported()) {
      trayUyarisiGosterildi = true
      new Notification({
        title: 'Taksi Karekod çalışmaya devam ediyor',
        body: 'Bot arka planda açık. Tamamen kapatmak için saat yanındaki simgeye sağ tıklayıp "Çıkış"ı seçin.',
        icon: ICON
      }).show()
    }
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', e => e.preventDefault())
}

function trayOlustur() {
  const img = nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 })
  tray = new Tray(img)
  tray.setToolTip('Taksi Karekod')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Taksi Karekod\'u aç', click: pencereyiGoster },
      { type: 'separator' },
      {
        label: 'Çıkış',
        click: () => {
          cikiliyor = true
          app.quit()
        }
      }
    ])
  )
  tray.on('click', pencereyiGoster)
  tray.on('double-click', pencereyiGoster)
}

function otomatikBaslatUygula() {
  if (process.platform !== 'win32' || !app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: Boolean(store.settings.windowsIleBaslat) })
}

function cagriBildir(cagri) {
  if (!store.settings.bildirimAktif || !Notification.isSupported()) return
  const kim = [cagri.ad, cagri.telefon ? '+' + cagri.telefon : null].filter(Boolean).join(' · ') || 'Müşteri'
  const n = new Notification({
    title: '🚕 Yeni taksi çağrısı',
    body: `${kim}\n${cagri.yer || 'Konum gönderildi — haritada görmek için tıklayın.'}`,
    icon: ICON,
    silent: Boolean(store.settings.alarmAktif), // alarm sesi uygulamadan çalınır
    timeoutType: 'never'
  })
  n.on('click', () => {
    pencereyiGoster()
    gonder('sekme', 'cagrilar')
  })
  n.show()
  if (win && !win.isDestroyed() && !win.isFocused()) win.flashFrame(true)
}

// Arayüze giden durum: WhatsApp bağlama karekodu resme çevrilir
async function durumPaketi() {
  const durum = { ...bot.state }
  if (durum.qr) {
    try {
      durum.qrPng = await QRCode.toDataURL(durum.qr, { errorCorrectionLevel: 'L', margin: 2, width: 560 })
    } catch {}
  }
  delete durum.qr
  return durum
}

function musteriLinki() {
  const numara = bot.state.numara
  if (!numara) return null
  const metin = (store.settings.hazirMesaj || '').trim()
  return `https://wa.me/${numara}` + (metin ? `?text=${encodeURIComponent(metin)}` : '')
}

function ipcKur() {
  ipcMain.handle('baslangic', async () => ({
    ayarlar: store.settings,
    varsayilan: DEFAULT_SETTINGS,
    cagrilar: store.calls,
    durum: await durumPaketi(),
    surum: app.getVersion(),
    paketli: app.isPackaged
  }))

  ipcMain.handle('ayar:kaydet', (_e, patch) => {
    const ayarlar = store.saveSettings(patch || {})
    otomatikBaslatUygula()
    return ayarlar
  })

  ipcMain.handle('ayar:sifirla', () => {
    const { karsilamaMesaji, konumAlindiMesaji, hazirMesaj } = DEFAULT_SETTINGS
    return store.saveSettings({ karsilamaMesaji, konumAlindiMesaji, hazirMesaj })
  })

  ipcMain.handle('wa:kod', async (_e, telefon) => {
    try {
      return { ok: true, ...(await bot.pairingCode(telefon)) }
    } catch (err) {
      return { ok: false, hata: err.message || 'Kod alınamadı.' }
    }
  })

  ipcMain.handle('wa:cikis', async () => {
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['Vazgeç', 'Bağlantıyı kes'],
      defaultId: 0,
      cancelId: 0,
      title: 'Bağlantıyı kes',
      message: 'WhatsApp bağlantısı kesilsin mi?',
      detail: 'Bot duracak ve bu bilgisayar telefondaki "Bağlı cihazlar" listesinden kaldırılacak. Yeniden bağlamak için karekodu tekrar okutmanız gerekir.'
    })
    if (response !== 1) return false
    await bot.logout()
    return true
  })

  ipcMain.handle('wa:yeniden', () => bot.restart())

  ipcMain.handle('karekod:uret', async () => {
    const link = musteriLinki()
    if (!link) return null
    const png = await QRCode.toDataURL(link, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 1024,
      color: { dark: '#000000', light: '#ffffff' }
    })
    return { link, png, numara: bot.state.numara }
  })

  ipcMain.handle('karekod:kaydet', async (_e, { dataUrl, dosyaAdi }) => {
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''))
    if (!m) return { ok: false, hata: 'Geçersiz resim.' }
    const ad = String(dosyaAdi || 'taksi-karekod').replace(/[^\w\-]+/g, '-')
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: 'Karekodu kaydet',
      defaultPath: path.join(app.getPath('desktop'), ad + '.png'),
      filters: [{ name: 'PNG resmi', extensions: ['png'] }]
    })
    if (canceled || !filePath) return { ok: false, iptal: true }
    try {
      fs.writeFileSync(filePath, Buffer.from(m[1], 'base64'))
      shell.showItemInFolder(filePath)
      return { ok: true, yol: filePath }
    } catch (err) {
      return { ok: false, hata: 'Dosya kaydedilemedi: ' + err.message }
    }
  })

  ipcMain.handle('cagri:guncelle', (_e, { id, durum }) => {
    if (!['yeni', 'tamam'].includes(durum)) return store.calls
    store.updateCall(id, { durum })
    return store.calls
  })

  ipcMain.handle('cagri:temizle', async () => {
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      buttons: ['Vazgeç', 'Listeyi temizle'],
      defaultId: 0,
      cancelId: 0,
      message: 'Tüm çağrı geçmişi silinsin mi?',
      detail: 'Bu işlem geri alınamaz.'
    })
    if (response === 1) store.clearCalls()
    return store.calls
  })

  ipcMain.handle('link:ac', (_e, url) => {
    if (typeof url === 'string' && /^https:\/\/(www\.google\.com\/maps|wa\.me)\//.test(url)) {
      shell.openExternal(url)
    }
  })

  ipcMain.handle('bildirim:test', () => {
    const ornek = {
      id: 'test-' + Date.now(),
      ad: 'Deneme Müşteri',
      telefon: '905000000000',
      lat: 41.0082,
      lng: 28.9784,
      yer: 'Deneme çağrısı — Sultanahmet Meydanı',
      zaman: Date.now(),
      durum: 'yeni',
      test: true
    }
    cagriBildir(ornek)
    gonder('cagri:yeni', ornek)
  })
}

function basla() {
  app.setAppUserModelId(APP_ID)
  const veriDir = app.getPath('userData')
  store = new Store(path.join(veriDir, 'veri'))
  bot = new WhatsAppBot({
    authDir: path.join(veriDir, 'whatsapp-oturum'),
    getSettings: () => store.settings
  })

  bot.on('state', async durum => {
    gonder('wa:durum', await durumPaketi())
    if (tray) {
      const etiket = { bagli: 'bağlı', qr: 'karekod bekleniyor', baglaniyor: 'bağlanıyor', kapali: 'kapalı' }
      tray.setToolTip(`Taksi Karekod — ${etiket[durum.durum] || durum.durum}`)
    }
  })
  bot.on('call', cagri => {
    store.addCall(cagri)
    cagriBildir(cagri)
    gonder('cagri:yeni', cagri)
    gonder('cagri:liste', store.calls)
  })

  ipcKur()
  pencereOlustur()
  trayOlustur()
  otomatikBaslatUygula()
  bot.start()

  win.on('focus', () => win.flashFrame(false))
  app.on('activate', pencereyiGoster)
  app.on('before-quit', () => {
    cikiliyor = true
  })
  app.on('window-all-closed', () => {})
}
