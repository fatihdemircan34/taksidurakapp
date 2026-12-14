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

## Geliştirme

```bash
npm install
npm start          # uygulamayı geliştirme modunda açar
npm run dist       # Windows'ta: dist/ altına kurulum dosyası üretir
npm run dist:wsl   # Linux/WSL'de wine olmadan kurulum dosyası üretir
```

Veriler (ayarlar, çağrılar, WhatsApp oturumu) `%APPDATA%\Taksi Karekod` klasöründe tutulur.

## Not

Baileys resmi olmayan bir WhatsApp Web kütüphanesidir. Yalnızca size yazan müşterilere cevap vermek
için kullanın; toplu/istenmeyen mesaj göndermek numaranın WhatsApp tarafından kapatılmasına yol açabilir.
