const { contextBridge, ipcRenderer } = require('electron')

const invoke = kanal => (...args) => ipcRenderer.invoke(kanal, ...args)
const dinle = kanal => fn => {
  ipcRenderer.on(kanal, (_e, veri) => fn(veri))
}

contextBridge.exposeInMainWorld('api', {
  baslangic: invoke('baslangic'),
  ayarKaydet: invoke('ayar:kaydet'),
  ayarSifirla: invoke('ayar:sifirla'),
  eslestirmeKodu: invoke('wa:kod'),
  cikis: invoke('wa:cikis'),
  yenidenBaglan: invoke('wa:yeniden'),
  karekod: invoke('karekod:uret'),
  pngKaydet: invoke('karekod:kaydet'),
  cagriGuncelle: invoke('cagri:guncelle'),
  cagrilariTemizle: invoke('cagri:temizle'),
  disLink: invoke('link:ac'),
  testBildirimi: invoke('bildirim:test'),
  onDurum: dinle('wa:durum'),
  onCagri: dinle('cagri:yeni'),
  onCagrilar: dinle('cagri:liste'),
  onSekme: dinle('sekme')
})
