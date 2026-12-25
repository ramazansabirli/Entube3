# Entuube 4

Acil serviste **entübasyon mu, NIMV mi, ventilatör ayarı ne** sorusuna yanıt arayan karar destek sayfası. Yalnız erişkin (18 yaş ve üstü) içindir.

1. **Fotoğraf ekle:** anamnez, kan gazı, laboratuvar ya da monitör fotoğrafı. Metin yapıştırılabilir, değerler elle de girilebilir.
2. **Kontrol et:** okunan alanlar mavi gelir. Hekim onaylamadan karar görünmez.
3. **Karar:** entübasyon, NIMV, yüksek akımlı O₂, yakın izlem ya da “veri eksik”; gerekçesi, kaynağı ve başlangıç ventilatör ayarlarıyla.

> Karar hekimindir. Klinik doğrulaması yapılmadı, tıbbi cihaz onayı yoktur. Kurallar yayımlanmış kılavuzlardan derlendi ve yalnız kurgusal olgularla sınandı.

## Çalıştırma

Açılır sayfa: **https://ramazansabirli.github.io/Entube3/**

Kurulum ve derleme yoktur; dosyalar statiktir. Bilgisayarda denemek için:

```bash
python3 -m http.server 8000   # sonra http://localhost:8000
```

GitHub Pages bu dalın (`entuube-4`) kök klasörünü yayımlar.

## Fotoğrafı kim okur?

| Açıldığı yer | Okuyan | Fotoğraf nereye gider |
|---|---|---|
| claude.ai bağlantısı | Claude | Kullanan kişinin Claude hesabına |
| GitHub Pages / yerel | Tarayıcıdaki Tesseract | Hiçbir yere; yalnız okuma dosyaları jsDelivr’den iner |

Tesseract basılı metni okur, el yazısını okuyamaz. Her iki yolda da çıkan metin aynı kurallarla ikinci kez taranır; iki okuma uyuşmazsa alan kırmızı gösterilir. Yapay zekâ karar vermez: kararı `engine.js` içindeki sabit kurallar verir ve aynı veri her zaman aynı sonucu üretir.

Sayfa veri saklamaz. Yine de fotoğrafı göndermeden önce ad, TC ve protokol numarasını **Karart** ile kapatın.

## Karar kuralları (özet)

| Durum | Öneri | Dayanak |
|---|---|---|
| Arrest/apne, hava yolu tıkanma tehdidi, koruyucu refleks yok, solunum durmak üzere, herniasyon | Hemen entübasyon | BTS/ICS 2016, EAST 2012, ESICM 2020 |
| GKS ≤8: beyin hasarı, travma, arrest sonrası | Hemen entübasyon | ESICM 2020, EAST 2012, ERC/ESICM 2025 |
| GKS ≤8 ama hipoglisemi, opioid, postiktal dönem | Entübasyonu ertele, önce nedeni düzelt | uygulama kuralı |
| Zehirlenmede GKS ≤8; kusma, nöbet, şok, solunum sıkıntısı, SpO₂ <%90, kardiyotrop ilaç/geniş QRS, asidoz ve gebelik **yok** | Entübasyonu ertele | NICO 2023 |
| GKS 9–12 ve aktif kusma/kanama | Entübasyon | uygulama kuralı |
| Pnömotoraks (hava yolu acil değilse) | Önce göğsü boşalt, sonra aynı değerlendirme | BTS/ICS 2016 |
| pH ≤7,35 ve PaCO₂ >45 | NIMV | ATS 2026, ERS/ATS 2017, BTS/ICS 2016 |
| Aynısı + pH <7,25, GKS 9–12, hipotansiyon, P/F <150 | Yoğun bakım koşulunda NIMV denemesi | BTS/ICS 2016, uygulama kuralı |
| Hiperkapnik asidoz + NIMV’ye kesin engel | pH <7,25, ağır hipoksemi, şok veya bilinç bozukluğunda entübasyon; değilse HFNO ile çok yakın izlem | BTS/ICS 2016, ATS 2026 |
| Astımda hiperkapni | En çok 30 dakikalık NIMV denemesi; bilinç bozuk, pH <7,20 veya düzelme yoksa entübasyon | SFMU/SRLF 2019, ATS 2026 |
| Kardiyojenik ödem: solunum >25/dk, SpO₂ <%90 veya belirgin solunum işi | NIMV / CPAP; SKB <80 veya yanıtsız şokta entübasyon | ESC 2026, ERS/ATS 2017 |
| Hipoksemik yetmezlik (P/F ≤200, ya da ≤300 + solunum ≥30/dk veya solunum işi) | HFNO, yoksa NIMV/CPAP | ATS 2026, ESICM 2023 |
| Hipoksemi + şok (P/F <150), bilinç bozukluğu veya yüksek O₂ ile SpO₂ <%80 | Entübasyon (embolide önce HFNO ve reperfüzyon) | HACOR 2022, Mosier 2015/2024 |
| GBS / miyastenik kriz: PaCO₂ ≥48, FVC <15 mL/kg ya da FVC <20 + yutma bozukluğu | Planlı entübasyon | Lawn 2001, uygulama kuralı |
| Kronik nöromüsküler / göğüs duvarı: hiperkapni ya da düşük FVC + takipne | Asidozu beklemeden NIMV | BTS/ICS 2016 |
| NIMV 1. saat: pH <7,25 ve düzelmiyor, pH <7,15, HACOR >5, P/F <100, bilinç bozuluyor | Entübasyon; IPAP <20 ise ve zaman varsa önce basıncı artır | BTS/ICS 2016, HACOR 2017/2019/2022 |
| HFNO: ROX 2., 6., 12. saatte <2,85 / <3,47 / <3,85; şok, bilinç bozukluğu, FiO₂ ≥0,6 ile SpO₂ <%90 | Entübasyon (KOAH ve akciğer ödeminde önce NIMV) | ROX 2019, Mosier 2024 |
| Kompanse metabolik asidozda takipne | Tek başına entübasyon nedeni değil; ventilatörde yüksek dakika ventilasyonu | Mosier 2015 |
| Venöz gazda sınırda PCO₂ | Hiperkapni sayılmaz, arter gazı istenir | Bloom 2014, uygulama kuralı |
| Temel veri eksik | “Gerek yok” veya “henüz değil” denmez | uygulama kuralı |

“Uygulama kuralı” yazan maddeler tek bir kılavuz eşiğine değil, yerleşik uygulamaya dayanır; kendi kliniğinize göre gözden geçirin. Eşikler `engine.js`, ayarlar `vent.js` içindedir. Kaynakların tamamı bağlantılarıyla `kaynaklar.js` içinde ve sayfanın altındadır.

## Dosyalar

| Dosya | Görevi |
|---|---|
| `engine.js` | Hesaplar (HACOR, ROX, P/F, SOFA…) ve karar kuralları |
| `vent.js` | NIMV, HFNO ve invaziv başlangıç ayarları, entübasyon öncesi liste |
| `parse.js` | Metin ve Claude çıktısını alanlara çevirme, birim çevirme, Türkçe olumsuzluk kuralları |
| `istem.js` | Claude’a verilen okuma talimatı |
| `ocr.js` | Tarayıcıda okuma (GitHub sürümü) |
| `app.js`, `index.html` | Sayfa |
| `ornek/`, `ornekler.js` | Kurgusal hasta fotoğrafları ve olguları |

## Test

```bash
node tests/olgular.mjs   # klinik olgular, hesaplar ve 40.000 rastgele olgu
node tests/okuma.mjs     # metin ve Claude çıktısı okuma
```

Kurallar ayrıca, kodu yazmayan ikinci bir yapay zekâ denetçisinin hazırladığı 201 kurgusal olguyla sınandı; bulduğu hatalar teste çevrildi. Bunların hiçbiri gerçek hastada klinik doğrulama yerine geçmez.

Yazı tipi: Barlow, SIL Open Font License 1.1 (`yazi/OFL.txt`).
