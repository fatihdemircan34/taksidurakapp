# Taksi Karekod

Taksi durağı için WhatsApp karekod ve karşılama botu (Windows masaüstü uygulaması).

Müşteri durağın karekodunu okutur ➜ WhatsApp sohbeti açılır ➜ "Merhaba" yazar ➜ bot karşılar ve
konum ister ➜ müşteri konum gönderir ➜ bilgisayarda **Windows bildirimi + sesli alarm** çalar ve
çağrı listeye düşer.

## Özellikler

- **Tek numara, tek karekod:** Durağın WhatsApp numarası karekod okutarak ya da telefon numarasıyla
  (8 haneli eşleştirme kodu) bir kez bağlanır.
- **Müşteri karekodu:** `wa.me` bağlantılı karekod PNG olarak ve baskıya hazır A4 afiş olarak indirilir.
- **Karşılama mesajları:** Karşılama ve "konum alındı" mesajları uygulama içinden düzenlenir
  (`{durak}` yazılan yere durak adı gelir).
- **Alarm:** Konum gelince Windows bildirimi, susturulana kadar çalan sesli alarm, görev çubuğunda yanıp sönme.
- **Çağrı listesi:** Müşteri adı, numarası, konumu; "Haritada aç", "WhatsApp" ve "Tamamlandı" düğmeleri.
- Pencere kapatılınca saat yanındaki simgede çalışmaya devam eder; istenirse Windows ile birlikte açılır.

WhatsApp bağlantısı için [Baileys](https://github.com/WhiskeySockets/Baileys) kullanılır.

## Kurulum (durak bilgisayarı)

`Taksi Karekod Setup 1.0.0.exe` dosyasına çift tıklayın. Tek tıkla kurulur, masaüstüne kısayol koyar
ve açılır. Ardından:

1. **WhatsApp bağlantısı** sekmesinde karekodu telefondan okutun (Ayarlar ➜ Bağlı cihazlar ➜ Cihaz bağla).
2. **Karşılama mesajları** sekmesinde durak adını ve mesajları yazın.
3. **Karekod** sekmesinden karekodu veya afişi indirip bastırın.

> Kurulum dosyası dijital olarak imzalı değildir. Windows SmartScreen uyarı gösterebilir;
> "Akıllı Uygulama Denetimi" (Smart App Control) açık olan bilgisayarlarda imzasız uygulama engellenir.

## Windows 7 sürümü

Windows 7 / 8 / 8.1 için ayrı kurulum dosyası vardır: `Taksi-Karekod-Setup-<sürüm>-Windows7.exe`.
Tek dosya hem 32 bit hem 64 bit bilgisayarda çalışır. Bu sürüm, Windows 7'yi destekleyen son
Electron (22) ile paketlenir; Windows 7'nin Service Pack 1 ve güncellemeleri kurulu olmalıdır.
Windows 10 ve 11'de normal kurulum dosyasını kullanın.

## Geliştirme

```bash
npm install
npm start          # uygulamayı geliştirme modunda açar
npm run dist       # Windows'ta: dist/ altına kurulum dosyası üretir
npm run dist:wsl   # Linux/WSL'de wine olmadan kurulum dosyası üretir
npm run dist:win7  # Windows 7 sürümü (32 + 64 bit), dist-win7/ altına
```

Veriler (ayarlar, çağrılar, WhatsApp oturumu) `%APPDATA%\Taksi Karekod` klasöründe tutulur.

## Not

Baileys resmi olmayan bir WhatsApp Web kütüphanesidir. Yalnızca size yazan müşterilere cevap vermek
için kullanın; toplu/istenmeyen mesaj göndermek numaranın WhatsApp tarafından kapatılmasına yol açabilir.
