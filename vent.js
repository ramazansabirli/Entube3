// Entuube 4 — başlangıç ayarları (NIMV, HFNO, invaziv) ve entübasyon öncesi hazırlık.
// Girdi: engine.evaluate() sonucu (temizlenmiş veri c, türetilmiş veri d).
import { fmt } from './engine.js';

const has = (v) => typeof v === 'number' && Number.isFinite(v);
const r10 = (x) => Math.round(x / 10) * 10;
const ie = (rate, ti) => {
  const te = 60 / rate - ti;
  return '1:' + fmt(te / ti, te / ti < 3 ? 1 : 0).replace(',0', '');
};

// ---------------- hedef SpO2 ----------------
export function spo2Target(c, d, tube = false) {
  const X = (k) => !!c.dx?.[k];
  if (d.spo2Bad) return { t: 'FiO₂ 1,0 sabit', src: ['KURAL'], fixed: true };
  if (X('brain') || X('rosc')) return { t: '%94–98', src: ['ERC25', 'ABI20'] };
  if (X('asthma') && !X('copd')) return { t: '%94–98', src: ['SFMU19'] };
  if (X('preg')) return { t: '≥%95', src: ['KURAL'] };
  if (tube ? d.chron : d.co2risk) return { t: '%88–92', src: ['BTS16'] }; // entübe hastada yalnız kronik CO₂ riskinde
  return { t: '%92–96', src: ['KURAL'] };
}

// ---------------- NIMV ----------------
export function nivSettings(res) {
  const { c, d } = res;
  const X = (k) => !!c.dx?.[k];
  const o2 = spo2Target(c, d);
  const obese = d.bmi >= 35 || X('ohs');
  const low = d.shock;
  let p;
  if (X('asthma') && !X('copd'))
    p = { n: 'Astım (kısa deneme)', i: 10, e: 4, to: '12–15', eto: '≤5', f: 12, ti: '0,8–1,0 sn', x: 'uzun ekspiryum', src: ['ATS26', 'SFMU19'], st: ['Nebül bronkodilatörü devrede sürdür', 'En çok 30 dakika: yorgunluk, uyku hali veya artan PaCO₂ varsa entübe et'] };
  else if (X('acpe') && !d.respAcid)
    p = { n: 'Kardiyojenik ödem', cpap: low ? 5 : 8, i: low ? 10 : 13, e: low ? 5 : 8, to: 'rahatlayana kadar artır', eto: low ? '5–8' : '8–10', f: 14, ti: '1,0 sn', x: 'CPAP tek başına yeterli olabilir', src: ['ESC26', 'MOS24'], st: ['Basıncı TA’ya bakarak artır: pozitif basınç ön yükü düşürür', 'Eş zamanlı nitrat/diüretik tedaviyi geciktirme'] };
  else if (X('copd') || (d.respAcid && !X('ohs') && !X('nmd') && !X('cwd') && !X('acpe')))
    p = { n: X('copd') ? 'KOAH' : 'Hiperkapnik yetmezlik', i: 15, e: obese ? 6 : 5, to: '20–30', eto: obese ? '6–8' : '4–5 (en çok 8)', f: 16, ti: '0,8–1,2 sn', x: 'I:E 1:2–1:3', src: ['BTS16'], st: ['IPAP’ı 5–10 dakikada bir 2–5 cmH₂O artır; 10–30 dakikada 20–30’a ulaş', 'PaCO₂ düşmüyorsa IPAP’ı, oksijen düşükse EPAP veya FiO₂’yi artır'] };
  else if (X('ohs') || (X('acpe') && d.respAcid))
    p = { n: X('ohs') ? 'Obezite-hipoventilasyon' : 'Akciğer ödemi + hiperkapni', i: low ? 14 : 16, e: low ? 6 : 8, to: '22–30', eto: '8–10', f: 16, ti: '1,0–1,5 sn', x: 'I:E 1:1–1:2', src: ['BTS16'], st: ['Üst hava yolu kapanıyorsa EPAP’ı artır, IPAP’ı da aynı kadar yükselt', 'Volüm yükü sıktır: diürez düşün'] };
  else if (X('cwd'))
    p = { n: 'Göğüs duvarı deformitesi', i: 16, e: 4, to: '20–30', eto: '4–5', f: 16, ti: '1,2–1,5 sn', x: 'I:E 1:1', src: ['BTS16'], st: ['Yüksek IPAP gerekir'] };
  else if (X('nmd') || X('nmacute'))
    p = { n: 'Nöromüsküler', i: 10, e: 4, to: '12–16', eto: '4–5', f: 16, ti: '1,2–1,5 sn', x: 'I:E 1:1', src: ['BTS16'], st: ['Tetikleme zayıf olabilir: hızı kendi solunumuna yakın tut (S/T veya kontrollü mod)', 'Sekresyon için öksürük desteği'] };
  else if (d.metAcid && d.pH < 7.2)
    p = { n: 'Metabolik asidoz (kısa destek)', i: 13, e: 5, to: '15–18', eto: '5', f: 16, ti: 'hasta belirler', x: 'spontan hız korunur', src: ['MOS15'], st: ['Cihazdaki dakika ventilasyonunu not et: entübasyon gerekirse ventilatör bunu karşılamalı'] };
  else
    p = { n: X('chest') ? 'Toraks travması / hipoksemi' : 'Hipoksemik yetmezlik', i: low ? 12 : 14, e: low ? 5 : 8, to: '14–18', eto: '5–10', f: 14, ti: '0,8–1,0 sn', x: 'basınç desteği 5–8', src: ['ATS26', 'MOS24', 'CAR16'], st: ['Ekshale tidal hacmi 9 mL/kg’ın altında tut; yükselirse basınç desteğini azalt'] };

  // Hasta zaten NIMV’deyse “başlangıç” değil, şu anki basınç ve hedef yazılır
  const cur = c.dev === 'NIV' && has(c.ipap);
  const goal = Number((/\d+/.exec(p.to) || [])[0]); // hedef aralığın alt ucu
  const up = cur && d.respAcid && c.ipap < goal;
  if (cur) {
    p.i = c.ipap;
    if (has(c.epap)) p.e = c.epap;
  }
  const acute = d.hiO2 || d.pf < 150 || c.SpO2 < 88;
  // CO₂ riski olan hastada da ağır hipoksemide önce yüksek FiO₂, hedefe ulaşınca hızla azalt
  const deep = (d.hiO2 && d.lowSat) || c.SpO2 < 80;
  const fi = o2.fixed ? 1 : o2.t === '%88–92' ? (deep ? 1 : d.pf < 150 ? 0.5 : 0.3) : acute ? 1 : 0.5;
  const rows = [
    p.cpap ? { k: 'Mod', v: `CPAP ${p.cpap}`, s: `veya BiPAP ${p.i}/${p.e}: hiperkapni ya da yorgunluk varsa` } : { k: 'Mod', v: 'BiPAP', s: 'S/T modu' },
    { k: 'IPAP', v: String(p.i), u: 'cmH₂O', s: `${cur ? (up ? 'şu an; yükselt, ' : 'şu an; ') : ''}${/\d/.test(p.to) ? `hedef ${p.to}` : p.to}` },
    { k: 'EPAP', v: String(p.e), u: 'cmH₂O', s: `${cur && has(c.epap) ? 'şu an; ' : ''}sınır ${p.eto}` },
    { k: 'Geri hız', v: String(p.f), u: '/dk', s: p.x },
    { k: 'Ti', v: p.ti.replace(' sn', ''), u: p.ti.includes('sn') ? 'sn' : '', s: 'inspiryum süresi' },
    { k: 'FiO₂', v: '%' + Math.round(fi * 100), s: fi === 1 && !o2.fixed ? `hızla indir: SpO₂ ${o2.t}` : `SpO₂ ${o2.t}` },
  ];
  const lim = has(d.pbw) ? `Ekshale tidal hacim hedefi ${r10(6 * d.pbw)}–${r10(8 * d.pbw)} mL${!d.hyper && d.hyx && !X('acpe') ? `; ${r10(9.5 * d.pbw)} mL üstü başarısızlık işareti` : ''}` : null;
  return {
    kind: 'NIMV', name: p.n, rows, running: cur,
    steps: ['Tam yüz maskesi, yatak başı 30–45°, ilk 15–30 dakika hasta başında kal', ...p.st, lim].filter(Boolean),
    src: [...new Set([...p.src, ...o2.src])],
    wave: { ipap: p.i, epap: p.e, rate: p.f, ti: 1 },
  };
}

// Bu hastada NIMV'nin başarısız sayılacağı sınırlar
export function failList(res) {
  const { c, d } = res;
  const X = (k) => !!c.dx?.[k];
  const L = ['GKS düşüyor, ajitasyon veya hava yolunu koruyamama', 'Kusma, atılamayan sekresyon, düzelmeyen şok'];
  if (d.hyper || X('copd') || X('ohs') || X('cwd') || X('nmd')) L.unshift('pH <7,25 ve düzelmiyor ya da PaCO₂ artıyor', X('copd') ? 'HACOR-KOAH >5' : 'Solunum >35/dk sürüyor');
  else if (X('acpe')) L.unshift('1–2 saatte solunum işi azalmıyor', 'Kardiyojenik şok gelişiyor');
  else L.unshift('P/F <150 ya da FiO₂ ≥0,6 ile SpO₂ <%90', 'Solunum >35/dk sürüyor veya HACOR >5');
  return L;
}

// ---------------- HFNO ----------------
export function hfnoSettings(res) {
  const { c, d } = res;
  const o2 = spo2Target(c, d);
  const mild = d.respAcid;
  const low = d.co2risk && !o2.fixed && !(d.hiO2 && d.lowSat); // CO₂ riski: düşük FiO₂ ile başla
  const fi = low ? 0.4 : o2.fixed || d.pf < 150 || d.hiO2 || c.SpO2 < 88 ? 1 : 0.6;
  return {
    kind: 'HFNO', name: mild ? 'Hafif hiperkapni (pH >7,25)' : 'Hipoksemik yetmezlik',
    rows: [
      { k: 'Akım', v: mild ? '35' : '50', u: 'L/dk', s: mild ? '30–40' : 'tolere ederse 60' },
      { k: 'FiO₂', v: '%' + fi * 100, s: `SpO₂ ${o2.t}` },
      { k: 'Isı', v: '37', u: '°C', s: 'rahatsızsa 34' },
    ],
    steps: res.dni
      ? ['Rahatlama, solunum sayısı ve bilinci izle; yanıt yoksa bakım hedeflerini hasta/aile ile yeniden konuş', 'HFNO yoksa ya da yetmezse NIMV denenebilir']
      : ['ROX indeksini 2, 6 ve 12. saatte hesapla: sırasıyla <2,85, <3,47 ve <3,85 ise entübe et; ≥4,88 ise sürdür', '1. saatte solunum sayısı ve solunum işi azalmadıysa bekleme'],
    src: ['ATS26', 'ESICM23', 'ROX19'],
  };
}

// ---------------- hedefli O2 ----------------
export function o2Settings(res) {
  const { c, d } = res;
  const o2 = spo2Target(c, d);
  const low = o2.t === '%88–92';
  const min = low ? 88 : Number((/\d+/.exec(o2.t) || [0])[0]);
  const out = (name, arac, s, steps, hedef = o2.t, hs) => ({ kind: 'O₂', name, rows: [{ k: 'SpO₂ hedefi', v: hedef, s: hs }, { k: 'Araç', ...arac, s }], steps, src: o2.src });
  if (o2.fixed) return out('Yüksek akışlı oksijen', { v: 'Rezervuarlı', u: '15 L/dk' }, 'FiO₂ %100’e yakın, azaltma', ['Belirtiler geçene ve COHb normale dönene kadar sürdür; COHb ≥%25, bilinç kaybı veya gebelikte hiperbarik merkezle görüş'], 'güvenilmez', 'ko-oksimetre ile izle');
  if (c.dev === 'RA' && c.SpO2 >= min) return out('Oksijen gerekmiyor', { v: 'Oda havası' }, `SpO₂ %${c.SpO2}, hedefte`, ['SpO₂ hedefin altına inerse, solunum ≥25/dk olursa veya solunum işi artarsa yeniden değerlendir']);
  if (c.SpO2 < (d.chron ? 80 : 85)) return out('Yüksek akışlı oksijen', { v: 'Rezervuarlı', u: '15 L/dk' }, 'hemen başlat', ['Hedefe ulaşınca hızla azalt; 15 dakikada ulaşmıyorsa HFNO / NIMV']);
  if (low) {
    const more = c.SpO2 < 88 && d.fio2 >= 0.24; // O₂ alıyor ama hedefin altında
    return out('Hedefli oksijen', { v: more ? 'Venturi %35–40' : 'Venturi %24–28' }, more ? 'yetmezse HFNO, FiO₂ %40' : 'ya da nazal 1–2 L/dk', ['30–60 dakikada kan gazını tekrarla: pH ≤7,35 ve PaCO₂ >45 ise NIMV']);
  }
  return out('Hedefli oksijen', { v: 'Nazal 2–4', u: 'L/dk' }, 'yetmezse maske, sonra HFNO', [`SpO₂ <%${min}, solunum ≥25/dk veya solunum işi artarsa yeniden değerlendir`]);
}

// ---------------- invaziv ventilasyon ----------------
export function imvSettings(res) {
  const { c, d } = res;
  const X = (k) => !!c.dx?.[k];
  const o2 = spo2Target(c, d, true);
  const obstr = X('asthma') || X('copd');
  const neuro = X('brain') || X('rosc');
  const obese = d.bmi >= 35 || X('ohs');
  const rv = X('pe');
  const bilat = c.F?.bilat === 'present' && !X('acpe'); // akciğer ödeminde iki taraflı infiltrat beklenir, ARDS sayılmaz
  const hypox = X('ards') || (d.pf <= 300 && (bilat || X('pneumonia'))) || (d.pf <= 200 && !X('acpe') && !rv) || (!has(d.pf) && (bilat || X('pneumonia')));
  const frag = d.shock || c.SBP < 100 || d.si >= 1; // pozitif basınçla çökebilecek hemodinami
  // Düşük PaCO₂ ile kompanse edilen metabolik asidoz: normal hıza düşürmek pH’yı çökertir (DKA, salisilat, laktik asidoz)
  const met = d.metSevere || (X('dka') && d.pH < 7.2) || (d.hco3 < 16 && d.pco2 < 30);
  const conflict = [];
  let p;
  const pTop = has(d.pco2) && has(d.winters) ? Math.max(12, Math.min(d.winters + 2, d.pco2)) : null; // entübasyon öncesi değeri aşma
  const metCo2 = pTop ? `PaCO₂ ${fmt(Math.max(10, pTop - 4))}–${fmt(pTop)} mmHg; entübasyon öncesi değerin üstüne çıkarma` : 'entübasyon öncesi PaCO₂’yi aşma';
  if (met && obstr) {
    p = { n: 'Metabolik asidoz + hava yolu darlığı', vt: 8, lo: 6, hi: 8, f: 20, fr: '18–24', peep: 5, ps: '5', ti: 0.7, co2: metCo2, src: ['MOS15', 'BTS16'], st: ['Ventilatör ayarını tüpten önce gir; apne süresi en kısa olsun', 'Ekspiryum akımı sıfıra dönüyorsa hızı artır; dönmüyorsa azalt', '10–15 dakikada kan gazı'] };
    conflict.push('Asidoz yüksek hız, hava yolu darlığı uzun ekspiryum ister: plato ve intrinsik PEEP’i ilk dakikalarda ölç, hızı buna göre ayarla.');
  } else if (X('asthma') && !X('copd'))
    p = { n: 'Astım', vt: 7, lo: 6, hi: 8, f: 10, fr: '8–12', peep: 5, ps: '≤5; hava hapsinde 0–3', ti: 1.0, co2: 'pH ≥7,20 kabul (permisif hiperkapni)', src: ['SFMU19', 'BTS16'], st: ['İnspiratuvar akım 60–80 L/dk, uzun ekspiryum; hızı PaCO₂ için artırma', 'Ekspiryum akımı sıfıra dönmüyorsa hızı düşür', 'Ani hipotansiyon: devreden ayır, göğsü boşalt, pnömotoraks ara', 'Derin sedasyon, gerekirse nöromüsküler blok'] };
  else if (X('copd') && (X('ards') || bilat) && !(d.pf > 200)) {
    p = { n: 'KOAH + ARDS', vt: 6, lo: 4, hi: 8, f: 16, fr: '14–20', peep: frag ? 5 : 8, ps: '5–10; intrinsik PEEP’e göre', ti: 0.8, co2: 'pH ≥7,20 yeterli (permisif hiperkapni)', src: ['ESICM23', 'ATS24', 'BTS16'], st: ['Ekspiryum akımının sıfıra döndüğünü gör; dönmüyorsa hızı düşür', 'P/F <150 sürüyorsa stabilizasyondan sonra ≥16 saat yüzükoyun'] };
    conflict.push('KOAH uzun ekspiryum, ARDS yüksek PEEP ister: PEEP’i artırırken plato basıncını ve intrinsik PEEP’i izle.');
  } else if (X('copd'))
    p = { n: 'KOAH', vt: 7, lo: 6, hi: 8, f: 12, fr: '10–15', peep: 5, ps: 'intrinsik PEEP’in %50–80’i, en çok 12', ti: 1.0, co2: 'pH 7,20–7,25 üstü yeterli; PaCO₂’yi normale değil bazaline indir', src: ['BTS16'], st: ['Uzun ekspiryum (I:E en az 1:3); intrinsik PEEP’i ekspiryum sonu tutmayla ölç', 'Ani hipotansiyon: devreden ayır, göğsü boşalt, pnömotoraks ara'] };
  else if (neuro) {
    const hern = c.F?.hernia === 'present';
    p = { n: hypox ? 'Beyin koruyucu, hipoksemi var' : 'Beyin koruyucu', vt: hypox ? 6.5 : 7, lo: 6, hi: 8, f: d.metSevere ? 24 : d.pco2 > 45 || d.pH < 7.25 ? 20 : 16, fr: '14–24, PaCO₂’ye göre', peep: hypox && !hern && !frag ? 8 : 5, ps: hypox ? 'oksijen için kademeli artır; TA ve KİB’i izle' : '5–8', ti: 1.0, co2: 'PaCO₂ 35–45 mmHg', src: ['LOVED'], st: hypox ? ['Hipoksemi sürüyorsa önce FiO₂’yi yüksek tut, PEEP’i 2’şer artır; yüzükoyun pozisyon KİB’i yükseltebilir, yoğun bakım / beyin cerrahisi kararıyla'] : [] };
    if (d.metSevere) conflict.push('Beyin hasarı ve ağır metabolik asidoz birlikte: PaCO₂’yi 35 mmHg civarında tut, nedeni hızla düzelt; kan gazını 10–15 dakikada tekrarla.');
  } else if (met)
    p = { n: hypox ? 'Metabolik asidoz + hipoksemi' : 'Metabolik asidoz', vt: hypox ? 6.5 : 8, lo: 6, hi: 8, f: hypox || d.pco2 < 20 ? 32 : 28, fr: '24–35', peep: hypox ? (frag ? 8 : 10) : 5, ps: hypox ? 'FiO₂/PEEP tablosuna göre ayarla' : '5', ti: hypox || d.pco2 < 20 ? 0.6 : 0.7, co2: metCo2, src: hypox ? ['MOS15', 'ESICM23'] : ['MOS15'], st: ['Ventilatör ayarını tüpten önce gir; apne süresi en kısa olsun', '10–15 dakikada kan gazı: PaCO₂ yükseldiyse hızı artır, hava hapsini izle', hypox ? 'Asidozu tidal hacmi değil hızı artırarak kompanse et; plato >30 olursa tidal hacmi düşür' : 'Hasta tetikliyorsa kendi yüksek hızını koruyan basınç hedefli mod kullan'], table: hypox };
  else if (hypox) {
    const pp = d.pf <= 100 ? 14 : d.pf <= 150 ? 12 : d.pf <= 200 ? 10 : 8; // P/F bilinmiyorsa 8
    const acid = d.pH < 7.25;
    p = { n: X('ards') || bilat ? 'ARDS (akciğer koruyucu)' : has(d.pf) ? 'Hipoksemi (akciğer koruyucu)' : 'Akciğer koruyucu (P/F bilinmiyor)', vt: 6, lo: 4, hi: 8, f: acid ? 28 : 22, fr: '20–35', peep: frag ? Math.min(pp, 8) : pp, ps: frag && pp > 8 ? `TA sınırda: düşük başla, izin verdikçe ${pp}` : 'FiO₂/PEEP tablosuna göre ayarla', ti: acid ? 0.7 : 0.9, co2: 'pH ≥7,20 yeterli (permisif hiperkapni)', src: ['ESICM23', 'ATS24', 'ARMA', 'AMA15'], st: ['P/F <150 sürüyorsa stabilizasyondan sonra ≥16 saat yüzükoyun', 'Pplato >30 ise tidal hacmi 1 mL/kg’lık adımlarla 4 mL/kg’a kadar düşür'], table: true };
  } else if (X('acpe'))
    p = { n: 'Kardiyojenik ödem', vt: 7, lo: 6, hi: 8, f: 18, fr: '16–22', peep: frag ? 5 : 8, ps: 'TA izin verdikçe 5–10', ti: 1.0, co2: 'PaCO₂ 35–45 mmHg', src: ['LOVED', 'MOS24'], st: ['PEEP ön yükü ve ard yükü düşürür: TA’yı her artıştan sonra izle'] };
  else if (rv)
    p = { n: 'Sağ kalp yetmezliği / emboli', vt: 7, lo: 6, hi: 8, f: 20, fr: '16–24', peep: 5, ps: 'mümkün olan en düşük (≤5)', ti: 0.9, co2: 'PaCO₂ 35–45 mmHg: hiperkapni ve hipoksiden kaçın', src: ['MOS15'], st: ['Vazopressör indüksiyondan önce başlamış olsun', 'Yüksek ortalama hava yolu basıncından kaçın'] };
  else if (obese)
    p = { n: 'Obezite', vt: 7, lo: 6, hi: 8, f: 18, fr: '14–22', peep: frag ? 8 : 10, ps: '8–12', ti: 1.0, co2: X('ohs') ? 'pH ≥7,25; PaCO₂’yi bazaline indir' : 'PaCO₂ 35–45 mmHg', src: ['BTS16', 'LOVED'], st: ['Tidal hacmi gerçek kiloya göre hesaplama', 'Yatak başı 30–45° / ters Trendelenburg'] };
  else if (X('nmd') || X('nmacute'))
    p = { n: 'Nöromüsküler', vt: 8, lo: 6, hi: 8, f: 14, fr: '12–18', peep: 5, ps: '5–10 (atelektazi için)', ti: 1.2, co2: 'PaCO₂ 35–45; kronik hiperkapnide bazal değer', src: ['BTS16'], st: ['Süksinilkolin kullanma'] };
  else
    p = { n: 'Akciğeri görece normal', vt: 7, lo: 6, hi: 8, f: d.pH < 7.25 ? 20 : 16, fr: '12–20', peep: 5, ps: '5–8', ti: 1.0, co2: 'PaCO₂ 35–45 mmHg', src: ['LOVED'], st: [] };

  if (neuro) {
    if (obstr || X('ards')) conflict.push('Beyin hasarı var: permisif hiperkapni verme. PaCO₂ 35–45 mmHg hedefle; akciğer koruma ile çelişirse yoğun bakım / beyin cerrahisi ile dengele.');
    p.co2 = 'PaCO₂ 35–45 mmHg (sıkı)';
    p.src = [...new Set([...p.src, X('rosc') ? 'ERC25' : 'ABI20'])];
    p.st = [...p.st, X('rosc') ? 'SpO₂ ölçülene kadar FiO₂ 1,0; sonra %94–98' : 'PaO₂ 80–120 mmHg; baş 30°, orta hatta', ...(c.F?.hernia === 'present' ? ['Herniasyon bulgusu varken kısa süreli hiperventilasyon yalnız cerrahiye köprüdür'] : [])];
  }
  if (X('preg') && !met && !neuro) p.co2 = 'PaCO₂ 28–35 mmHg (gebelik)';
  if (c.F?.cardio === 'present') p.st = ['Geniş QRS / trisiklik: asidozdan kaçın, pH 7,45–7,55 hedefle (bikarbonat; hızı buna göre artır)', ...p.st];
  if (rv && hypox) conflict.push('Sağ kalp yetmezliği: PEEP’i ve plato basıncını düşük tut, vazopressör hazır olsun.');
  if (c.dx?.preg) conflict.push('Gebelikte normal PaCO₂ 28–32 mmHg’dir, permisif hiperkapniden kaçın; SpO₂ ≥%95. 20. haftadan sonra uterusu sola it; kadın doğum ile birlikte karar ver.');

  const vt = has(d.pbw) ? r10(p.vt * d.pbw) : null;
  const lo = has(d.pbw) ? r10(p.lo * d.pbw) : null;
  const hi = has(d.pbw) ? r10(p.hi * d.pbw) : null;
  const ve = vt ? (vt * p.f) / 1000 : null;
  const rows = [
    { k: 'Tidal hacim', v: vt ? String(vt) : `${fmt(p.vt, p.vt % 1 ? 1 : 0)} mL/kg`, u: vt ? 'mL' : '', s: !vt && c.h < 140 ? 'boy 140 cm altında: formül geçersiz' : vt ? `${fmt(p.vt, p.vt % 1 ? 1 : 0)} mL/kg × ideal ${fmt(d.pbw)} kg; sınır ${lo}–${hi}` : 'boy ve cinsiyet gir: mL hesaplanır' },
    { k: 'Hız', v: String(p.f), u: '/dk', s: p.fr },
    { k: 'PEEP', v: String(p.peep), u: 'cmH₂O', s: p.ps },
    { k: 'FiO₂', v: '%100', s: o2.fixed ? 'sabit tut' : `hızla indir: SpO₂ ${o2.t}` },
    { k: 'Ti', v: fmt(p.ti, 1), u: 'sn', s: `I:E ${ie(p.f, p.ti)}` },
    { k: 'Mod', v: 'VKV', s: 'hacim kontrollü, asist/kontrol' },
  ];
  return {
    kind: 'İnvaziv', name: p.n, rows,
    targets: ['Plato ≤30 cmH₂O', 'Sürücü basınç ≤15', p.co2, ve ? `Dakika ventilasyonu ${fmt(ve, 1)} L` : null].filter(Boolean),
    steps: [...(X('cwd') ? ['Omurga eğriliğinde boy olduğundan kısa ölçülür: boy alanına kulaç uzunluğunu yaz, tidal hacim düşük çıkmasın'] : c.h < 140 ? ['Boy 140 cm altında tidal hacmi formülle hesaplama: kulaç veya oturma boyuna göre belirle, plato basıncını ≤30 tut'] : []), ...p.st, 'İlk 20–30 dakikada kan gazı, kapnografi, grafi; plato basıncını ölç', ...(obstr && !neuro ? [] : ['PaCO₂ ayarı: yeni hız = hız × PaCO₂ ÷ hedef PaCO₂ (en çok 35/dk)'])],
    conflict,
    table: !!p.table,
    vtMissing: !vt,
    src: [...new Set([...p.src, ...o2.src])],
    wave: { vt: vt || p.vt * 65, peep: p.peep, rate: p.f, ti: p.ti },
  };
}
// ARDSNet düşük PEEP / FiO2 tablosu
export const PEEP_TABLE = [['0,3', '5'], ['0,4', '5–8'], ['0,5', '8–10'], ['0,6', '10'], ['0,7', '10–14'], ['0,8', '14'], ['0,9', '14–18'], ['1,0', '18–24']];

// ---------------- entübasyondan önce ----------------
export function prep(res) {
  const { c, d } = res;
  const X = (k) => !!c.dx?.[k];
  const P = (k) => c.F?.[k] === 'present';
  const L = [];
  const add = (t, src = ['KURAL'], crit = false) => L.push({ t, src, crit });
  if (P('arrest')) add('Arrestte: önce balon maske / supraglottik ile solut, kompresyona ara verme', ['KURAL'], true);
  if (P('airway') || X('burn') || X('anaph')) add(`Zor hava yolu: en deneyimli ekip, boyun işaretli, krikotirotomi seti açık; videolaringoskop ve buji hazır`, ['TATD26', 'KURAL'], true);
  if (c.SBP < 100 || d.si > 0.8 || d.shock) add(`${c.SBP < 100 ? `SKB ${c.SBP}` : has(d.si) ? `Şok indeksi ${fmt(d.si, 2)}` : 'Şok'}: indüksiyondan önce hemodinamiyi düzelt; sıvı yanıtını değerlendir, norepinefrin hazır veya başlamış olsun`, ['MOS15'], true);
  if (d.metSevere) add('Ağır metabolik asidoz: indüksiyona kadar kendi solunumunu (veya NIMV’yi) sürdür, apneyi en aza indir, ventilatör hızını önceden yüksek ayarla', ['MOS15'], true);
  if (X('pe')) add('Sağ kalp yetmezliği: mümkünse entübasyondan kaçın; kaçınılamıyorsa vazopressör başlamış, PEEP düşük', ['MOS15'], true);
  if (c.K >= 5.5 || X('nmd') || X('nmacute')) add(`${c.K >= 5.5 ? `K ${fmt(c.K, 1)} mmol/L` : 'Nöromüsküler hastalık'}: süksinilkolin verme, roküronyum kullan${X('nmacute') ? ' (miyastenide etkisi uzar, dozu azalt)' : ''}`, ['KURAL'], true);
  else if (X('burn')) add('Yanığın üzerinden 24 saat geçtiyse süksinilkolin verme, roküronyum kullan', ['KURAL']);
  if ((X('trauma') || X('brain')) && c.GCS <= 8)
    add('Ön-oksijenasyon: rezervuarlı maske ya da PEEP valfli balon maske, yatak başı yüksek; yüz / kafa tabanı kırığı dışlanmadıysa NIMV kullanma. Travmada boyun stabilizasyonu', ['KURAL']);
  else if (!P('vomit') && !P('arrest') && !P('nomask') && !P('airway') && !(c.RR === 0) && !P('tired'))
    add('Ön-oksijenasyon: NIMV ile en az 3 dakika (FiO₂ %100, EPAP ≥5, IPAP ≥10, hız ≥10); olmazsa HFNO', ['TATD26', 'PREOXI', 'ATS26']);
  else add('Ön-oksijenasyon: HFNO veya rezervuarlı maske, yatak başı yüksek; aspiratör iki adet hazır', ['ATS26', 'KURAL']);
  if (X('brain')) add('Beyin hasarı: hipoksi ve hipotansiyondan kaçın; ketamin yalnız KİB kaygısıyla dışlanmaz', ['TATD26']);
  if (X('asthma')) add('Astım: indüksiyonda ketamin; tüp sonrası balonla yavaş solut', ['SFMU19']);
  if (X('tox') && P('secret')) add('Organofosfat olasılığı: süksinilkolinin etkisi saatlerce uzar, roküronyum kullan; atropini geciktirme', ['KURAL'], true);
  add('Tüp yerini dalga formlu kapnografiyle doğrula', ['KURAL']);
  return L;
}
