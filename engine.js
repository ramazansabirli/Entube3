// Entuube 4 — karar motoru. Deterministik: aynı veri her zaman aynı sonucu verir.
// Dil modeli yalnız fotoğraftaki yazıyı okur; eşikleri ve kararı bu dosya belirler.
import { SRC } from './kaynaklar.js';

export const VERSION = '4.0, 22.12.2026';

// ---------------- sözlükler ----------------
export const DEVICES = {
  RA: 'Oda havası',
  NC: 'Nazal kanül',
  SM: 'Basit maske',
  VM: 'Venturi maske',
  NRB: 'Rezervuarlı maske',
  HFNO: 'Yüksek akımlı nazal O₂ (HFNO)',
  CPAP: 'CPAP',
  NIV: 'NIMV / BiPAP',
  BVM: 'Balon maske (ambu)',
  IMV: 'Entübe, ventilatörde',
};

export const DX = {
  copd: 'KOAH alevlenmesi',
  asthma: 'Astım atağı',
  acpe: 'Kardiyojenik akciğer ödemi',
  pneumonia: 'Pnömoni',
  ards: 'ARDS',
  sepsis: 'Sepsis / septik şok',
  pe: 'Pulmoner emboli / sağ kalp yetm.',
  dka: 'DKA / ağır metabolik asidoz',
  ohs: 'Obezite-hipoventilasyon / OUAS',
  nmd: 'Kronik nöromüsküler (ALS, DMD…)',
  nmacute: 'GBS / miyastenik kriz',
  cwd: 'Göğüs duvarı deformitesi',
  brain: 'Kafa travması / inme / kanama',
  tox: 'Zehirlenme',
  rosc: 'Arrest sonrası (ROSC)',
  trauma: 'Çoklu travma',
  chest: 'Toraks travması',
  burn: 'Yanık / duman inhalasyonu',
  anaph: 'Anafilaksi / anjiyoödem',
  immuno: 'İmmünsüpresyon',
  co2: 'Kronik CO₂ retansiyonu / evde BiPAP',
  preg: 'Gebelik',
};

// g: grup · hard: NIMV'yi engeller · soft: NIMV riskini artırır · core: "ölçüt yok" demeden önce yanıtlanmalı
export const FIND = {
  arrest: { g: 'A', tr: 'Arrest, apne veya iç çekme solunumu', hard: 1, core: 1 },
  airway: { g: 'A', tr: 'Üst hava yolu tıkanma tehdidi', help: 'Stridor, anjiyoödem, boyun hematomu, hava yolu yanığı, yabancı cisim', hard: 1, core: 1 },
  noprotect: { g: 'A', tr: 'Hava yolunu koruyamıyor', help: 'Öğürme/öksürük yok, gürültülü solunum, sekresyonla boğuluyor', hard: 1, core: 1 },
  tired: { g: 'A', tr: 'Solunum durmak üzere', help: 'Bitkin, solunum yüzeyelleşiyor veya yavaşlıyor', hard: 1, core: 1 },
  vomit: { g: 'B', tr: 'Aktif kusma, hematemez veya masif hemoptizi', hard: 1 },
  nomask: { g: 'B', tr: 'Maske uygulanamıyor', help: 'Yüz travması, yanığı, deformitesi', hard: 1 },
  shockref: { g: 'B', tr: 'Tedaviye yanıtsız şok veya ciddi aritmi', hard: 1 },
  ptx: { g: 'B', tr: 'Drene edilmemiş pnömotoraks', soft: 1 },
  secret: { g: 'B', tr: 'Atamadığı bol sekresyon', soft: 1 },
  uncoop: { g: 'B', tr: 'Uyumsuz ajitasyon', soft: 1 },
  gisurg: { g: 'B', tr: 'Yeni üst GİS / özofagus / yüz cerrahisi', soft: 1 },
  distress: { g: 'C', tr: 'Belirgin solunum işi', help: 'Yardımcı kas, paradoks solunum, cümle kuramama', core: 1 },
  bilat: { g: 'C', tr: 'Grafi/BT: iki taraflı infiltrat' },
  pressor: { g: 'C', tr: 'Vazopressör / inotrop alıyor' },
  hernia: { g: 'D', tr: 'Herniasyon / KİBAS bulgusu', help: 'Anizokori, Cushing yanıtı, deserebre postür', hard: 1 },
  seize: { g: 'D', tr: 'Refrakter status epileptikus', help: 'İki ilaca rağmen süren nöbet' },
  revers: { g: 'D', tr: 'Hızla düzeltilebilir bilinç nedeni', help: 'Hipoglisemi, opioid, benzodiazepin, postiktal' },
  bulbar: { g: 'D', tr: 'Bulber tutulum: yutamıyor' },
  cardio: { g: 'D', tr: 'Kardiyotrop ilaç zehirlenmesi veya geniş QRS / uzun QT', help: 'Trisiklik, beta bloker, kalsiyum kanal blokeri' },
  course: { g: 'D', tr: 'Hızlı kötüleşme, riskli nakil veya acil ameliyat bekleniyor' },
  dni: { g: 'D', tr: 'Entübasyon istemiyor / tavan tedavi NIMV' },
};
export const GROUPS = {
  A: 'Hava yolu şu an tehlikede mi?',
  B: 'NIMV’ye engel var mı?',
  C: 'Solunum ve dolaşım',
  D: 'Nöroloji, zehirlenme ve gidiş',
};
export const CORE = Object.keys(FIND).filter((k) => FIND[k].core);
export const HARD = Object.keys(FIND).filter((k) => FIND[k].hard);
export const SOFT = Object.keys(FIND).filter((k) => FIND[k].soft);

// Makul aralıklar: dışında kalan değer karara girmez, uyarı verir.
export const RANGE = {
  age: [0, 115], h: [120, 220], w: [25, 350], SBP: [30, 300], DBP: [10, 200], HR: [10, 260], RR: [0, 80], SpO2: [30, 100], GCS: [3, 15],
  flow: [0.5, 80], fio2: [0.21, 1], min: [0, 20000], ipap: [4, 45], epap: [0, 25], vte: [80, 2500],
  pH: [6.5, 7.9], pco2: [8, 200], po2: [15, 700], hco3: [1, 65], be: [-40, 40], lac: [0, 35], so2: [10, 100], cohb: [0, 80], methb: [0, 80],
  K: [1, 11], Na: [90, 200], Cl: [50, 160], glu: [5, 2500], cr: [0.1, 30], bil: [0.05, 70], plt: [1, 2500], fvc: [0, 100],
  pH0: [6.5, 7.9], pco20: [8, 200], RR0: [0, 80], hacor0: [0, 30],
};
export const LABEL = {
  age: 'Yaş', h: 'Boy', w: 'Kilo', SBP: 'Sistolik TA', DBP: 'Diyastolik TA', HR: 'Nabız', RR: 'Solunum sayısı', SpO2: 'SpO₂', GCS: 'GKS',
  flow: 'O₂ akımı', fio2: 'FiO₂', min: 'Destek süresi', ipap: 'IPAP', epap: 'EPAP', vte: 'Ekshale tidal hacim',
  pH: 'pH', pco2: 'PaCO₂', po2: 'PaO₂', hco3: 'HCO₃', be: 'Baz fazlası', lac: 'Laktat', so2: 'SaO₂', cohb: 'COHb', methb: 'MetHb',
  K: 'Potasyum', Na: 'Sodyum', Cl: 'Klor', glu: 'Glukoz', cr: 'Kreatinin', bil: 'Total bilirubin', plt: 'Trombosit', fvc: 'FVC',
  pH0: 'Önceki pH', pco20: 'Önceki PaCO₂', RR0: 'Önceki solunum sayısı', hacor0: 'Önceki HACOR (özgün)',
};

const has = (v) => typeof v === 'number' && Number.isFinite(v);
export const fmt = (n, d = 0) => (has(n) ? n.toFixed(d).replace('.', ',') : '—');
const pct = (f) => '%' + Math.round(f * 100);

// ---------------- hesaplar ----------------
// İdeal (öngörülen) vücut ağırlığı — ARDSNet formülü
export function pbw(sex, h) {
  if (!has(h) || h < 140 || (sex !== 'E' && sex !== 'K')) return undefined; // 140 cm altında formül anlamsız küçük hacim verir
  return (sex === 'E' ? 50 : 45.5) + 0.91 * (h - 152.4);
}
// FiO2: girildiyse o; değilse cihaz ve akımdan tahmin (FiO2 % = 21 + 4 × L/dk; Duan 2022)
export function fio2Of(c) {
  if (has(c.fio2)) return { v: c.fio2, est: false };
  if (c.dev === 'RA') return { v: 0.21, est: false };
  if (!has(c.flow)) return { v: undefined, est: false };
  const cap = { NC: 0.45, SM: 0.6, NRB: 0.85, BVM: 0.85 }[c.dev];
  if (!cap) return { v: undefined, est: false };
  return { v: Math.min(cap, 0.21 + 0.04 * c.flow), est: true };
}
// SpO2 → PaO2 (Severinghaus eğrisinin Ellis tersi). %97 ve üstünde eğri düzleştiği için kullanılmaz.
export function pao2FromSpo2(s) {
  if (!has(s) || s >= 97 || s < 60) return undefined;
  const a = 11700 / (1 / (s / 100) - 1);
  const b = Math.sqrt(125000 + a * a);
  return Math.cbrt(a + b) + Math.cbrt(a - b);
}
export const hh = (pH, pco2) => 0.0307 * pco2 * Math.pow(10, pH - 6.1);

const low1 = (s) => (/^\p{Lu}[\p{Ll}\s]/u.test(s) ? s.charAt(0).toLocaleLowerCase('tr') + s.slice(1) : s);
const step = (v, table) => {
  for (const [lim, pts] of table) if (v <= lim) return pts;
  return table[table.length - 1][1];
};
// HACOR (hipoksemik hasta) — Duan 2017; en yüksek 25
export function hacor({ HR, pH, GCS, pf, RR }) {
  if (![HR, pH, GCS, pf, RR].every(has)) return undefined;
  return (
    (HR > 120 ? 1 : 0) +
    (pH >= 7.35 ? 0 : pH >= 7.3 ? 2 : pH >= 7.25 ? 3 : 4) +
    (GCS >= 15 ? 0 : GCS >= 13 ? 2 : GCS >= 11 ? 5 : 10) +
    step(pf, [[100, 6], [125, 5], [150, 4], [175, 3], [200, 2], [Infinity, 0]]) +
    step(RR, [[30, 0], [35, 1], [40, 2], [45, 3], [Infinity, 4]])
  );
}
// HACOR-KOAH — Duan 2019; en yüksek 27
export function hacorCopd({ HR, pH, GCS, pf, RR }) {
  if (![HR, pH, GCS, pf, RR].every(has)) return undefined;
  return (
    (RR < 30 ? 0 : RR < 35 ? 1 : RR < 40 ? 2 : 3) +
    (HR < 100 ? 0 : HR < 120 ? 1 : HR < 140 ? 2 : 3) +
    (pH >= 7.35 ? 0 : pH >= 7.3 ? 2 : pH >= 7.25 ? 3 : pH >= 7.2 ? 5 : 8) +
    (GCS >= 15 ? 0 : GCS === 14 ? 2 : GCS === 13 ? 4 : GCS === 12 ? 6 : 11) +
    (pf >= 150 ? 0 : pf > 100 ? 1 : 2)
  );
}
// SOFA (klasik). Eksik bileşen 0 sayılır, adı listelenir.
export function sofa(c, pf, supported) {
  const miss = [];
  const need = (v, n) => (has(v) ? true : (miss.push(n), false));
  let s = 0;
  if (need(pf, 'P/F')) s += pf < 100 && supported ? 4 : pf < 200 && supported ? 3 : pf < 300 ? 2 : pf < 400 ? 1 : 0;
  if (need(c.plt, 'trombosit')) s += c.plt < 20 ? 4 : c.plt < 50 ? 3 : c.plt < 100 ? 2 : c.plt < 150 ? 1 : 0;
  if (need(c.bil, 'bilirubin')) s += c.bil >= 12 ? 4 : c.bil >= 6 ? 3 : c.bil >= 2 ? 2 : c.bil >= 1.2 ? 1 : 0;
  if (need(c.cr, 'kreatinin')) s += c.cr >= 5 ? 4 : c.cr >= 3.5 ? 3 : c.cr >= 2 ? 2 : c.cr >= 1.2 ? 1 : 0;
  if (need(c.GCS, 'GKS')) s += c.GCS < 6 ? 4 : c.GCS < 10 ? 3 : c.GCS < 13 ? 2 : c.GCS < 15 ? 1 : 0;
  const map = has(c.SBP) && has(c.DBP) ? (c.SBP + 2 * c.DBP) / 3 : undefined;
  if (c.F?.pressor === 'present') s += 3;
  else if (need(map, 'ortalama TA')) s += map < 70 ? 1 : 0;
  return { v: s, miss };
}
export function rox(SpO2, fio2, RR) {
  return has(SpO2) && has(fio2) && has(RR) && RR > 0 ? SpO2 / fio2 / RR : undefined;
}

// Aralık dışı değerleri ayıkla
export function clean(c0) {
  const c = { ...c0, dx: { ...(c0.dx || {}) }, F: { ...(c0.F || {}) } };
  const warn = [];
  // Eksik değer "null" değil "undefined" olmalı: JS'te (null < 100) doğru, (undefined < 100) yanlıştır.
  for (const k of Object.keys(c)) if (c[k] === null || c[k] === '') delete c[k];
  for (const [k, [lo, hi]] of Object.entries(RANGE)) {
    if (c[k] === undefined) continue;
    if (!has(c[k]) || c[k] < lo || c[k] > hi) {
      warn.push(`${LABEL[k]} ${fmt(c[k], c[k] % 1 ? 2 : 0)}: olağan dışı. Karara alınmadı; ondalık ayırıcıyı ve birimi kontrol et.`);
      delete c[k];
    }
  }
  return { c, warn };
}

// Türetilmiş veriler
export function derive(c) {
  const d = {};
  const X = (k) => !!c.dx?.[k];
  const P = (k) => c.F?.[k] === 'present';
  const f = fio2Of(c);
  d.fio2 = f.v;
  d.fio2Est = f.est;
  d.hiO2 = (has(f.v) && f.v >= 0.6) || c.dev === 'NRB' || c.dev === 'BVM';
  // Kan gazı türü. İşaretlenmemişse SpO2 ile uyumuna bakılır.
  const expPo2 = pao2FromSpo2(c.SpO2);
  d.guessVen = !c.sample && ((has(c.so2) && has(c.SpO2) && c.so2 < c.SpO2 - 12) || (has(c.po2) && has(c.SpO2) && c.SpO2 >= 85 && c.po2 < 45));
  d.ven = c.sample === 'v' || d.guessVen;
  d.art = !d.ven;
  d.o2Bad = c.sample === 'a' && !(c.cohb >= 10 || c.methb >= 10) && ((c.SpO2 >= 92 && c.po2 < 50) || (c.SpO2 < 85 && c.po2 > 80));
  const po2 = d.art && !d.o2Bad ? c.po2 : undefined; // kullanılabilir arter PaO₂
  // Venöz gaz: pH ortalama 0,03 düşük, pCO2 ortalama 4–5 mmHg yüksek (Bloom 2014) → yaklaşık arter karşılığı
  d.pH = has(c.pH) ? Math.round((d.ven ? c.pH + 0.03 : c.pH) * 100) / 100 : undefined; // ekranda yazan pH ile kuralın gördüğü pH aynı olsun
  d.pco2 = has(c.pco2) ? (d.ven ? c.pco2 - 5 : c.pco2) : undefined;
  // Kronik CO₂ riski tanıya dayanır, tek bir PaCO₂ değerine değil. Uyku apnesinde arter PaCO₂ normalse sayılmaz.
  d.chron = X('copd') || X('nmd') || X('cwd') || X('co2') || (X('ohs') && !(d.art && c.pco2 <= 45));
  d.hco3 = has(c.hco3) ? c.hco3 : has(c.pH) && has(c.pco2) ? hh(c.pH, c.pco2) : undefined;
  d.hcoCalc = has(c.pH) && has(c.pco2) ? hh(c.pH, c.pco2) : undefined;
  d.hhBad = has(c.hco3) && has(d.hcoCalc) && Math.abs(c.hco3 - d.hcoCalc) > Math.max(4, 0.2 * d.hcoCalc);
  // Oksijenizasyon
  d.pf = has(po2) && has(d.fio2) ? po2 / d.fio2 : undefined;
  d.pfEst = false;
  if (!has(d.pf) && has(d.fio2) && has(expPo2)) {
    d.pf = expPo2 / d.fio2;
    d.pfEst = true;
  }
  d.pfMin = !has(d.pf) && has(d.fio2) && c.SpO2 >= 97 ? 90 / d.fio2 : undefined;
  d.aa = has(po2) && has(d.fio2) && has(c.pco2) ? d.fio2 * 713 - c.pco2 / 0.8 - po2 : undefined;
  d.aaExp = has(c.age) ? c.age / 4 + 4 : undefined;
  d.spo2Bad = c.cohb >= 10 || c.methb >= 10;
  const po2ref = has(po2) ? po2 : expPo2;
  d.hyx = has(d.pf) ? d.pf < 300 : false;
  d.lowSat = has(c.SpO2) ? c.SpO2 < 90 : has(po2ref) ? po2ref < 60 : false;
  // Dolaşım (ventilasyondan önce: venöz gazın yorumu dolaşıma bağlı)
  d.map = has(c.SBP) && has(c.DBP) ? (c.SBP + 2 * c.DBP) / 3 : undefined;
  d.shock = c.SBP < 90 || d.map < 65 || P('pressor') || P('shockref');
  d.si = has(c.HR) && has(c.SBP) && c.SBP > 0 ? c.HR / c.SBP : undefined;
  // Ventilasyon. Venöz PCO₂ ≤45 hiperkapniyi dışlar; biraz üstü kanıt sayılmaz (şokta fark daha da açılır), arter gazı istenir.
  const venLim = d.shock ? 65 : d.chron ? 50 : 55;
  d.unsure = d.ven && c.pco2 > 45 && c.pco2 < venLim;
  d.hyper = d.pco2 > 45 && !(d.ven && c.pco2 < venLim);
  d.respAcid = d.hyper && has(d.pH) && d.pH <= 7.35;
  d.metAcid = has(d.pH) && d.pH < 7.35 && has(d.hco3) && d.hco3 < 22;
  d.metSevere = has(d.pH) && d.pH < 7.2 && has(d.hco3) && d.hco3 < 15;
  d.winters = has(d.hco3) ? 1.5 * d.hco3 + 8 : undefined;
  d.gap = d.metAcid && has(d.pco2) && !(d.ven && (d.shock || d.unsure)) ? d.pco2 - d.winters : undefined; // şokta venöz PCO₂ kompansasyonu göstermez
  d.compRR = d.metAcid && d.pco2 <= 40 && !d.hyx && d.gap <= 5; // takipne kompansasyondur
  d.co2risk = d.chron || d.respAcid; // SpO₂ hedefi %88–92
  d.work = !d.compRR && (P('distress') || c.RR >= 30);
  d.type = d.hyx && d.hyper ? 'mikst' : d.hyper ? 'tip2' : d.hyx ? 'tip1' : has(d.pf) && has(d.pco2) ? 'yok' : undefined;
  d.ag = has(c.Na) && has(c.Cl) && has(d.hco3) ? c.Na - c.Cl - d.hco3 : undefined;
  // Antropometri
  d.pbw = pbw(c.sex, c.h);
  d.bmi = has(c.h) && has(c.w) ? c.w / Math.pow(c.h / 100, 2) : undefined;
  // Skorlar
  const S = { HR: c.HR, pH: d.pH, GCS: c.GCS, pf: d.pf, RR: c.RR };
  d.copdScale = X('copd') && d.hyper;
  d.hacor = hacor(S);
  d.hacorCopd = hacorCopd(S);
  d.rox = rox(c.SpO2, d.fio2, c.RR);
  d.supported = ['CPAP', 'NIV', 'IMV', 'HFNO', 'BVM'].includes(c.dev);
  const so = sofa(c, d.pf, d.supported);
  d.sofa = so.v;
  d.sofaMiss = so.miss;
  if (has(d.hacor) && so.miss.length <= 1)
    d.hacorU = d.hacor + 0.5 * so.v + (X('pneumonia') ? 2.5 : 0) - (X('acpe') ? 4 : 0) + (X('ards') ? 3 : 0) + (X('immuno') ? 1.5 : 0) + (X('sepsis') && d.shock ? 2.5 : 0);
  return d;
}

// ---------------- karar ----------------
export const RANK = { ETT_NOW: 7, ETT: 6, NIV_ICU: 5, NIV: 4, HFNO: 3, WATCH: 2, O2: 1, NOTE: 0 };
const TUBE = RANK.ETT;
export const VERDICT = {
  ETT_NOW: { t: 'Entübasyon', s: 'Hemen. NIMV ile zaman kaybetme.', c: 'red' },
  ETT: { t: 'Entübasyon', s: 'NIMV uygun ya da yeterli değil. Hazırlığı tamamla, entübe et.', c: 'red' },
  NIV_ICU: { t: 'NIMV', s: 'Yüksek riskli deneme: yoğun bakım koşulu, entübasyon seti başucunda, 30 dakikada yeniden karar.', c: 'blue' },
  NIV: { t: 'NIMV', s: 'Şimdi başla, 1. saatte kan gazıyla yeniden karar ver.', c: 'blue' },
  PTX: { t: 'Önce göğsü boşalt', s: 'İğne dekompresyonu / göğüs tüpü, sonra hemen yeniden değerlendir. Pozitif basınç (NIMV veya entübasyon) pnömotoraksı tansiyona çevirebilir.', c: 'amber' },
  HFNO: { t: 'Yüksek akımlı O₂', s: 'Girilen verilerde entübasyon ölçütü yok. HFNO yoksa NIMV/CPAP dene; 1 saat içinde yeniden karar.', c: 'teal' },
  WATCH: { t: 'Henüz değil, çok yakın izle', s: 'Ölçüt dolmadı ama kötüleşme riski yüksek. Entübasyon seti başucunda, 20–30 dakikada yeniden karar.', c: 'amber' },
  O2: { t: 'NIMV ve entübasyon gerekmiyor', s: 'Hedefli O₂ ve yakın izlem. Kötüleşirse yeniden değerlendir.', c: 'slate' },
  HOLD: { t: 'Entübasyonu ertele', s: 'Önce nedeni düzelt; hava yolunu başında izle, set hazır dursun.', c: 'amber' },
  DNI: { t: 'NIMV (tavan tedavi)', s: 'Hasta entübasyon istemiyor. Konfor ve hedefler hasta/aile ile konuşulmalı.', c: 'blue' },
  DNI_HOLD: { t: 'Önce nedeni düzelt', s: 'Hasta entübasyon istemiyor, ama bu tablo hızla düzelebilir. Balon maskeyle destekle, nedeni tedavi et.', c: 'amber' },
  DNI_O2: { t: 'Entübasyonsuz destek', s: 'Hasta entübasyon istemiyor. HFNO, O₂ ve konfor odaklı bakım; hedefleri hasta/aile ile konuş.', c: 'slate' },
  TUBED: { t: 'Hasta entübe', s: 'Ventilatör başlangıç ayarı aşağıda.', c: 'red' },
  INS: { t: 'Karar için veri eksik', s: 'Aşağıdakileri tamamla. Eksik veriyle “gerek yok” denmez.', c: 'slate' },
  OUT: { t: 'Kapsam dışı', s: '18 yaş altında eşikler ve ventilatör ayarları farklıdır.', c: 'slate' },
};

// Hasta o desteği zaten alıyorsa “başla” yerine “sürdür”
const SUSTAIN = {
  NIV: 'Sürdür. 1–2 saatte bir kan gazıyla yeniden karar ver.',
  NIV_ICU: 'Sürdür ve iyileştir: yoğun bakım koşulu, entübasyon seti başucunda, 30 dakikada yeniden karar.',
  HFNO: 'Sürdür. ROX, solunum işi ve bilinci izle; başarısızlık ölçütü dolarsa bekleme.',
};

export function evaluate(c0) {
  const { c, warn } = clean(c0);
  const d = derive(c);
  const X = (k) => !!c.dx[k];
  const P = (k) => c.F[k] === 'present';
  const known = (k) => c.F[k] === 'present' || c.F[k] === 'absent';
  const R = []; // {lvl, cat, text, src}
  const first = []; // hangi yol seçilirse seçilsin önce yapılacaklar
  const add = (lvl, cat, text, src = ['KURAL']) => R.push({ lvl, cat, text, src });
  const pre = (t, src = ['KURAL']) => first.push({ t, src });

  // --- veri uyarıları ---
  if (d.hhBad) warn.push(`pH, PaCO₂ ve HCO₃ birbiriyle uyuşmuyor (hesaplanan HCO₃ ${fmt(d.hcoCalc, 1)}). Rakamlardan biri yanlış okunmuş olabilir.`);
  if (d.guessVen) warn.push('Kan gazı venöz görünüyor (oksijen değeri SpO₂ ile uyumsuz). PaO₂ kullanılmadı; türünü işaretle.');
  if (d.o2Bad) warn.push(`PaO₂ ${fmt(c.po2)} ile SpO₂ %${c.SpO2} uyuşmuyor: örnek venöz olabilir ya da rakam yanlış. PaO₂ kullanılmadı.`);
  if (d.spo2Bad) warn.push(`${c.cohb >= 10 ? 'COHb %' + fmt(c.cohb) : 'MetHb %' + fmt(c.methb)}: SpO₂ güvenilmez. SaO₂’yi ko-oksimetreyle izle.`);
  if (d.ven && has(c.pco2)) warn.push('Venöz gaz: pH ve PCO₂ yaklaşık arter karşılığına çevrildi. NIMV/entübasyon kararını arter kan gazıyla doğrula, tedaviyi bekletme.');
  if (X('preg')) warn.push('Gebelik: SpO₂ ≥%95 hedefle; normal PaCO₂ 28–32 mmHg’dir, 40 mmHg yorgunluk işaretidir. Aspirasyon riski yüksektir; kadın doğum ve anestezi ile birlikte karar ver.');

  const base = { version: VERSION, c, d, warn, first };
  if (has(c.age) && c.age < 18) return done('OUT');

  // --- ortak durumlar ---
  const tubed = c.dev === 'IMV';
  const onNIV = c.dev === 'NIV' || c.dev === 'CPAP';
  const onHF = c.dev === 'HFNO';
  const t = has(c.min) ? c.min : undefined; // desteğin süresi, dakika
  const gkl = c.GCS <= 8;
  const asth = X('asthma') && !X('copd');
  const injury = X('brain') || X('trauma') || X('rosc') || P('hernia');
  const hypo = c.glu < 60;
  // Hipoglisemi bilinci açıklar ama solunum yetmezliğini açıklamaz: ventilasyon bozuksa kararı ertelemez
  const breathes = !d.respAcid && !(c.SpO2 < 90) && !(c.RR < 8) && !P('tired');
  const revers = P('revers') || (hypo && breathes);

  // --- önce yapılacaklar ---
  if (hypo) pre(`Glukoz ${fmt(c.glu)} mg/dL: dekstrozu hemen ver${breathes && c.GCS < 15 ? '. Bilinç açılırsa entübasyon gerekmeyebilir' : ''}`);
  if (P('ptx')) pre('Pnömotoraks: pozitif basınçtan (NIMV veya entübasyon) önce dekompresyon / göğüs tüpü', ['BTS16']);
  if (X('anaph') && (P('airway') || P('distress') || d.shock)) pre('Anafilaksi: IM adrenalini hemen yap. ACE inhibitörü anjiyoödeminde yanıt beklenmez, hava yolunu geciktirme');
  if (c.SpO2 < 85 && !d.spo2Bad && !onNIV && !onHF && !tubed && !d.hiO2) pre(`SpO₂ %${c.SpO2}: ${d.chron && c.SpO2 >= 80 ? 'O₂’yi hemen artır (Venturi %35–40), %88–92’de tut' : 'rezervuarlı maskeyle O₂’yi hemen başlat'}`);
  if (X('pe') && d.shock) pre('Emboli ve şok: norepinefrin ve reperfüzyon kararını şimdi ver; entübasyon dolaşımı çökertebilir', ['MOS15']);
  if (d.spo2Bad) pre('Rezervuarlı maskeyle %100 O₂ ver; SpO₂’ye göre azaltma');
  if (X('tox') && !P('revers') && c.RR < 12 && c.GCS < 13) pre('Yavaş solunum ve düşük bilinç: opioid olabilir. Balon maskeyle solut, nalokson dene');
  if (tubed) return done('TUBED', { miss: tubeMiss() });

  // --- A · hava yolu ---
  if (P('arrest') || c.RR === 0) add('ETT_NOW', 'A', FIND.arrest.tr, ['BTS16', 'EAST12']);
  if (P('airway')) add('ETT_NOW', 'A', X('anaph') ? 'Anafilakside hava yolu tıkanma tehdidi: adrenaline dakikalar içinde yanıt yoksa ödem ilerlemeden entübe et' : 'Üst hava yolu tıkanma tehdidi: ödem ilerlemeden güvene al', X('anaph') ? ['KURAL'] : ['EAST12']);
  if (P('noprotect') && !revers) add('ETT_NOW', 'A', 'Hava yolunu koruyamıyor', ['ABI20']);
  if (P('tired') && !revers) add('ETT_NOW', 'V', 'Solunum durmak üzere', ['BTS16']);
  if (c.RR > 0 && c.RR < 8 && !P('tired') && !revers) add('ETT', 'V', `Bradipne: solunum ${c.RR}/dk`, ['BTS16', 'SFMU19']);

  // --- N · bilinç ---
  if (P('hernia')) add('ETT_NOW', 'N', 'Herniasyon / KİBAS bulgusu', ['ABI20']);
  if (P('seize')) add('ETT', 'N', 'Refrakter status epileptikus: anestezik infüzyon güvenli hava yolu gerektirir');
  let hold = null;
  const toxAsk = []; // zehirlenmede erteleme kararı için eksik olanlar
  if (gkl || (revers && (P('noprotect') || P('tired') || c.RR < 10)) || (P('revers') && d.respAcid && c.GCS < 13) || (hypo && breathes && c.GCS < 13)) {
    const g = c.GCS < 15 ? `GKS ${c.GCS}` : 'Solunum veya hava yolu baskılanmış';
    const bvm = c.SpO2 < 90 || c.RR < 10 || P('tired') || d.respAcid ? 'balon maskeyle solutarak ' : '';
    // NICO: SpO₂ <%90, solunum sıkıntısı, şok, nöbet, kusma, beyin hasarı, kardiyotrop ilaç / geniş QRS, tek antidotlu madde ve gebelik dışlandı
    const toxNo = [
      ...['vomit', 'seize', 'secret', 'noprotect', 'tired', 'distress', 'shockref', 'pressor', 'cardio', 'course'].filter(P).map((k) => FIND[k].tr),
      injury && 'beyin hasarı / travma', X('preg') && 'gebelik', d.spo2Bad && 'COHb / MetHb yüksek', d.pH < 7.3 && `pH ${fmt(d.pH, 2)}`, c.SBP < 90 && `SKB ${c.SBP}`,
      c.SpO2 < 90 && `SpO₂ %${c.SpO2}`, (d.fio2 > 0.4 || d.pf < 200) && 'yüksek O₂ gereksinimi', (c.RR < 10 || c.RR >= 30) && `solunum ${c.RR}/dk`,
    ].filter(Boolean);
    if (hypo && breathes && !X('trauma') && !X('rosc') && !P('hernia')) hold = { t: `${g}, ama glukoz ${fmt(c.glu)} mg/dL: önce dekstroz. ${P('dni') ? 'Bilinci 5–10 dakikada yeniden değerlendir' : gkl ? `5–10 dakikada bilinç açılmazsa ${X('brain') ? 'beklemeden ' : ''}entübe et` : '5–10 dakikada bilinç açılmazsa başka neden ara'}`, src: ['KURAL'] };
    else if (P('revers') && !injury && !P('vomit') && !P('seize') && !P('shockref')) hold = { t: `${g}, ama neden hızla düzeltilebilir: ${bvm}önce onu tedavi et (opioidde nalokson, hipoglisemide dekstroz, postiktalde kısa izlem)`, src: ['KURAL'] };
    else if (X('tox') && gkl && !toxNo.length) {
      for (const [k, n] of [['SpO2', 'SpO₂'], ['SBP', 'Tansiyon'], ['RR', 'Solunum sayısı']]) if (!has(c[k])) toxAsk.push({ k, t: n });
      for (const k of ['vomit', 'seize', 'secret', 'noprotect', 'distress', 'cardio']) if (!known(k)) toxAsk.push({ k: 'f:' + k, t: FIND[k].tr });
      if (!toxAsk.length) hold = { t: `Zehirlenmede ${g} tek başına entübasyon nedeni değil: nöbet, kusma, şok, solunum sıkıntısı, SpO₂ <%90 ve kardiyotrop ilaç / geniş QRS yoksa ertelemek daha iyi sonuç verdi`, src: ['NICO23'] };
    } else if (X('brain') || X('trauma')) add('ETT_NOW', 'N', `${g}: akut beyin hasarı / travmada entübasyon`, ['ABI20', 'EAST12']);
    else if (X('rosc')) add('ETT_NOW', 'N', `${g}: arrest sonrası koma`, ['ERC25']);
    else if (d.respAcid) {
      add('ETT', 'N', `${g} ve hiperkapni (PaCO₂ ${fmt(d.pco2)})`, ['BTS16']);
      if (X('copd') && !P('noprotect') && !P('vomit')) add('NOTE', 'N', 'KOAH’ta hiperkapnik koma: deneyimli ekip varsa entübasyona hazır halde kısa NIMV denemesi kabul edilebilir; düzelme yoksa bekleme', ['BTS16']);
    } else add('ETT', 'N', X('tox') ? `Zehirlenmede ${g} ve ${toxNo.map(low1).join(', ')}: erteleme koşulları sağlanmıyor` : `${g}: hava yolu koruması için`, X('tox') ? ['NICO23'] : ['ABI20']);
  }
  if (c.GCS > 8 && c.GCS < 13) {
    if (P('vomit') && !revers) add('ETT', 'A', `Aktif kusma / kanama ve GKS ${c.GCS}: aspirasyon riski, hava yolunu güvene al`);
    else if (X('brain') || X('trauma')) add('WATCH', 'N', `GKS ${c.GCS} (beyin hasarı / travma): sık GKS izlemi; ≤8’e düşerse, koruyucu refleks kaybolursa veya güvensiz nakil gerekiyorsa entübe et`, ['ABI20', 'EAST12']);
    else add('WATCH', 'N', `GKS ${c.GCS}: nedeni ara, hava yolunu sık değerlendir; ≤8’e düşerse veya öğürme/öksürük kaybolursa entübe et`);
  }
  if (P('bulbar') && !X('nmacute') && !X('nmd')) add('WATCH', 'A', `Yutamıyor${P('secret') ? ' ve sekresyonunu atamıyor' : ''}: aspirasyon riski. Ağızdan verme, aspiratör hazır; öksürük zayıflar veya SpO₂ düşerse entübe et`);
  if (X('brain') && P('uncoop') && !gkl) add('NOTE', 'N', 'Ağır ajitasyon BT ve bakımı engelliyorsa beyin hasarlı hastada entübasyon düşünülebilir', ['ABI20']);
  if (c.GCS < 15 && !has(c.glu)) add('NOTE', 'N', 'Glukoz girilmedi: bilinç değişikliğinde önce parmak ucu glukoza bak');

  // --- NIMV engelleri ---
  const hard = HARD.filter(P).map((k) => FIND[k].tr);
  if (gkl && !d.respAcid) hard.push(`GKS ${c.GCS}`);
  const soft = SOFT.filter(P).map((k) => FIND[k].tr);
  if (c.GCS > 8 && c.GCS < 13) soft.push(`GKS ${c.GCS}`);
  if (d.shock && !P('shockref')) soft.push(P('pressor') ? 'Vazopressör desteği' : `Hipotansiyon${has(c.SBP) ? ' (SKB ' + c.SBP + ')' : ''}`);
  if (X('preg')) soft.push('Gebelik');
  const nivBad = hard.length > 0;
  const noNiv = `NIMV uygulanamaz (${hard.join(', ')})`;
  const satTxt = [has(c.SpO2) && `SpO₂ %${c.SpO2}`, has(d.pf) && `P/F ${fmt(d.pf)}${d.pfEst ? ' (SpO₂’den)' : ''}`, has(c.RR) && `solunum ${c.RR}/dk`].filter(Boolean).join(', ');
  const vText = `pH ${fmt(d.pH, 2)}, PaCO₂ ${fmt(d.pco2)}${d.ven ? ' (venözden)' : ''}`;
  const satMin = d.chron ? 86 : 90; // yüksek FiO₂’ye rağmen bunun altı başarısızlık
  const failed = [];

  // --- NIMV / CPAP altındaki hasta ---
  if (onNIV) {
    const late = t >= 60;
    const dpH = has(c.pH0) && has(d.pH) ? Math.round((d.pH - c.pH0) * 100) / 100 : undefined;
    const better = dpH == null ? null : dpH >= 0.03;
    const worse = dpH <= -0.05 || (late && dpH <= -0.02);
    const weak = c.dev === 'CPAP' || c.ipap < 20; // basınç henüz yeterli değil
    const hc = !asth && (d.respAcid || (d.chron && d.hyper)); // hiperkapnik yol
    const major = ['secret', 'vomit', 'shockref', 'nomask'].filter(P).map((k) => ({ secret: 'atamadığı bol sekresyon', vomit: 'kusma / kanama', shockref: 'yanıtsız şok', nomask: 'maske uygulanamıyor / tolere edilmiyor' })[k]);
    if (late && d.pf < 100) major.push(`P/F ${fmt(d.pf)} (<100)`);
    const minor = [late && d.pf >= 100 && d.pf < 150 && `P/F ${fmt(d.pf)} (<150)`, c.RR > 35 && !d.compRR && `solunum ${c.RR}/dk (>35)`, late && P('distress') && 'solunum işi azalmadı', has(d.pH) && d.pH < 7.35 && !d.compRR && better !== true && `pH ${fmt(d.pH, 2)} (<7,35)`].filter(Boolean);
    if (major.length) failed.push([`NIMV altında: ${major.join(', ')}`, ['HAC22']]);
    else if (minor.length >= 3) failed.push([`NIMV altında birlikte: ${minor.join(', ')}`, ['HAC22']]);
    if (c.SpO2 < satMin && !d.spo2Bad && d.hiO2 && (t == null || t >= 15)) failed.push([`SpO₂ %${c.SpO2}, FiO₂ ${has(d.fio2) ? pct(d.fio2) : 'yüksek'} ile NIMV altında düzelmiyor`, ['HAC22']]);

    if (!d.respAcid && c.GCS > 8 && c.GCS < 11) failed.push([`NIMV altında bilinç bozuk (GKS ${c.GCS})`, ['HAC17', 'HAC22']]);
    if (X('nmacute') && (d.hyper || c.fvc < 20 || P('bulbar'))) failed.push(['GBS / miyastenik krizde NIMV’ye rağmen solunum yetmezliği: planlı entübasyon', ['LAWN']]);
    else if (asth) {
      const bad = [d.pH < 7.25 && `pH ${fmt(d.pH, 2)}`, c.GCS < 15 && `GKS ${c.GCS}`, d.respAcid && better === false && 'pH düzelmiyor', c.RR >= 30 && P('distress') && 'solunum işi azalmadı'].filter(Boolean);
      if (t >= 30 && bad.length) failed.push([`Astımda 30 dakikalık NIMV denemesi sonuçsuz: ${bad.join(', ')}`, ['SFMU19']]);
      else add('NIV_ICU', 'V', t >= 30 ? 'Astımda NIMV’ye yanıt var: sürdür, bronkodilatörü kesme, 30 dakikada bir yeniden karar' : `Astımda NIMV denemesi en çok 30 dakika${bad.length ? `; şu an ${bad.join(', ')}` : ''}. Düzelme yoksa entübe et`, ['SFMU19', 'ATS26']);
    } else if (hc) {
      const press = `${has(c.ipap) ? `IPAP yalnız ${fmt(c.ipap)}` : 'basınç yetersiz'}: başarısız demeden önce IPAP’ı 20–30’a çıkar, 30 dakikada gaz tekrarla`;
      const room = weak && !(c.GCS < 13) && !(c.RR > 35); // basıncı artırmak için zaman var
      if (c.dev === 'CPAP' && d.respAcid) add(d.pH < 7.25 || soft.length ? 'NIV_ICU' : 'NIV', 'V', `CPAP hiperkapniyi düzeltmez (${vText}): BiPAP’a geç`, ['BTS16']);
      else if (d.pH < 7.15 && late) failed.push([`NIMV’ye rağmen pH ${fmt(d.pH, 2)} (<7,15)`, ['BTS16']]);
      else if (worse && d.pH < 7.3) {
        const sign = c.RR >= 30 || c.GCS < 15 || P('distress') || d.hacorCopd > 5;
        if (room && d.pH >= 7.2) add('NIV_ICU', 'V', `pH düşüyor (${fmt(c.pH0, 2)} → ${fmt(d.pH, 2)}), ${press}`, ['BTS16']);
        else if (d.pH >= 7.25 && !sign && dpH > -0.05) add('NIV_ICU', 'V', `pH düşüyor (${fmt(c.pH0, 2)} → ${fmt(d.pH, 2)}): maske kaçağını, basıncı, FiO₂’yi ve eşlik eden nedeni gözden geçir; 30 dakikada gaz tekrarla`, ['BTS16']);
        else failed.push([`NIMV’ye rağmen pH düşüyor: ${fmt(c.pH0, 2)} → ${fmt(d.pH, 2)}`, ['BTS16']]);
      } else if (late && d.pH < 7.25 && better !== true) {
        if (room && t < 120) add('NIV_ICU', 'V', `pH ${fmt(d.pH, 2)}, ${press}`, ['BTS16']);
        else failed.push([`${t >= 120 ? Math.round(t / 60) + ' saat' : '1 saat'} NIMV’ye rağmen pH ${fmt(d.pH, 2)} (<7,25)`, ['BTS16', 'MOS24']]);
      } else if (t >= 240 && d.pH <= 7.3 && better === false && !weak) failed.push([`4 saatte pH düzelmedi (${fmt(d.pH, 2)})`, ['BTS16']]);
      else if (late && d.respAcid && c.GCS < 13 && better !== true) failed.push([`1 saat NIMV’ye rağmen GKS ${c.GCS} ve pH ${fmt(d.pH, 2)}`, ['HAC19', 'BTS16']]);
      else if (late && X('copd') && d.hacorCopd > 5 && better !== true) add('NIV_ICU', 'V', `HACOR-KOAH ${d.hacorCopd} (>5): başarısızlık olasılığı artmış; basıncı iyileştir, 30 dakikada yeniden bak`, ['HAC19']);
      else if (d.respAcid) add(d.pH < 7.25 || (better === false && d.pH < 7.3) || t == null ? 'NIV_ICU' : 'NIV', 'V', better ? `NIMV’ye yanıt var: pH ${fmt(c.pH0, 2)} → ${fmt(d.pH, 2)}. Sürdür` : `Hiperkapnik asidoz sürüyor (${vText}): ${weak ? 'IPAP’ı 20–30’a doğru yükselt, ' : ''}sürdür`, ['BTS16']);
      else add('NIV', 'V', 'Asidoz düzelmiş: NIMV’yi aralıklı sürdür, yavaş azalt', ['BTS16']);
    } else {
      if (late && d.hacor > 5 && !X('acpe')) failed.push([`1. saatte HACOR ${d.hacor} (>5): erken entübasyon daha düşük mortaliteyle ilişkili`, ['HAC17']]);
      if (late && X('acpe') && (d.shock || c.GCS < 13 || (c.RR > 35 && P('distress')))) failed.push(['Akciğer ödeminde 1 saatlik NIMV’ye rağmen ' + (d.shock ? 'şok' : c.GCS < 13 ? 'bilinç bozuluyor' : 'yorgunluk sürüyor'), ['MOS24', 'ESC26']]);
      if (late && d.pbw && c.vte / d.pbw > 9.5 && d.pf <= 200) add('NIV_ICU', 'O', `Ekshale tidal hacim ${fmt(c.vte / d.pbw, 1)} mL/kg (>9,5): NIMV’nin başarısız olma olasılığı yüksek`, ['CAR16']);
      const risky = d.pf < 150 || c.RR > 30 || d.shock || c.GCS < 13;
      if (!failed.length) add(risky ? 'NIV_ICU' : 'NIV', 'O', late ? `NIMV sürüyor (${satTxt}): başarısızlık ölçütü dolmadı` : 'NIMV yeni başladı: 1. saatte yeniden değerlendir', ['HAC22']);
    }
    for (const [x, s] of failed) add('ETT', 'V', x, s);
  }

  // --- HFNO altındaki hasta ---
  if (onHF) {
    const late = t >= 60;
    if (c.GCS < 13 && !gkl) failed.push([`HFNO altında bilinç bozuk (GKS ${c.GCS})`, ['MOS24']]);
    if (d.shock && d.pf < 150) failed.push([`HFNO altında şok ve P/F ${fmt(d.pf)}`, ['MOS24', 'HAC22']]);
    if (c.SpO2 < satMin && !d.spo2Bad && d.fio2 >= 0.6 && (t == null || t >= 30 || (c.SpO2 < 85 && d.fio2 >= 0.8))) failed.push([`HFNO altında SpO₂ %${c.SpO2}, FiO₂ ${pct(d.fio2)}`, ['MOS24']]);
    const cut = t >= 720 ? 3.85 : t >= 360 ? 3.47 : t >= 120 ? 2.85 : null;
    if (cut && d.rox < cut) failed.push([`ROX ${fmt(d.rox, 2)} (<${fmt(cut, 2)}): HFNO başarısız`, ['ROX19']]);
    if (P('distress') && !d.compRR && ((late && c.RR > 35) || c.RR > 40)) failed.push([`HFNO’ya rağmen solunum ${c.RR}/dk ve solunum işi yüksek`, ['MOS24']]);
    // KOAH ve akciğer ödeminde HFNO yetmezse önce NIMV denenir
    const nivNext = !nivBad && !(c.GCS < 9) && !P('shockref') && (X('acpe') || (d.respAcid && d.chron));
    if (failed.length && !nivNext) add('NOTE', 'O', 'HFNO başarısızsa NIMV’ye geçip beklemek yerine entübasyon düşünülmeli (KOAH ve akciğer ödemi hariç)', ['MOS24']);
    for (const [x, s] of failed) add(nivNext ? 'NIV_ICU' : 'ETT', 'O', nivNext ? x + ': NIMV’ye geç' : x, s);
    if (!failed.length && !d.respAcid) add('HFNO', 'O', d.rox >= 4.88 ? `HFNO’ya yanıt iyi: ROX ${fmt(d.rox, 1)} (≥4,88)` : 'HFNO sürüyor: başarısızlık ölçütü dolmadı', ['ROX19']);
  }

  // --- V · hiperkapnik asidoz (NIMV’de değilken): önce entübasyon gerektirenler ---
  const deepO = d.pf < 100 || (d.hiO2 && d.lowSat && !d.spo2Bad);
  if (d.respAcid && !onNIV) {
    const sev = d.pH < 7.25;
    const sick = c.GCS < 13 && !P('revers');
    if (hold && P('revers') && !d.shock) add('NOTE', 'V', `Hiperkapni (${vText}) bu nedene bağlı olabilir: tedaviden 15–30 dakika sonra gazı tekrarla, düzelmediyse entübasyon / NIMV kararını yeniden ver`);
    else if (X('nmacute')) add('ETT', 'V', `GBS / miyastenik krizde hiperkapni (${vText}): geç bulgudur, planlı entübasyon`, ['LAWN']);
    else if (X('nmd') && P('bulbar')) add('ETT', 'V', `Bulber tutulum ve hiperkapni (${vText}): NIMV çoğu kez başarısız`, ['BTS16']);
    else if (asth && (c.GCS < 15 || d.pH < 7.2)) add('ETT', 'V', `Ağır astımda ${vText}${c.GCS < 15 ? ', GKS ' + c.GCS : ''}: tedavi başarısız, tükenme`, ['SFMU19']);
    else if (d.metAcid && d.pH < 7.2 && (d.shock || sick || (c.lac >= 4 && d.hco3 < 15 && !X('acpe') && !X('copd'))))
      add('ETT', 'V', `Karma asidoz (${vText}, HCO₃ ${fmt(d.hco3)}) ve ${d.shock ? 'şok' : sick ? 'bilinç bozukluğu' : 'laktat ' + fmt(c.lac, 1)}: solunum kompanse edemiyor`, ['MOS15']);
    else if (d.shock && d.pH < 7.2) add('ETT', 'V', `Ağır hiperkapnik asidoz (${vText}) ve şok: NIMV güvenli değil`, ['BTS16', 'HAC22']);
    else if (d.pH < 7.15 && sick && !X('copd') && !X('ohs')) add('ETT', 'V', `Ağır hiperkapnik asidoz (${vText}) ve GKS ${c.GCS}: KOAH dışında bu tabloda NIMV’ye güvenme`, ['BTS16', 'HAC22']);
    else if (nivBad && (sev || deepO || sick || d.shock)) add('ETT', 'V', `Hiperkapnik asidoz (${vText})${deepO ? ', ağır hipoksemi' : ''}, ${noNiv}`, ['BTS16']);
    else if (nivBad && asth) add('WATCH', 'V', `Astımda hiperkapni (${vText}) tükenme işaretidir ve ${noNiv}: medikal tedaviyi en üste çıkar, 20–30 dakikada düzelmezse entübe et`, ['SFMU19']);
    else if (nivBad) add('HFNO', 'V', `Hiperkapni (${vText}), ${noNiv}: HFNO 30–40 L/dk ile çok yakın izle, pH <7,25 olursa entübe et`, ['ATS26']);
    else if (asth) {
      add('NIV_ICU', 'V', `Astımda hiperkapni (${vText}) tükenme işaretidir: medikal tedaviyi en üste çıkar, en çok 30 dakikalık NIMV denemesi`, ['ATS26', 'ABB26']);
      add('NOTE', 'V', 'Astımda NIMV için kılavuzlar ayrışıyor: BTS/ICS 2016 önermiyor, SFMU/SRLF 2019 öneri veremiyor. ATS 2026 hiperkapnik yetmezlikte NIMV öneriyor; 2026 kohortunda NIMV alanlarda entübasyon daha az', ['BTS16', 'SFMU19', 'ATS26', 'ABB26']);
    } else if (soft.length >= 2 && sev && !(X('acpe') && !d.shock)) add('ETT', 'V', `${vText} ve NIMV’yi zorlaştıran birden çok sorun: ${soft.join(', ')}`);
    else {
      const risk = [];
      if (sev) risk.push(d.pH < 7.15 ? 'pH <7,15 (başarısızlık olasılığı çok yüksek; ekip hazır değilse doğrudan entübe et)' : 'pH <7,25');
      if (soft.length) risk.push(...soft);
      if (d.pf < 150) risk.push(`P/F ${fmt(d.pf)}`);
      add(risk.length ? 'NIV_ICU' : 'NIV', 'V', `Hiperkapnik solunum asidozu: ${vText}${risk.length ? '. Riski artıran: ' + risk.join(', ') : ''}`, X('acpe') ? ['ATS26', 'ESC26'] : ['ATS26', 'ERS17', 'BTS16']);
    }
  }
  // Kompanse hiperkapni
  if (d.hyper && !d.respAcid && !onNIV && has(d.pH)) {
    const gate = `Hiperkapni (PaCO₂ ${fmt(d.pco2)}) ve ${noNiv}`;
    const slow = X('nmd') || X('cwd');
    if (X('nmacute')) add(d.pco2 >= 48 || c.fvc < 20 || P('bulbar') || P('distress') ? 'ETT' : 'WATCH', 'V', `GBS / miyastenik krizde PaCO₂ ${fmt(d.pco2)}: geç bulgudur, ${d.pco2 >= 48 || c.fvc < 20 || P('bulbar') || P('distress') ? 'planlı entübasyon' : 'saatler içinde kötüleşebilir; yoğun bakım ve sık FVC'}`, ['LAWN']);
    else if (nivBad && c.GCS < 13 && (slow || X('ohs'))) add('ETT', 'V', `${gate}, GKS ${c.GCS}`, ['BTS16']);
    else if (nivBad && (slow || (X('ohs') && c.GCS < 15))) add('WATCH', 'V', `${gate}: engel kalkınca NIMV’ye başla; pH ≤7,35 olursa veya bilinç bozulursa entübasyon kararı ver`, ['BTS16']);
    else if (slow && ((X('nmd') && d.pco2 >= 50) || c.RR > 20 || P('distress') || P('secret') || c.GCS < 15 || c.SpO2 < 88 || d.pco2 >= 60)) add(P('bulbar') ? 'NIV_ICU' : 'NIV', 'V', `Nöromüsküler / göğüs duvarı hastasında hiperkapni (PaCO₂ ${fmt(d.pco2)}): asidozu bekleme${P('bulbar') ? '. Bulber tutulumda NIMV sık başarısız olur; entübasyon ve hedefleri şimdiden konuş' : ''}`, ['BTS16']);
    else if (X('ohs') && c.GCS < 15) add('NIV', 'V', `Obezite-hipoventilasyonda hiperkapni ve uykuya eğilim (GKS ${c.GCS})`, ['BTS16']);
    else if (d.chron) add('NOTE', 'V', `Hiperkapni kompanse (pH ${fmt(d.pH, 2)}): NIMV gerekmez; O₂’yi %88–92 hedefle, 30–60 dakikada gaz tekrarla`, ['ERS17']);
    else add('NOTE', 'V', `PaCO₂ ${fmt(d.pco2)}, pH normal: 30–60 dakikada gazı tekrarla, artıyorsa yorulma işaretidir`);
  }
  const askArt = d.unsure && !onNIV && (c.RR >= 20 || P('distress') || c.GCS < 15 || !(d.fio2 <= 0.21) || c.SpO2 < 94 || d.shock || d.chron || X('nmacute') || asth);
  if (askArt) add('NOTE', 'V', `Venöz PCO₂ ${fmt(c.pco2)} tek başına hiperkapni kanıtı değil${d.shock ? ' (şokta arter–ven farkı açılır)' : ''}: NIMV kararından önce arter gazı al`, ['VBG']);
  // Kronik nöromüsküler / göğüs duvarı: PaCO₂ yükselmeden
  if ((X('nmd') || X('cwd')) && !onNIV && !d.hyper && c.RR > 20 && (c.fvc < 15 || P('distress')))
    add(nivBad ? 'WATCH' : 'NIV', 'V', `Nöromüsküler / göğüs duvarı hastasında ${c.fvc < 15 ? `FVC ${fmt(c.fvc)} mL/kg ve ` : ''}solunum ${c.RR}/dk: PaCO₂ normal olsa da ${nivBad ? 'kötüleşebilir; ' + noNiv : 'NIMV düşün'}`, ['BTS16']);
  // Metabolik asidoz
  if (!d.respAcid && d.metAcid && d.pH < 7.2 && d.gap > 8 && !onNIV) {
    const txt = `Metabolik asidozda PaCO₂ ${fmt(d.pco2)}, beklenen ${fmt(d.winters)}: solunum kompanse edemiyor`;
    if (d.shock || c.GCS < 13) add('ETT', 'V', txt + (d.shock ? ', şok var' : ', bilinç bozuk'), ['MOS15']);
    else add(nivBad ? 'ETT' : 'NIV_ICU', 'V', txt + (nivBad ? '; NIMV uygulanamaz' : '. Kısa NIMV desteği ver, nedeni hızla düzelt'), ['MOS15']);
  } else if (d.metSevere && d.gap > 5 && !d.hyper) add('WATCH', 'V', `Kompansasyon sınırda (PaCO₂ ${fmt(d.pco2)}, beklenen ${fmt(d.winters)}): yorulma başlıyor olabilir. Nedeni hızla düzelt, 20–30 dakikada gaz tekrarla; entübasyon gerekirse apneyi en aza indir`, ['MOS15']);
  else if (d.metSevere && !d.hyper) add('WATCH', 'V', `Hızlı solunum metabolik asidozu kompanse ediyor (PaCO₂ ${fmt(d.pco2)}, beklenen ${fmt(d.winters)}). Takipne tek başına entübasyon nedeni değil; mümkünse entübasyondan kaçın`, ['MOS15']);
  // Astımda “normal” PaCO₂
  if (asth && !d.respAcid && !onNIV) {
    const nml = X('preg') ? 35 : 40; // gebede normal PaCO₂ 28–32
    if (c.GCS < 14 || (c.GCS < 15 && d.pco2 >= nml)) add('ETT', 'N', `Ağır astım atağında bilinç bozuldu (GKS ${c.GCS})`, ['SFMU19']);
    else if (d.pco2 >= nml && (P('distress') || c.RR >= 25)) add('WATCH', 'V', `Atak sırasında PaCO₂ ${fmt(d.pco2)}: “normal” değer yorulma işaretidir, 20–30 dakikada gaz tekrarla`, ['SFMU19']);
  }
  // Akut nöromüsküler
  if (X('nmacute') && !onNIV) {
    if (P('bulbar') && (c.fvc < 20 || d.hyper || P('secret'))) add('ETT', 'A', 'GBS / miyastenik krizde bulber tutulum ve solunum kası zayıflığı: planlı entübasyon', ['LAWN']);
    else if (c.fvc < 15) add('ETT', 'V', `FVC ${fmt(c.fvc)} mL/kg (<15): planlı entübasyon`);
    else if (c.fvc < 20) add('WATCH', 'V', `FVC ${fmt(c.fvc)} mL/kg (<20): yoğun bakım, sık FVC, planlı entübasyona hazırlan`, ['LAWN']);
    else if (P('bulbar')) add('WATCH', 'A', 'GBS / miyastenik krizde yutamıyor: aspirasyon riski. Ağızdan verme, 4 saatte bir FVC ölç', ['LAWN']);
    else if (!has(c.fvc)) add('WATCH', 'V', 'GBS / miyastenik krizde kan gazı geç bozulur: FVC ve inspiratuvar basınç ölç (FVC <20 mL/kg riskli)', ['LAWN']);
    else add('NOTE', 'V', 'GBS / miyastenik kriz: FVC’yi 4–6 saatte bir ölç; <20 mL/kg’a düşer veya %30 azalırsa yeniden karar', ['LAWN']);
  }

  // --- O · akciğer ödemi ve hipoksemi ---
  if (X('acpe') && !onNIV && !d.respAcid && (c.RR > 25 || c.SpO2 < 90 || P('distress') || d.pf < 200)) {
    if (c.GCS > 8 && (c.GCS < 11 || (c.GCS < 13 && deepO)) && !d.shock) add('ETT', 'O', `Akciğer ödemi (${satTxt}) ve hiperkapniyle açıklanmayan GKS ${c.GCS}: NIMV güvenli değil`, ['MOS24', 'ESC26']);
    else if (P('shockref') || c.SBP < 80 || (d.shock && c.GCS < 13)) add('ETT', 'O', `Akciğer ödemi ve kardiyojenik şok (${satTxt}${has(c.SBP) ? ', SKB ' + c.SBP : ''}): vazopressörü başlat, NIMV’ye güvenme`, ['MOS24', 'ESC26']);
    else if (nivBad) add(d.pf < 150 || deepO ? 'ETT' : 'HFNO', 'O', `Akciğer ödemi (${satTxt}), ${noNiv}`, ['ESC26']);
    else add(d.shock || soft.length ? 'NIV_ICU' : 'NIV', 'O', `Kardiyojenik akciğer ödeminde solunum sıkıntısı (${satTxt})${d.shock ? '. Hipotansiyon var: düşük basınçla başla, TA’yı yakından izle' : ''}`, ['ESC26', 'ERS17']);
  }
  const onO2 = d.fio2 > 0.21;
  const satLow = c.SpO2 < (X('preg') ? 95 : d.co2risk ? 88 : 92);
  if (d.chron && onO2 && c.SpO2 > 94 && !d.spo2Bad && !injury && !X('preg')) add('NOTE', 'O', `SpO₂ %${c.SpO2}: O₂ fazla. %88–92’ye indir, fazlası CO₂ birikimini artırır`, ['BTS16']);
  const newSupport = !onNIV && !onHF && !X('acpe');
  const tachy = c.RR >= 25 && !d.compRR;
  // Kronik CO₂ hastasında ve yalnız astımda düşük P/F tek başına yetmez: SpO₂ hedefin altında ve solunum işi artmış olmalı
  const lung = X('pneumonia') || X('ards');
  const hypoxBad = (d.chron && !(lung && !d.hyper)) || (asth && !X('pneumonia')) ? satLow && d.pf <= 200 && d.work : d.pf <= 200 || c.SpO2 < 80 || (d.pf <= 300 && (d.work || (tachy && satLow))) || (c.SpO2 < 90 && tachy);
  const satFail = satLow && onO2 && (d.hiO2 || d.fio2 >= 0.4);
  const hidden = !d.chron && !has(d.pf) && d.fio2 >= 0.4 && c.SpO2 >= 97 && d.work; // SpO₂ iyi görünüyor ama FiO₂ yüksek
  const bad = [d.shock && 'şok', c.GCS < 13 && `GKS ${c.GCS}`, c.RR > 40 && !d.compRR && `solunum ${c.RR}/dk`, P('course') && 'hızlı kötüleşme / riskli nakil'].filter(Boolean);
  const dim = c.GCS > 8 && !P('revers') && ((c.GCS < 11 && d.pf <= 200) || (c.GCS < 13 && (d.pf < 150 || (d.shock && d.hyx)))); // hipoksemi + bilinç bozukluğu
  if (newSupport && d.respAcid && ((deepO && bad.length) || (d.pf < 150 && d.shock))) add('ETT', 'O', `Ağır hipoksemi (${satTxt}) ve ${bad.join(', ')}`, ['HAC22', 'MOS24']);
  else if (newSupport && !d.respAcid && dim) add('ETT', 'O', `Hipoksemi (${satTxt}) ve ${bad.join(', ')}: noninvaziv destek güvenli değil`, ['HAC17', 'HAC22']);
  else if (newSupport && !d.respAcid && (hypoxBad || satFail)) {
    if (c.dev === 'RA' && !(c.SpO2 < 85) && !(c.RR > 30) && !P('distress')) add('O2', 'O', `Oda havasında hipoksemi (${satTxt}): önce nazal/maske O₂ başlat; 15 dakikada SpO₂ <%92 veya solunum ≥25/dk ise HFNO’ya geç`, ['MOS24']);
    else if (X('pe') && (d.shock || deepO) && !(c.GCS < 13)) add('HFNO', 'O', `Emboli / sağ kalp yetmezliği ve hipoksemi (${satTxt}): entübasyon son seçenek. Önce HFNO; pozitif basınç dolaşımı çökertebilir`, ['MOS15']);
    else if (asth && deepO) add('ETT', 'O', `Astımda yüksek O₂’ye rağmen ağır hipoksemi (${satTxt}): yaşamı tehdit eden atak`, ['SFMU19']);
    else if (d.hiO2 && c.SpO2 < 80 && !d.spo2Bad) add('ETT', 'O', `Yüksek O₂’ye rağmen SpO₂ %${c.SpO2}: HFNO/NIMV yalnız ön-oksijenasyon için`, ['MOS24']);
    else if (deepO && bad.length) add('ETT', 'O', `Ağır hipoksemi (${satTxt}) ve ${bad.join(', ')}`, ['HAC22', 'MOS24']);
    else if (d.pf < 150 && d.shock) add('ETT', 'O', `Hipoksemi (${satTxt}) ve şok`, ['HAC22', 'MOS24']);
    else if ((X('trauma') || X('chest')) && d.hiO2 && c.SpO2 <= 90) add('ETT', 'O', `Travmada O₂’ye rağmen SpO₂ %${c.SpO2}`, ['EAST12']);
    else {
      add('HFNO', 'O', `Akut hipoksemik solunum yetmezliği (${satTxt})`, X('chest') ? ['ATS26', 'ERS17'] : ['ATS26', 'ESICM23']);
      if (P('vomit')) add('NOTE', 'A', 'Masif hemoptizi veya süren kusmada HFNO ile oyalanma: hava yolu kan ya da mide içeriğiyle doluyorsa geniş çaplı tüple entübe et; hemoptizide kanayan tarafı alta al');
      if (c.dev === 'RA' && !(c.SpO2 < 85)) add('NOTE', 'O', 'Henüz O₂ almıyor: HFNO hazırlanırken rezervuarlı maskeyle başlat');
      if (d.shock) add('NOTE', 'C', 'Şok ve hipoksemi birlikte: noninvaziv destek sık başarısız olur. Bilinç, solunum işi veya laktat kötüleşirse bekleme', ['HAC22', 'MOS24']);
      if (deepO) add('NOTE', 'O', 'Çok ağır hipoksemi: entübasyon hazırlığını şimdi yap, 30–60 dakikada belirgin düzelme yoksa entübe et', ['MOS24']);
    }
  } else if (newSupport && !d.respAcid && hidden) add('HFNO', 'O', `SpO₂ %${c.SpO2} yüksek FiO₂ (${pct(d.fio2)}) ile sağlanıyor ve solunum işi belirgin: gerçek P/F bilinmiyor, arter PaO₂ al`, ['ATS26']);
  else if (newSupport && !d.respAcid && satLow) add('O2', 'O', c.dev === 'RA' ? `Oda havasında SpO₂ %${c.SpO2}: önce nazal/maske O₂ başlat, 15 dakikada yeniden değerlendir` : `SpO₂ %${c.SpO2} hedefin altında: O₂’yi hedefe göre artır`);
  if (X('pe') && d.hyx && !d.shock) add('NOTE', 'C', 'Sağ kalp yetmezliğinde pozitif basınç çökmeye yol açabilir: mümkünse entübasyondan kaçın, HFNO tercih et', ['MOS15']);

  // --- C · dolaşım ve gidiş ---
  if (P('shockref') && X('pe') && !(c.GCS < 13) && !d.hyper) add('HFNO', 'C', 'Emboli ve yanıtsız şok: entübasyon dolaşımı çökertebilir, son seçenek. HFNO ile oksijenle, reperfüzyonu geciktirme', ['MOS15']);
  else if (P('shockref') && (d.hyx || d.hyper || c.GCS < 13 || P('distress'))) add('ETT', 'C', 'Yanıtsız şok ve solunum / bilinç bozukluğu: NIMV uygun değil', ['HAC22']);
  else if (d.shock && !gkl) add('WATCH', 'C', d.hyx || d.hyper || d.work ? 'Şok ve solunum bozukluğu birlikte: resüsitasyonu başlat, yanıt yoksa entübasyon eşiğini düşür' : 'Şok tek başına entübasyon nedeni değil: önce resüsitasyon');
  if (X('burn') && !P('airway')) add('WATCH', 'A', 'Orta-ağır yüz veya ağız içi yanığı, endoskopide hava yolu hasarı ya da ≥%40 yanık varsa erken entübe et', ['EAST12']);
  if (P('course') && !R.some((r) => RANK[r.lvl] >= TUBE)) add('WATCH', 'N', 'Riskli nakil / hızlı kötüleşme bekleniyor: entübasyon eşiğini düşür, nakilden önce karar ver');
  // Güvenlik ağı: hiçbir kural çalışmadıysa ama tablo hafif değilse “gerekmiyor” deme
  if (!R.some((r) => RANK[r.lvl] >= RANK.WATCH)) {
    const w = [c.RR >= 30 && !d.compRR && `solunum ${c.RR}/dk`, P('distress') && 'belirgin solunum işi', P('secret') && 'atamadığı bol sekresyon', d.pH < 7.25 && `pH ${fmt(d.pH, 2)}`, satLow && d.fio2 >= 0.4 && `O₂’ye rağmen SpO₂ %${c.SpO2}`, d.hyper && !d.chron && d.pco2 >= 50 && `PaCO₂ ${fmt(d.pco2)}`, c.lac >= 4 && `laktat ${fmt(c.lac, 1)}`, c.cohb >= 25 && `COHb %${fmt(c.cohb)}`].filter(Boolean);
    if (w.length) add('WATCH', 'V', `Entübasyon veya NIMV ölçütü dolmadı ama hafif bir tablo değil: ${w.join(', ')}`);
  }

  // --- eksikler ---
  const miss = [];
  const need = (k, txt) => miss.some((m) => m.k === k) || miss.push({ k, t: txt });
  if (!has(c.age)) need('age', 'Yaş (yalnız erişkin)');
  if (!has(c.SpO2)) need('SpO2', 'SpO₂');
  if (!has(c.RR)) need('RR', 'Solunum sayısı');
  if (!has(c.GCS)) need('GCS', 'GKS');
  if (!has(c.SBP)) need('SBP', 'Tansiyon');
  supportMiss(need);
  if ((onNIV || onHF) && t == null) need('min', 'Desteğin süresi (dk)');
  gasMiss(need);
  if (askArt) need('sample', 'Arter kan gazı (venöz PCO₂ sınırda)');
  if (hidden) need('po2', 'Arter PaO₂');
  for (const m of toxAsk) need(m.k, m.t);
  for (const k of CORE) if (!known(k)) need('f:' + k, FIND[k].tr);

  // --- sonuç ---
  let lvl = R.reduce((a, r) => (RANK[r.lvl] > RANK[a] ? r.lvl : a), 'NOTE');
  if (hold && RANK[lvl] < TUBE) lvl = 'HOLD';
  else if (toxAsk.length && RANK[lvl] < TUBE) {
    lvl = 'INS';
    add('INS', 'N', `Zehirlenmede GKS ${c.GCS}: entübe etmek mi ertelemek mi, eksik bilgilere bağlı. Bu sırada hava yolunu başında izle, set hazır dursun`, ['NICO23']);
  }
  if (lvl === 'NOTE' || lvl === 'O2') lvl = miss.length ? 'INS' : 'O2';
  // Destek altındaki hastada “sürdür” demek de veri ister
  if ((onNIV || onHF) && !failed.length && ['NIV', 'NIV_ICU', 'HFNO'].includes(lvl) && ['SpO2', 'RR', 'GCS', ...(onNIV ? ['pH', 'pco2'] : ['fio2'])].some((k) => !has(c[k]))) {
    lvl = 'INS';
    add('INS', 'V', `${onNIV ? 'NIMV' : 'HFNO'} altında: sürdürme veya entübasyon kararı için şimdiki değerler gerekli. Bu sırada desteği kesme`);
  }
  // “Henüz değil” de bir hükümdür: temel bulgular bilinmiyorsa verilmez, gerekçesi yine gösterilir
  if (lvl === 'WATCH' && miss.some((m) => ['SpO2', 'RR', 'GCS'].includes(m.k) || CORE.some((k) => m.k === 'f:' + k))) {
    lvl = 'INS';
    for (const r of R) if (r.lvl === 'WATCH') r.lvl = 'INS';
  }
  if (P('dni') && hold) lvl = 'DNI_HOLD';
  else if (P('dni') && R.some((r) => RANK[r.lvl] >= RANK.WATCH)) {
    const nivHelps = R.some((r) => ['V', 'O'].includes(r.cat) && RANK[r.lvl] >= RANK.NIV) && (d.respAcid || onNIV || X('acpe') || X('nmd') || X('cwd') || (X('ohs') && d.hyper));
    lvl = nivHelps && !nivBad && !P('seize') && !P('secret') && (!gkl || X('copd')) ? 'DNI' : 'DNI_O2';
  }
  // Pnömotoraks: hava yolu acil değilse önce boşalt, sonra aynı değerlendirme
  let then = null;
  if (P('ptx') && ['ETT', 'NIV_ICU', 'NIV', 'HFNO', 'WATCH'].includes(lvl) && !(gkl && injury)) {
    then = lvl;
    lvl = 'PTX';
  }
  const running = (onNIV && c.dev === 'NIV' && ['NIV', 'NIV_ICU'].includes(lvl)) || (onHF && lvl === 'HFNO');
  return done(lvl, { hold, hard, soft, miss, then, running, failed: failed.length > 0 });

  function supportMiss(need) {
    const low = ['NC', 'SM', 'NRB', 'BVM'].includes(c.dev);
    if (!c.dev) need('dev', 'Aldığı O₂ / solunum desteği');
    else if (!has(d.fio2)) need(low ? 'flow' : 'fio2', low ? 'O₂ akımı (L/dk)' : 'FiO₂');
  }
  function gasMiss(need) {
    if (!has(c.pH) || !has(c.pco2)) need(!has(c.pH) ? 'pH' : 'pco2', 'Kan gazı (pH, PaCO₂)');
    else if (!c.sample) need('sample', 'Kan gazı arter mi, ven mi?');
  }
  function tubeMiss() {
    const m = [];
    const need = (k, txt) => m.push({ k, t: txt });
    supportMiss(need);
    gasMiss(need);
    if (!has(c.po2)) need('po2', 'PaO₂');
    return m;
  }

  function done(level, x = {}) {
    const verify = [];
    const rk = x.then || level; // gerekçe ve ayarlar asıl öneriye göre
    if (['NIV', 'NIV_ICU', 'HFNO', 'DNI'].includes(rk))
      for (const k of [...HARD, ...SOFT]) if (!known(k) && k !== 'hernia') verify.push({ k: 'f:' + k, t: FIND[k].tr });
    const dni = level.startsWith('DNI');
    const order = R.filter((r) => r.lvl !== 'INS').sort((a, b) => RANK[b.lvl] - RANK[a.lvl]);
    const say = (r) => !(dni && /entüb/i.test(r.text)); // DNI hastasında “entübe et” metni gösterilmez
    const main = level === 'HOLD' || level === 'DNI_HOLD' ? [] : level === 'INS' ? R.filter((r) => r.lvl === 'INS') : order.filter((r) => say(r) && r.lvl !== 'NOTE' && (RANK[rk] == null || RANK[r.lvl] >= Math.min(RANK[rk], TUBE)));
    return {
      ...base,
      level,
      sub: (x.running && SUSTAIN[level]) || VERDICT[level].s,
      then: x.then || null,
      reasons: main,
      // Entübasyon kararında daha düşük basamağın “HFNO ver, izle” metni gösterilmez
      other: order.filter((r) => say(r) && r.lvl !== 'NOTE' && !main.includes(r) && !(RANK[rk] >= TUBE && ['HFNO', 'O2', 'WATCH'].includes(r.lvl))),
      notes: R.filter((r) => r.lvl === 'NOTE' && say(r) && !(RANK[rk] >= TUBE && /arter gazı al|O₂ fazla/.test(r.text))),
      first: level === 'PTX' ? first.filter((x) => !/^Pnömotoraks/.test(x.t)) : ['HOLD', 'DNI_HOLD'].includes(level) ? first.filter((x) => !/^Glukoz/.test(x.t)) : first,
      hold: level === 'HOLD' || level === 'DNI_HOLD' ? x.hold : null,
      dni,
      hard: x.hard || [],
      soft: x.soft || [],
      miss: x.miss || [],
      verify,
      failed: !!x.failed,
      tiles: tiles(c, d, P, known),
      scores: scores(c, d, rk),
    };
  }
}

// Beş alan özeti
function tiles(c, d, P, known) {
  const ok = (...ks) => ks.every(known);
  return {
    A: P('arrest') || P('airway') || P('noprotect') ? 'crit' : ok('arrest', 'airway', 'noprotect') ? 'ok' : 'unk',
    O: d.pf < 100 || (d.hiO2 && d.lowSat) || c.SpO2 < 85 ? 'crit' : d.pf < 300 || c.SpO2 < (d.co2risk ? 88 : 92) ? 'warn' : has(d.pf) || c.SpO2 >= 94 ? 'ok' : 'unk',
    V: P('tired') || (d.respAcid && d.pH < 7.25) ? 'crit' : d.respAcid || d.hyper || d.gap > 8 ? 'warn' : has(d.pH) && has(d.pco2) ? 'ok' : 'unk',
    C: P('shockref') || c.SBP < 90 || d.map < 65 ? 'crit' : P('pressor') || d.si > 0.8 || c.lac >= 4 ? 'warn' : has(c.SBP) ? 'ok' : 'unk',
    N: c.GCS <= 8 || P('hernia') || P('seize') ? 'crit' : c.GCS < 15 ? 'warn' : c.GCS === 15 ? 'ok' : 'unk',
  };
}

const TYPE = { tip1: 'Tip 1 (hipoksemik)', tip2: 'Tip 2 (hiperkapnik)', mikst: 'Mikst (hipoksemik + hiperkapnik)', yok: 'Solunum yetmezliği ölçütü yok' };
function scores(c, d, level) {
  const s = [];
  const push = (n, v, t, src = []) => s.push({ n, v, t, src });
  if (d.type) push('Solunum yetmezliği', TYPE[d.type], '');
  if (has(d.pf)) push('PaO₂/FiO₂', fmt(d.pf), `${d.pfEst ? 'SpO₂’den tahmini. ' : ''}${d.pf < 100 ? 'ağır' : d.pf <= 200 ? 'orta' : d.pf <= 300 ? 'hafif bozuk' : 'normal'}${d.fio2Est ? `; FiO₂ akımdan tahmini ${pct(d.fio2)}` : ''}`, ['GDEF']);
  else if (has(d.pfMin)) push('PaO₂/FiO₂', '≥' + fmt(d.pfMin), 'SpO₂ ≥%97: tahmin edilemez, PaO₂ gerekli');
  if (has(d.aa)) push('A–a gradyanı', fmt(d.aa), has(d.aaExp) && c.fio2 == null && c.dev === 'RA' ? `mmHg; yaşa göre beklenen ≤${fmt(d.aaExp)}` : 'mmHg (deniz seviyesi)');
  const onNIV = c.dev === 'NIV' || c.dev === 'CPAP';
  const nivTalk = onNIV || !['ETT_NOW', 'ETT', 'TUBED', 'O2', 'HOLD'].includes(level); // HACOR/ROX yalnız o yol konuşulurken
  if (nivTalk && d.copdScale && has(d.hacorCopd))
    push('HACOR (KOAH)', String(d.hacorCopd), onNIV ? (d.hacorCopd > 5 ? '>5: NIMV başarısızlığı %50; dış doğrulama grubunda yalnız %20' : '≤5: NIMV başarısızlığı %5–7') : 'başlangıç değeri; NIMV’nin 1. saatinde >5 kalırsa risk artar', ['HAC19']);
  else if (nivTalk && has(d.hacor) && (d.hyx || onNIV))
    push('HACOR', String(d.hacor), onNIV ? (d.hacor > 5 ? '>5: NIMV başarısızlık riski yüksek' : '≤5: düşük risk') : 'başlangıç değeri; NIMV’nin 1. saatinde >5 ise başarısızlık riski yüksek', ['HAC17']);
  const trend = (n, a, b, dp, good) => {
    if (has(a) && has(b)) push(n, `${fmt(a, dp)} → ${fmt(b, dp)}`, Math.abs(b - a) < (dp ? 0.02 : 2) ? 'değişmedi' : good(b - a) ? 'düzeliyor' : 'kötüleşiyor');
  };
  trend('pH gidişi', c.pH0, d.pH, 2, (x) => (c.pH0 < 7.4 ? x > 0 : x < 0));
  trend('PaCO₂ gidişi', c.pco20, d.pco2, 0, (x) => (c.pco20 > 40 ? x < 0 : x > 0));
  trend('Solunum sayısı gidişi', c.RR0, c.RR, 0, (x) => (c.RR0 > 20 ? x < 0 : x > 0));
  if (has(c.hacor0) && has(d.hacor)) {
    const dl = d.hacor - c.hacor0;
    push('ΔHACOR', (dl > 0 ? '+' : '') + dl, dl >= 0 ? 'düşmedi: acil servis çalışmasında başarısızlık %74' : 'düştü: başarısızlık %35', ['DOG26']);
  }
  if (nivTalk && has(d.hacorU) && !d.copdScale && (d.hyx || onNIV)) {
    const u = d.hacorU;
    push('Güncellenmiş HACOR', fmt(u, 1), `${onNIV ? 'başarısızlık' : 'NIMV öncesi; 1–2. saatte bu değerde başarısızlık'} ${u <= 7 ? '%12' : u <= 10.5 ? '%38' : u <= 14 ? '%67' : '%84'}${d.sofaMiss.length ? `; SOFA’da eksik: ${d.sofaMiss.join(', ')}` : ''}`, ['HAC22']);
  }
  if (has(d.rox) && d.fio2 > 0.21 && (c.dev === 'HFNO' || (nivTalk && d.hyx && !d.hyper))) push('ROX', fmt(d.rox, 1), d.rox >= 4.88 ? '≥4,88: HFNO başarısızlık riski düşük' : 'HFNO’da başarısızlık: 2. saat <2,85; 6. saat <3,47; 12. saat <3,85', ['ROX19']);
  if (d.metAcid) push('Beklenen PaCO₂ (Winters)', `${fmt(d.winters - 2)}–${fmt(d.winters + 2)}`, d.gap > 5 ? 'gerçek değer yüksek: kompansasyon yetersiz' : 'kompansasyon uygun');
  if (d.metAcid && has(d.ag)) push('Anyon açığı', fmt(d.ag), d.ag > 12 ? 'yüksek' : 'normal');
  if (has(d.si)) push('Şok indeksi', fmt(d.si, 2), d.si > 0.8 ? '>0,8: entübasyon sonrası hipotansiyon riski' : '≤0,8', ['MOS15']);
  return s;
}
export { SRC };
