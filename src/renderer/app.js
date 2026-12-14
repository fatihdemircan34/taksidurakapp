'use strict'

const $ = id => document.getElementById(id)

let ayarlar = {}
let cagrilar = []
let durum = { durum: 'kapali' }
let karekod = null
let sonKarekodAnahtar = ''

/* ---------- yardımcılar ---------- */

function el(etiket, ozellik = {}, ...cocuklar) {
  const e = document.createElement(etiket)
  for (const [k, v] of Object.entries(ozellik)) {
    if (k === 'class') e.className = v
    else if (k === 'onclick') e.addEventListener('click', v)
    else e.setAttribute(k, v)
  }
  for (const c of cocuklar) {
    if (c == null) continue
    e.append(c)
  }
  return e
}

function telefonGoster(n) {
  if (!n) return ''
  const m = /^90(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(n)
  return m ? `+90 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : '+' + n
}

function zamanGoster(ms) {
  const t = new Date(ms)
  const saat = t.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
  const bugun = new Date().toDateString() === t.toDateString()
  return bugun ? `Bugün ${saat}` : `${t.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} ${saat}`
}

function haritaLinki(c) {
  return `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`
}

/* ---------- sekmeler ---------- */

function sekmeAc(ad) {
  document.querySelectorAll('.sekme').forEach(s => s.classList.toggle('aktif', s.id === 'sekme-' + ad))
  document.querySelectorAll('#menu button').forEach(b => b.classList.toggle('aktif', b.dataset.sekme === ad))
  if (ad === 'karekod') karekodYenile()
}

$('menu').addEventListener('click', e => {
  const b = e.target.closest('button[data-sekme]')
  if (b) sekmeAc(b.dataset.sekme)
})
document.addEventListener('click', e => {
  const b = e.target.closest('[data-git]')
  if (b) sekmeAc(b.dataset.git)
})

/* ---------- alarm ---------- */

const alarm = {
  ctx: null,
  zamanlayici: null,
  bitis: 0,

  bip() {
    if (!this.ctx) this.ctx = new AudioContext()
    const ctx = this.ctx
    if (ctx.state === 'suspended') ctx.resume()
    const ses = Math.max(0.05, Math.min(1, (ayarlar.alarmSes || 80) / 100))
    const t0 = ctx.currentTime + 0.02
    // İki tonlu, dört vuruşluk çağrı zili
    const notalar = [880, 1175, 880, 1175]
    notalar.forEach((frekans, i) => {
      const bas = t0 + i * 0.22
      const osc = ctx.createOscillator()
      const kazanc = ctx.createGain()
      osc.type = 'square'
      osc.frequency.value = frekans
      kazanc.gain.setValueAtTime(0, bas)
      kazanc.gain.linearRampToValueAtTime(ses * 0.35, bas + 0.02)
      kazanc.gain.setValueAtTime(ses * 0.35, bas + 0.15)
      kazanc.gain.linearRampToValueAtTime(0, bas + 0.19)
      osc.connect(kazanc).connect(ctx.destination)
      osc.start(bas)
      osc.stop(bas + 0.2)
    })
  },

  cal(metin) {
    $('alarmMetin').textContent = metin || ''
    $('alarmBant').hidden = false
    if (!ayarlar.alarmAktif) return
    clearInterval(this.zamanlayici)
    this.bip()
    if (ayarlar.alarmSurekli) {
      this.bitis = Date.now() + 3 * 60 * 1000
      this.zamanlayici = setInterval(() => {
        if (Date.now() > this.bitis) return this.sesiKes()
        this.bip()
      }, 1600)
    } else {
      let kalan = 2
      this.zamanlayici = setInterval(() => {
        this.bip()
        if (--kalan <= 0) this.sesiKes()
      }, 1600)
    }
  },

  sesiKes() {
    clearInterval(this.zamanlayici)
    this.zamanlayici = null
  },

  sustur() {
    this.sesiKes()
    $('alarmBant').hidden = true
  }
}

$('alarmSustur').addEventListener('click', () => {
  alarm.sustur()
  sekmeAc('cagrilar')
})

/* ---------- çağrılar ---------- */

function cagrilariCiz() {
  const liste = $('cagriListe')
  liste.replaceChildren()
  $('cagriBos').hidden = cagrilar.length > 0
  $('cagriTemizle').hidden = cagrilar.length === 0

  const yeniSayisi = cagrilar.filter(c => c.durum === 'yeni').length
  $('rozet').hidden = yeniSayisi === 0
  $('rozet').textContent = String(yeniSayisi)

  for (const c of cagrilar) {
    const kim = [c.ad, telefonGoster(c.telefon)].filter(Boolean).join(' · ') || 'Müşteri'
    const tamam = c.durum === 'tamam'
    const kart = el(
      'div',
      { class: 'cagri' + (tamam ? ' tamam' : '') },
      el(
        'div',
        {},
        el(
          'div',
          { class: 'cagri-kim' },
          kim,
          el('span', { class: 'etiket ' + (tamam ? 'tamam' : 'yeni') }, tamam ? 'Tamamlandı' : 'Yeni'),
          c.canli ? el('span', { class: 'etiket canli' }, 'Canlı konum') : null
        ),
        el('div', { class: 'cagri-yer' }, c.yer || `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`),
        el('div', { class: 'cagri-zaman' }, zamanGoster(c.zaman))
      ),
      el(
        'div',
        { class: 'cagri-dugme' },
        el('button', { class: 'btn birincil kucuk-btn', onclick: () => window.api.disLink(haritaLinki(c)) }, 'Haritada aç'),
        c.telefon
          ? el('button', { class: 'btn kucuk-btn', onclick: () => window.api.disLink('https://wa.me/' + c.telefon) }, 'WhatsApp')
          : null,
        el(
          'button',
          {
            class: 'btn kucuk-btn',
            onclick: async () => {
              cagrilar = await window.api.cagriGuncelle({ id: c.id, durum: tamam ? 'yeni' : 'tamam' })
              cagrilariCiz()
              if (!cagrilar.some(x => x.durum === 'yeni')) alarm.sustur()
            }
          },
          tamam ? 'Geri al' : 'Tamamlandı'
        )
      )
    )
    liste.append(kart)
  }
}

$('cagriTemizle').addEventListener('click', async () => {
  cagrilar = await window.api.cagrilariTemizle()
  cagrilariCiz()
})

/* ---------- bağlantı durumu ---------- */

function durumuCiz() {
  const bagli = durum.durum === 'bagli'
  const nokta = $('durumNokta')
  nokta.className = 'nokta ' + (bagli ? 'bagli' : durum.durum === 'kapali' ? 'kapali' : 'bekliyor')

  const basliklar = {
    bagli: 'Bot çalışıyor',
    qr: 'Bağlantı bekleniyor',
    baglaniyor: 'Bağlanıyor…',
    kapali: 'Bağlı değil'
  }
  $('durumBaslik').textContent =
    bagli && !ayarlar.botAktif ? 'Bağlı — bot kapalı' : basliklar[durum.durum] || durum.durum
  $('durumAlt').textContent = bagli ? telefonGoster(durum.numara) : durum.durum === 'qr' ? 'Karekodu okutun' : ''

  $('bagliPanel').hidden = !bagli
  $('bagliDegilPanel').hidden = bagli
  $('baglantiUyari').hidden = bagli
  $('bagliNumara').textContent = telefonGoster(durum.numara)
  $('bagliAd').textContent = durum.ad || ''

  $('baglantiHata').hidden = !durum.hata || bagli
  $('baglantiHata').textContent = durum.hata || ''

  const qr = $('girisQr')
  if (durum.qrPng) {
    qr.src = durum.qrPng
    qr.hidden = false
    $('girisQrBekle').hidden = true
  } else {
    qr.hidden = true
    $('girisQrBekle').hidden = false
    $('girisQrBekle').textContent =
      durum.durum === 'kapali' ? 'Bağlantı kapalı. "Yeniden bağlan"a basın.' : 'Karekod hazırlanıyor…'
  }

  if (bagli) {
    $('kodKutu').hidden = true
    $('kodHata').hidden = true
  }
  karekodYenile()
}

$('yenidenBtn').addEventListener('click', () => window.api.yenidenBaglan())
$('cikisBtn').addEventListener('click', () => window.api.cikis())

$('kodAl').addEventListener('click', async () => {
  const dugme = $('kodAl')
  dugme.disabled = true
  $('kodHata').hidden = true
  $('kodKutu').hidden = true
  try {
    const sonuc = await window.api.eslestirmeKodu($('telefon').value)
    if (sonuc.ok) {
      $('kodKutu').textContent = sonuc.kod
      $('kodKutu').hidden = false
    } else {
      $('kodHata').textContent = sonuc.hata
      $('kodHata').hidden = false
    }
  } finally {
    dugme.disabled = false
  }
})
$('telefon').addEventListener('keydown', e => {
  if (e.key === 'Enter') $('kodAl').click()
})

/* ---------- müşteri karekodu ---------- */

async function karekodYenile() {
  const bagli = durum.durum === 'bagli' && durum.numara
  $('karekodYok').hidden = Boolean(bagli)
  $('karekodPanel').hidden = !bagli
  if (!bagli) {
    karekod = null
    sonKarekodAnahtar = ''
    return
  }
  const anahtar = [durum.numara, ayarlar.hazirMesaj, ayarlar.durakAdi].join('|')
  if (anahtar === sonKarekodAnahtar) return
  sonKarekodAnahtar = anahtar
  karekod = await window.api.karekod()
  if (!karekod) return
  $('musteriQr').src = karekod.png
  $('musteriLink').textContent = karekod.link
  await afisCiz()
}

function resimYukle(src) {
  return new Promise((coz, red) => {
    const img = new Image()
    img.onload = () => coz(img)
    img.onerror = red
    img.src = src
  })
}

function sigdir(ctx, metin, enFazla, boyut, agirlik = 800) {
  let b = boyut
  do {
    ctx.font = `${agirlik} ${b}px "Segoe UI", Arial, sans-serif`
    if (ctx.measureText(metin).width <= enFazla) break
    b -= 4
  } while (b > 28)
}

async function afisCiz() {
  const tuval = $('afis')
  const ctx = tuval.getContext('2d')
  const W = tuval.width
  const H = tuval.height
  const SARI = '#f7c600'
  const SIYAH = '#16181d'

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)

  // Üst sarı bant + dama şeridi
  ctx.fillStyle = SARI
  ctx.fillRect(0, 0, W, 430)
  const kare = W / 20
  for (let satir = 0; satir < 2; satir++) {
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = (i + satir) % 2 === 0 ? SIYAH : SARI
      ctx.fillRect(i * kare, 430 + satir * kare, kare, kare)
    }
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = SIYAH
  sigdir(ctx, 'TAKSİ ÇAĞIR', W - 160, 170, 900)
  ctx.fillText('TAKSİ ÇAĞIR', W / 2, 170)
  const durak = (ayarlar.durakAdi || '').trim()
  if (durak) {
    sigdir(ctx, durak, W - 160, 76, 700)
    ctx.fillText(durak, W / 2, 330)
  }

  // Karekod
  const qrBoyut = 760
  const qrX = (W - qrBoyut) / 2
  const qrY = 620
  ctx.fillStyle = SIYAH
  ctx.fillRect(qrX - 22, qrY - 22, qrBoyut + 44, qrBoyut + 44)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(qrX - 10, qrY - 10, qrBoyut + 20, qrBoyut + 20)
  if (karekod) {
    const img = await resimYukle(karekod.png)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(img, qrX, qrY, qrBoyut, qrBoyut)
  }

  ctx.fillStyle = SIYAH
  ctx.font = '700 58px "Segoe UI", Arial, sans-serif'
  ctx.fillText('Karekodu telefonunuzla okutun', W / 2, 1500)
  ctx.fillStyle = '#444a55'
  ctx.font = '500 44px "Segoe UI", Arial, sans-serif'
  ctx.fillText('WhatsApp açılır • Konumunuzu gönderin • Taksiniz gelsin', W / 2, 1580)

  // Alt bant
  ctx.fillStyle = SIYAH
  ctx.fillRect(0, H - 100, W, 100)
  ctx.fillStyle = SARI
  ctx.font = '700 46px "Segoe UI", Arial, sans-serif'
  ctx.fillText('WhatsApp  ' + telefonGoster(karekod?.numara || durum.numara), W / 2, H - 50)
}

function dosyaAdi(on) {
  const durak = (ayarlar.durakAdi || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return durak ? `${on}-${durak}` : on
}

$('qrIndir').addEventListener('click', () => {
  if (karekod) window.api.pngKaydet({ dataUrl: karekod.png, dosyaAdi: dosyaAdi('taksi-karekod') })
})
$('afisIndir').addEventListener('click', () => {
  if (karekod) window.api.pngKaydet({ dataUrl: $('afis').toDataURL('image/png'), dosyaAdi: dosyaAdi('taksi-afis') })
})
$('linkAc').addEventListener('click', () => {
  if (karekod) window.api.disLink(karekod.link)
})

/* ---------- mesajlar ve ayarlar ---------- */

const METIN_ALANLARI = ['durakAdi', 'hazirMesaj', 'karsilamaMesaji', 'konumAlindiMesaji']
const ANAHTARLAR = ['botAktif', 'bildirimAktif', 'alarmAktif', 'alarmSurekli', 'windowsIleBaslat']

function formuDoldur() {
  for (const id of METIN_ALANLARI) $(id).value = ayarlar[id] ?? ''
  $('karsilamaBeklemeSn').value = ayarlar.karsilamaBeklemeSn
  for (const id of ANAHTARLAR) $(id).checked = Boolean(ayarlar[id])
  $('alarmSes').value = ayarlar.alarmSes
  $('alarmSesDeger').textContent = '%' + ayarlar.alarmSes
  $('alarmSurekli').disabled = !ayarlar.alarmAktif
  $('markaDurak').textContent = ayarlar.durakAdi || ''
}

async function kaydet(patch) {
  ayarlar = await window.api.ayarKaydet(patch)
  formuDoldur()
  durumuCiz()
}

$('mesajKaydet').addEventListener('click', async () => {
  const patch = {}
  for (const id of METIN_ALANLARI) patch[id] = $(id).value
  patch.durakAdi = patch.durakAdi.trim() || 'Taksi Durağı'
  const sn = Math.round(Number($('karsilamaBeklemeSn').value))
  patch.karsilamaBeklemeSn = Number.isFinite(sn) ? Math.min(3600, Math.max(0, sn)) : 30
  await kaydet(patch)
  const isaret = $('mesajKaydedildi')
  isaret.hidden = false
  setTimeout(() => (isaret.hidden = true), 2500)
})

$('mesajSifirla').addEventListener('click', async () => {
  ayarlar = await window.api.ayarSifirla()
  formuDoldur()
  durumuCiz()
})

for (const id of ANAHTARLAR) {
  $(id).addEventListener('change', e => kaydet({ [id]: e.target.checked }))
}
$('alarmSes').addEventListener('input', e => {
  $('alarmSesDeger').textContent = '%' + e.target.value
})
$('alarmSes').addEventListener('change', async e => {
  await kaydet({ alarmSes: Number(e.target.value) })
  if (ayarlar.alarmAktif) alarm.bip()
})
$('testBtn').addEventListener('click', () => window.api.testBildirimi())

/* ---------- başlangıç ---------- */

window.api.onDurum(d => {
  durum = d
  durumuCiz()
})
window.api.onCagrilar(liste => {
  cagrilar = liste
  cagrilariCiz()
})
window.api.onCagri(c => {
  const kim = [c.ad, telefonGoster(c.telefon)].filter(Boolean).join(' · ')
  alarm.cal(kim)
})
window.api.onSekme(sekmeAc)

;(async () => {
  const b = await window.api.baslangic()
  ayarlar = b.ayarlar
  cagrilar = b.cagrilar
  durum = b.durum
  $('surum').textContent = 'Sürüm ' + b.surum
  $('windowsIleBaslat').closest('label').hidden = !b.paketli
  formuDoldur()
  cagrilariCiz()
  durumuCiz()
  if (durum.durum !== 'bagli') sekmeAc('baglanti')
})()
