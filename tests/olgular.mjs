// Klinik olgu testleri: her satır bir olgu ve beklenen karar.  node tests/olgular.mjs
import { evaluate, FIND, DX, RANK, SRC, VERDICT, hacor, hacorCopd, pbw, pao2FromSpo2, hh, HARD } from '../engine.js';
import * as V from '../vent.js';
import { ORNEKLER } from '../ornekler.js';

let ok = 0, bad = 0;
const seen = {};
const fail = (m) => { bad++; seen[m] = (seen[m] || 0) + 1; if (seen[m] === 1) console.log('✗', m); };
const pass = () => ok++;
const yok = Object.fromEntries(Object.keys(FIND).map((k) => [k, 'absent']));
const F = (...ks) => ({ ...yok, ...Object.fromEntries(ks.map((k) => [k, 'present'])) });
const dx = (...ks) => Object.fromEntries(ks.map((k) => [k, true]));
// Sağlam taban: her şey normal
const N = { age: 60, sex: 'E', h: 175, w: 75, SBP: 130, DBP: 75, HR: 85, RR: 16, SpO2: 97, GCS: 15, dev: 'RA', sample: 'a', pH: 7.41, pco2: 39, po2: 92, hco3: 24, lac: 1.2, F: yok };
const T = (ad, veri, bekle, ek) => {
  const c = { ...N, ...veri };
  const r = evaluate(c);
  const want = [].concat(bekle);
  if (!want.includes(r.level)) return fail(`${ad}: beklenen ${want.join('/')}, çıkan ${r.level} | ${r.reasons.map((x) => x.text).join(' ; ')}`);
  const txt = JSON.stringify([r.reasons, r.other, r.notes, r.warn, r.hold, r.first, V.prep(r)]);
  for (const e of [].concat(ek || [])) if (!(e instanceof RegExp ? e.test(txt) : txt.includes(e))) return fail(`${ad}: metinde yok → ${e}`);
  pass();
};
const NV0 = () => ({ ...K, dev: 'NIV', flow: null, fio2: 0.35, epap: 6 });
const gaz = (pH, pco2, po2, hco3, x = {}) => ({ pH, pco2, po2, hco3: hco3 ?? Math.round(hh(pH, pco2) * 10) / 10, ...x });

// --- ventilatör ayarı profilleri ---
const AY = (ad, veri, f) => { const r = evaluate({ ...N, ...veri }); const v = V.imvSettings(r); const h = f(v, r, V.prep(r), V.nivSettings(r)); h === true ? pass() : fail(`${ad}: ${h} | ${v.name} ${JSON.stringify(v.wave)}`); };
const HYP = { dev: 'NRB', flow: 15, SpO2: 88, RR: 32, ...gaz(7.33, 40, 58) };
AY('Herniasyon + hipoksemi: ARDS ayarı değil', { ...HYP, GCS: 6, dx: dx('brain', 'trauma'), F: F('hernia') }, (v) => (v.wave.peep === 5 && v.wave.rate <= 20 && !v.table && !v.steps.some((x) => /≥16 saat/.test(x)) && v.targets.some((x) => /35–45/.test(x)) && !v.targets.some((x) => /permisif/.test(x))) || 'beyin koruyucu profil yok');
AY('Beyin hasarı + ARDS tanısı: permisif hiperkapni yok', { ...HYP, GCS: 7, dx: dx('brain', 'ards') }, (v) => (v.conflict.some((x) => /permisif hiperkapni verme/.test(x)) && !v.targets.some((x) => /permisif/.test(x))) || 'çelişki uyarısı yok');
AY('ROSC: normokapni, %94–98', { GCS: 3, dx: dx('rosc'), ...gaz(7.05, 40, 90, 11) }, (v) => (v.targets.some((x) => /35–45/.test(x)) && v.rows.some((x) => /94–98/.test(x.s || ''))) || 'ROSC hedefi yok');
AY('ARDS, TA sınırda: düşük PEEP ile başla', { ...HYP, SBP: 96, DBP: 58, HR: 128, dx: dx('pneumonia'), F: F('bilat') }, (v) => v.wave.peep <= 8 || 'PEEP yüksek');
AY('ARDS, TA iyi: tabloya göre PEEP', { ...HYP, SBP: 135, HR: 95, dx: dx('ards'), F: F('bilat') }, (v) => (v.wave.peep >= 12 && v.table) || 'PEEP düşük');
AY('Astım: yavaş hız, uzun ekspiryum', { dx: dx('asthma'), GCS: 12, ...gaz(7.18, 74, 60) }, (v) => (v.wave.rate <= 10 && 60 / v.wave.rate - v.wave.ti >= 4 && v.wave.peep <= 5) || 'hava hapsi riski');
AY('DKA: yüksek dakika ventilasyonu', { sex: 'K', h: 165, dx: dx('dka'), ...gaz(6.95, 14, 110, 3) }, (v, r) => (v.wave.rate >= 24 && (v.wave.vt * v.wave.rate) / 1000 > 11) || 'dakika ventilasyonu düşük');
AY('Salisilat: kompansasyon korunur', { dx: dx('tox'), GCS: 7, RR: 38, F: F('seize'), ...gaz(7.33, 18, 105, 9.2) }, (v) => (v.wave.rate >= 24 && !v.targets.some((x) => /35–45/.test(x))) || 'normal hız verdi');
AY('Septik laktik asidoz + ARDS', { ...HYP, SBP: 84, dx: dx('sepsis', 'pneumonia'), ...gaz(7.08, 28, 55, 8) }, (v) => (v.wave.vt / 70 <= 7 && v.wave.rate >= 28 && v.wave.peep <= 8 && v.table) || 'akciğer koruma / kompansasyon');
AY('Gebe: permisif hiperkapni uyarısı', { ...HYP, sex: 'K', h: 162, dx: dx('pneumonia', 'preg'), F: F('bilat') }, (v) => (v.conflict.some((x) => /28–32/.test(x)) && v.rows.some((x) => /≥%95/.test(x.s || ''))) || 'gebelik hedefi yok');
AY('D3a salisilat 7,38/16/9,3', { sex: 'K', h: 162, dx: dx('tox'), GCS: 6, RR: 36, F: F('distress'), ...gaz(7.38, 16, 105, 9.3) }, (v) => (v.wave.rate >= 28 && !v.targets.some((x) => /35–45/.test(x)) && v.targets.some((x) => /12–16/.test(x))) || 'kompansasyon bozulur');
AY('D3b KOAH + DKA 6,98/22', { dx: dx('copd', 'dka'), ...gaz(6.98, 22, 90, 5) }, (v) => (v.wave.rate >= 18 && v.conflict.length > 0) || 'hız 12 kaldı');
AY('D12a COHb 24: rezervuar', { cohb: 24 }, (v, r) => /Rezervuarlı/.test(V.o2Settings(r).rows[1].v) || 'nazal önerdi');
AY('D12b KOAH + pnömoni, rezervuarla SpO₂ 81', { ...HYP, SpO2: 81, dx: dx('copd', 'pneumonia'), ...gaz(7.27, 62, 46) }, (v, r, p, n) => n.rows.some((x) => x.k === 'FiO₂' && x.v === '%100') || 'FiO₂ düşük');
AY('D12c KOAH 7,38/60 SpO₂ 84', { dev: 'NC', flow: 1, SpO2: 84, dx: dx('copd'), ...gaz(7.38, 60, 48) }, (v, r) => V.hfnoSettings(r).rows.some((x) => x.k === 'FiO₂' && x.v === '%40') || 'HFNO FiO₂ yüksek');
AY('D16 DNI: HFNO adımlarında entübe et yok', { ...HYP, dx: dx('pneumonia'), F: F('dni', 'distress') }, (v, r) => !/entüb/i.test(JSON.stringify([V.hfnoSettings(r).steps, r.notes])) || 'entübe et diyor');
AY('D17 akciğer ödemi + iki taraflı infiltrat: ARDS değil', { ...HYP, dx: dx('acpe'), F: F('bilat') }, (v) => (!v.table && /Kardiyojenik/.test(v.name)) || 'ARDS profili');
AY('D19 kifoskolyoz 135 cm: mL yazma, kulaç iste', { h: 135, dx: dx('cwd') }, (v) => (v.vtMissing && v.steps.some((x) => /kulaç/.test(x))) || 'uyarı yok');
AY('F134 akondroplazi 122 cm: 120 mL yazma', { sex: 'K', h: 122 }, (v) => (v.vtMissing && /140 cm/.test(v.rows[0].s)) || v.rows[0].v);
AY('F6 NIMV’de IPAP 22: panel geriye götürmez', { dx: dx('copd'), dev: 'NIV', fio2: 0.35, epap: 6, min: 60, ipap: 22, RR: 24, SpO2: 90, ...gaz(7.3, 62, 62) }, (v, r, p, n) => (n.rows[1].v === '22' && n.running) || n.rows[1].v);
AY('F165 KOAH 4 L’de SpO₂ 84: rezervuar değil Venturi', { dx: dx('copd'), dev: 'NC', flow: 4, SpO2: 84, RR: 22, ...gaz(7.38, 56, 48) }, (v, r) => /Venturi %35/.test(V.o2Settings(r).rows[1].v) || V.o2Settings(r).rows[1].v);
AY('F72 DKA, SpO₂ 99 oda havası: O₂ gerekmiyor', { dx: dx('dka'), SpO2: 99, ...gaz(7.1, 14, 110, 4.4) }, (v, r) => V.o2Settings(r).rows[1].v === 'Oda havası' || 'O₂ önerdi');
AY('F104 trisiklik: pH 7,45–7,55', { GCS: 7, dx: dx('tox'), F: F('cardio') }, (v) => v.steps.some((x) => /7,45–7,55/.test(x)) || 'hedef yok');
AY('D20 entübe gelen pnömoni: P/F sorulur, akciğer koruyucu', { dev: 'IMV', dx: dx('pneumonia'), F: F('bilat') }, (v, r) => (r.level === 'TUBED' && r.miss.some((m) => m.k === 'fio2') && v.wave.vt / r.d.pbw < 6.3) || 'eksik sormadı');
AY('Gebelik PaCO₂ hedefi', { sex: 'K', h: 165, dx: dx('preg') }, (v) => v.targets.some((x) => /28–35/.test(x)) || 'hedef yanlış');
AY('E179 KOAH + ARDS', { ...HYP, dx: dx('copd'), F: F('bilat'), ...gaz(7.28, 58, 58) }, (v) => (v.wave.vt / 70 < 6.3 && v.wave.peep === 8 && v.conflict.length > 0) || 'KOAH profili kaldı');
AY('ARDS, pH 7,30: entübede SpO₂ %92–96', { ...HYP, dx: dx('ards'), F: F('bilat'), ...gaz(7.3, 48, 58) }, (v) => v.rows.some((x) => /92–96/.test(x.s || '')) || 'hedef 88–92');
AY('Emboli: düşük PEEP', { ...HYP, dx: dx('pe') }, (v) => v.wave.peep <= 5 || 'PEEP yüksek');
AY('Kadın 160 cm: ideal kilo 52', { sex: 'K', h: 160 }, (v, r) => Math.abs(r.d.pbw - 52.4) < 0.1 || 'ideal kilo ' + r.d.pbw);
AY('Boy yoksa mL yazılmaz', { h: null }, (v) => (v.vtMissing && /mL\/kg/.test(v.rows[0].v)) || 'boy olmadan mL yazdı');
AY('Kafa travması komada NIMV ile ön-oksijenasyon önerme', { ...HYP, GCS: 5, dx: dx('brain') }, (v, r, p) => (p.some((x) => /NIMV kullanma/.test(x.t)) && !p.some((x) => /NIMV ile en az/.test(x.t))) || 'NIMV önerdi');
AY('GBS: süksinilkolin yok', { dx: dx('nmacute') }, (v, r, p) => p.some((x) => /süksinilkolin verme/.test(x.t)) || 'uyarı yok');
AY('Entübasyon kararında HFNO metni yok', { GCS: 6, dx: dx('brain'), F: F('hernia'), dev: 'NRB', flow: 15, ...gaz(7.33, 48, 128) }, (v, r) => !JSON.stringify([r.other, r.reasons]).includes('HFNO 30–40') || 'çelişkili metin');
AY('KOAH NIMV basıncı', { dx: dx('copd'), ...gaz(7.24, 78, 52) }, (v, r, p, n) => (n.wave.ipap === 15 && n.wave.epap === 5) || 'IPAP/EPAP');

// --- sayfadaki örnekler ---
for (const e of ORNEKLER) {
  const r = evaluate({ ...e.c, dx: dx(...e.c.dx), F: F(...e.c.F) });
  if (r.level !== e.bekle) fail(`Örnek “${e.t}”: ${r.level} | ${r.reasons.map((x) => x.text).join(' ; ')}`); else pass();
  if (r.miss.length || r.warn.length) fail(`Örnek “${e.t}” eksik/uyarı: ${JSON.stringify([r.miss, r.warn])}`); else pass();
}
// --- normal / eksik ---
T('Sağlıklı', {}, 'O2');
T('Boş veri', { ...Object.fromEntries(Object.keys(N).map((k) => [k, null])), F: {}, dx: {} }, 'INS');
T('Değerlendirilmemiş hava yolu', { F: {} }, 'INS');
T('Çocuk', { age: 9 }, 'OUT');
T('Zaten entübe', { dev: 'IMV' }, 'TUBED');
T('Kan gazı türü belirsiz', { sample: null }, 'INS');

// --- KOAH / hiperkapni ---
const K = { age: 68, HR: 110, RR: 29, SpO2: 87, dev: 'NC', flow: 2, dx: dx('copd') };
T('KOAH 7,30/62', { ...K, ...gaz(7.3, 62, 56) }, 'NIV', 'Hiperkapnik');
T('KOAH 7,35/50 sınır', { ...K, ...gaz(7.35, 50, 60) }, 'NIV');
T('KOAH 7,24/78', { ...K, GCS: 14, ...gaz(7.24, 78, 52) }, 'NIV_ICU');
T('KOAH 7,12/105', { ...K, GCS: 13, ...gaz(7.12, 105, 50) }, 'NIV_ICU', 'pH <7,15');
T('KOAH kompanse 7,38/58', { ...K, RR: 22, ...gaz(7.38, 58, 58) }, 'O2', 'NIMV gerekmez');
T('KOAH koma', { ...K, GCS: 7, ...gaz(7.1, 110, 50) }, 'ETT', 'kısa NIMV denemesi');
T('KOAH koma, hava yolu korunmuyor', { ...K, GCS: 6, ...gaz(7.1, 110, 50), F: F('noprotect') }, 'ETT_NOW');
T('KOAH + kusma, ağır', { ...K, ...gaz(7.21, 80, 52), F: F('vomit') }, 'ETT', 'uygulanamaz');
T('KOAH + kusma, hafif', { ...K, ...gaz(7.31, 60, 58), F: F('vomit') }, 'HFNO');
T('KOAH + pnömotoraks', { ...K, ...gaz(7.24, 75, 52), F: F('ptx') }, 'PTX', 'Hiperkapnik');
T('KOAH + ajitasyon + sekresyon + 7,20', { ...K, ...gaz(7.2, 85, 50), F: F('uncoop', 'secret') }, 'ETT');
T('KOAH + ajitasyon 7,30', { ...K, ...gaz(7.3, 62, 56), F: F('uncoop') }, 'NIV_ICU');
T('KOAH + pnömoni + P/F 120', { ...K, dev: 'SM', flow: 8, ...gaz(7.3, 58, 64), dx: dx('copd', 'pneumonia') }, 'NIV_ICU', 'P/F');
T('Tanısı bilinmeyen hiperkapni', { ...K, dx: {}, ...gaz(7.27, 70, 55) }, 'NIV');

// --- ikinci tarama: zor olgular ---
T('Masif emboli: entübasyon son seçenek', { dev: 'NRB', flow: 15, SpO2: 88, RR: 34, SBP: 82, DBP: 50, HR: 132, dx: dx('pe'), ...gaz(7.36, 30, 55) }, 'HFNO', 'son seçenek');
T('Masif emboli + koma', { dev: 'NRB', flow: 15, SpO2: 85, RR: 34, SBP: 80, GCS: 7, dx: dx('pe'), ...gaz(7.3, 34, 50) }, 'ETT');
T('Anafilaksi stridor: önce adrenalin', { dx: dx('anaph'), F: F('airway', 'distress'), RR: 30, SpO2: 93 }, 'ETT_NOW', 'IM adrenalini hemen yap');
T('Hipoglisemik koma, öğürme yok', { GCS: 5, glu: 28, F: F('noprotect') }, 'HOLD', 'dekstroz');
T('Hipoglisemi + travma', { GCS: 5, glu: 40, dx: dx('brain', 'trauma') }, 'ETT_NOW', 'dekstrozu hemen ver');
T('Opioid: solunum 5, neden işaretli', { GCS: 7, RR: 5, SpO2: 86, dx: dx('tox'), F: F('revers'), ...gaz(7.18, 72, 50) }, 'HOLD', 'nalokson');
T('Opioid olabilir, neden işaretsiz', { GCS: 7, RR: 6, SpO2: 86, dx: dx('tox'), ...gaz(7.18, 72, 50) }, 'ETT', 'nalokson dene');
T('KOAH’a fazla oksijen', { ...K, dev: 'NRB', flow: 12, SpO2: 99, ...gaz(7.29, 74, 160) }, ['NIV', 'NIV_ICU'], 'O₂ fazla');
T('Septik şok, P/F 170', { dev: 'SM', flow: 6, SpO2: 91, RR: 32, SBP: 78, DBP: 45, HR: 125, lac: 6, dx: dx('pneumonia', 'sepsis'), F: F('distress'), ...gaz(7.3, 30, 76) }, 'HFNO', 'Şok ve hipoksemi birlikte');
T('Oda havasında SpO₂ 74', { SpO2: 74, RR: 32, dx: dx('pneumonia'), F: F('distress'), ...gaz(7.45, 31, 40) }, 'HFNO', 'rezervuarlı maskeyle');
T('Yaş girilmedi: “gerek yok” denmez', { age: null }, 'INS');

// --- kötüleşince hafiflememe (tarama bulguları) ---
T('Astım 7,33 GKS 14 + kusma', { dx: dx('asthma'), GCS: 14, SpO2: 90, dev: 'NC', flow: 4, RR: 30, F: F('vomit', 'distress'), ...gaz(7.33, 60, 62) }, 'ETT');
T('Astım 7,31 + kusma, bilinç açık', { dx: dx('asthma'), dev: 'NC', flow: 4, RR: 30, SpO2: 92, F: F('vomit', 'distress'), ...gaz(7.31, 56, 66) }, 'WATCH', '20–30 dakikada düzelmezse');
T('Şok + hafif hipoksemi', { SBP: 82, DBP: 45, SpO2: 91, dev: 'NC', flow: 3, RR: 22, ...gaz(7.36, 36, 66) }, 'WATCH');
T('GKS 10, nedeni belirsiz', { GCS: 10 }, 'WATCH', 'GKS 10');
T('GKS 10 + kusma', { GCS: 10, F: F('vomit') }, 'ETT', 'aspirasyon');
T('KOAH + kusma + P/F 57', { ...K, dev: 'NRB', flow: 15, SpO2: 82, ...gaz(7.29, 55, 48), F: F('vomit') }, 'ETT', 'ağır hipoksemi');
T('ALS + kusma + GKS 9', { ...K, dx: dx('nmd'), GCS: 9, F: F('vomit'), ...gaz(7.4, 75, 60) }, 'ETT');
T('Hiperkapni 7,06 + şok', { ...K, SBP: 78, DBP: 40, ...gaz(7.06, 90, 55) }, 'ETT', 'şok');
T('KOAH dışı 7,08, GKS 9', { ...K, dx: dx('pneumonia'), GCS: 9, ...gaz(7.08, 80, 60) }, 'ETT');

// --- bağımsız denetimde bulunan hatalar (22.12.2026) ---
const PNE = { dx: dx('pneumonia'), lac: 1.8 };
T('D1a pnömoni NIMV 1 sa, PaCO₂ 46', { ...PNE, dev: 'NIV', min: 60, fio2: 0.7, RR: 36, HR: 125, SpO2: 92, ...gaz(7.36, 46, 72) }, 'ETT', 'HACOR');
T('D1b pnömoni HFNO 90 dk, PaCO₂ 46', { ...PNE, dev: 'HFNO', flow: 60, min: 90, fio2: 0.9, SpO2: 84, RR: 32, ...gaz(7.37, 46, 50) }, 'ETT');
T('D1c OHS + pnömoni NIMV 45 dk, SpO₂ 80', { dx: dx('ohs', 'pneumonia'), dev: 'NIV', min: 45, fio2: 0.8, SpO2: 80, RR: 32, ...gaz(7.33, 42, 46) }, 'ETT');
T('D2a HFNO altında GKS 10, SKB 75', { ...PNE, dev: 'HFNO', flow: 60, min: 90, fio2: 1, SpO2: 91, GCS: 10, SBP: 75, DBP: 40, RR: 30, ...gaz(7.34, 36, 60) }, 'ETT');
T('D2b HFNO 30 dk, SpO₂ 78, RR 44', { ...PNE, dev: 'HFNO', flow: 60, min: 30, fio2: 1, SpO2: 78, RR: 44, F: F('distress'), ...gaz(7.4, 32, 44) }, 'ETT');
T('D2c rezervuarla SpO₂ 72', { ...PNE, dev: 'NRB', flow: 15, SpO2: 72, RR: 38, F: F('distress'), ...gaz(7.42, 32, 40) }, 'ETT', 'SpO₂ %72');
T('D4 DKA 6,90/21, beklenen 14', { dx: dx('dka'), RR: 36, ...gaz(6.9, 21, 110, 4.1) }, ['WATCH', 'NIV_ICU'], 'Kompansasyon');
const TX = { dx: dx('tox'), GCS: 6, SBP: 118, RR: 16, SpO2: 96, dev: 'NC', flow: 2, ...gaz(7.38, 40, 88) };
T('D5 komplikasyonsuz zehirlenme', TX, 'HOLD', 'geniş QRS');
T('D5f trisiklik: geniş QRS', { ...TX, F: F('cardio') }, 'ETT', 'erteleme koşulları');
T('D5g zehirlenme pH 7,26', { ...TX, HR: 138, SBP: 94, ...gaz(7.26, 44, 95) }, 'ETT', 'pH 7,26');
T('D5h DNI palyatif, opioid', { ...TX, RR: 5, SpO2: 84, F: F('dni', 'revers'), ...gaz(7.18, 72, 50) }, 'DNI_HOLD', 'nalokson');
T('D5a organofosfat, sekresyon', { ...TX, dev: 'NRB', flow: 15, SpO2: 91, F: F('secret'), ...gaz(7.36, 42, 62) }, 'ETT', 'Organofosfat');
T('D5b COHb 38', { ...TX, cohb: 38 }, 'ETT', '%100 O₂');
T('D5c solunum 34 ve sıkıntılı', { ...TX, RR: 34, F: F('distress') }, 'ETT');
T('D5d SpO₂ ve TA girilmemiş', { ...TX, SpO2: null, SBP: null, DBP: null }, 'INS', 'eksik bilgilere bağlı');
T('D5e gebe', { ...TX, sex: 'K', dx: dx('tox', 'preg') }, 'ETT');
T('D6a GBS FVC 22, PaCO₂ 50', { dx: dx('nmacute'), fvc: 22, ...gaz(7.37, 50, 78) }, 'ETT', 'geç bulgu');
T('D6b GBS NIMV altında', { dx: dx('nmacute'), fvc: 18, dev: 'NIV', min: 90, fio2: 0.4, ipap: 14, ...gaz(7.31, 56, 80) }, 'ETT');
T('D6c miyasteni yutamıyor, FVC 24', { dx: dx('nmacute'), fvc: 24, F: F('bulbar') }, 'WATCH', 'yutamıyor');
T('D7 astım NIMV 60 dk, 7,22/72', { dx: dx('asthma'), dev: 'NIV', min: 60, ipap: 12, fio2: 0.5, RR: 32, ...gaz(7.22, 72, 90) }, 'ETT', '30 dakikalık');
T('D7b astım NIMV 15 dk', { dx: dx('asthma'), dev: 'NIV', min: 15, ipap: 12, fio2: 0.5, RR: 32, ...gaz(7.27, 60, 90) }, 'NIV_ICU', 'en çok 30 dakika');
T('D8a astım GKS 12 + kusma', { dx: dx('asthma'), GCS: 12, RR: 30, F: F('vomit', 'distress'), ...gaz(7.27, 58, 70) }, 'ETT');
T('D8b hematemez GKS 11', { GCS: 11, F: F('vomit') }, 'ETT', 'aspirasyon');
T('D9a KOAH NIMV 20 dk, 7,29→7,27', { ...NV0(), min: 20, ipap: 12, pH0: 7.29, ...gaz(7.27, 68, 62) }, ['NIV', 'NIV_ICU']);
T('D9b KOAH NIMV 5 sa, 7,34, önceki pH yok', { ...NV0(), min: 300, ipap: 22, RR: 18, HR: 88, ...gaz(7.34, 58, 66) }, 'NIV');
T('D9c süre girilmemiş 7,22', { ...NV0(), ipap: 14, ...gaz(7.22, 78, 62) }, 'NIV_ICU');
T('D9d yalnız CPAP, 7,22', { ...NV0(), dev: 'CPAP', min: 60, epap: 8, ...gaz(7.22, 78, 62) }, 'NIV_ICU', 'BiPAP’a geç');
T('D9e 4 saatte 7,24→7,27', { ...NV0(), min: 240, ipap: 24, RR: 24, HR: 92, pH0: 7.24, ...gaz(7.27, 70, 64) }, ['NIV', 'NIV_ICU'], 'yanıt var');
T('D10 sepsis SKB 70, hafif hipoksemi', { dx: dx('sepsis'), SBP: 70, DBP: 40, dev: 'NC', flow: 2, SpO2: 94, RR: 22, ...gaz(7.36, 32, 75) }, 'WATCH');
T('D11 rezervuarla SpO₂ 97, PaO₂ yok', { ...PNE, dev: 'NRB', flow: 15, SpO2: 97, RR: 36, F: F('distress'), sample: 'v', pH: 7.36, pco2: 44, po2: null, hco3: 24 }, 'HFNO', 'arter PaO₂ al');
T('D13a “inme” GKS 7, glukoz 28', { dx: dx('brain'), GCS: 7, glu: 28 }, 'HOLD', 'beklemeden entübe et');
T('D13b KOAH GKS 7, 7,10/112, glukoz 57', { ...K, GCS: 7, glu: 57, ...gaz(7.1, 112, 52) }, 'ETT', 'dekstrozu hemen ver');
T('D14 SCAPE 7,16/54, laktat 5,2', { dx: dx('acpe'), SBP: 215, DBP: 120, HR: 128, RR: 38, SpO2: 82, dev: 'NRB', flow: 15, lac: 5.2, F: F('distress', 'bilat'), ...gaz(7.16, 54, 50, 18.8) }, ['NIV', 'NIV_ICU']);
T('D15a venöz, septik şok 7,14/52', { dx: dx('sepsis'), SBP: 78, DBP: 42, sample: 'v', pH: 7.14, pco2: 52, hco3: 17.2, po2: null, SpO2: 95, dev: 'NC', flow: 3, RR: 26 }, 'WATCH', 'arter gazı al');
T('D15b venöz 7,31/51, nefes darlığı var', { sample: 'v', pH: 7.31, pco2: 51, hco3: 25, po2: null, SpO2: 96, RR: 24 }, 'INS', 'arter gazı al');
T('D16a DNI pnömoni P/F 68', { ...PNE, dev: 'NRB', flow: 15, SpO2: 85, RR: 36, F: F('dni', 'distress'), ...gaz(7.4, 34, 58) }, 'DNI_O2');
T('D16b DNI refrakter status', { F: F('dni', 'seize'), GCS: 7 }, 'DNI_O2');
T('D17 akciğer ödemi, HFNO yetersiz', { dx: dx('acpe'), dev: 'HFNO', flow: 50, min: 60, fio2: 0.8, SpO2: 86, RR: 36, F: F('distress', 'bilat'), ...gaz(7.38, 38, 52) }, 'NIV_ICU', 'NIMV’ye geç');
T('D18 ALS FVC 10, normokapnik', { dx: dx('nmd'), fvc: 10, RR: 28, F: F('distress'), ...gaz(7.42, 38, 76) }, 'NIV', 'FVC 10');
T('D21 HOLD metni entübasyon kararında çıkmaz', { dx: dx('tox'), GCS: 6, F: F('hernia') }, 'ETT_NOW');
T('Hafif değil: solunum 32, başka bulgu yok', { RR: 32 }, 'WATCH', 'hafif bir tablo değil');

// --- ikinci denetim turu ---
T('E18 KOAH NIMV 1 sa, GKS 11, 7,30', { ...NV0(), min: 60, ipap: 20, GCS: 11, pH0: 7.31, ...gaz(7.3, 66, 60) }, 'ETT', 'GKS 11');
T('E20 KOAH 7,352/56 (ekranda 7,35)', { ...K, SpO2: 88, F: F('distress'), pH: 7.352, pco2: 56, po2: 56, hco3: 30 }, 'NIV');
T('E21 sağlıklı görünüm, venöz 7,31/51', { sample: 'v', pH: 7.31, pco2: 51, hco3: 25, po2: null, SpO2: 98, RR: 14 }, 'O2');
T('E22 KOAH NIMV 1 sa, 7,30→7,28, rahat', { ...NV0(), min: 60, ipap: 20, RR: 24, HR: 92, SpO2: 91, pH0: 7.3, ...gaz(7.28, 66, 70) }, 'NIV_ICU', 'maske kaçağını');
T('E25 astım PaCO₂ 42, SpO₂ 94', { dx: dx('asthma'), dev: 'SM', flow: 6, SpO2: 94, RR: 34, F: F('distress'), ...gaz(7.39, 42, 78) }, 'WATCH', 'yorulma');
T('E29 astım, rezervuarla SpO₂ 86', { dx: dx('asthma'), dev: 'NRB', flow: 15, SpO2: 86, RR: 38, F: F('distress'), ...gaz(7.38, 39, 53) }, 'ETT', 'yaşamı tehdit');
T('E40 akciğer ödemi GKS 9', { dx: dx('acpe'), dev: 'NRB', flow: 15, SpO2: 80, RR: 32, GCS: 9, F: F('distress'), ...gaz(7.36, 36, 46) }, 'ETT');
T('E53 pnömoni GKS 9, P/F 130', { ...PNE, dev: 'SM', flow: 8, SpO2: 92, RR: 34, GCS: 9, ...gaz(7.4, 34, 69) }, 'ETT');
T('E54 pnömoni NIMV 45 dk GKS 9', { ...PNE, dev: 'NIV', min: 45, fio2: 0.6, ipap: 14, GCS: 9, SpO2: 93, RR: 30, ...gaz(7.4, 35, 72) }, 'ETT');
T('E68 masif emboli, yanıtsız şok, uyanık', { dx: dx('pe'), dev: 'NRB', flow: 15, SpO2: 88, RR: 34, SBP: 70, DBP: 40, HR: 138, F: F('shockref', 'pressor', 'distress'), ...gaz(7.27, 26, 56) }, 'HFNO', 'reperfüzyon');
T('E90 kifoskolyoz, stabil 7,40/52', { dx: dx('cwd'), RR: 16, SpO2: 95, ...gaz(7.4, 52, 66) }, 'O2');
T('E99 beyin sapı inmesi, yutamıyor', { dx: dx('brain'), GCS: 14, glu: 120, F: F('bulbar', 'secret') }, 'WATCH', 'Yutamıyor');
T('E115 yelken göğüs, rezervuarla SpO₂ 84', { dx: dx('chest'), dev: 'NRB', flow: 15, SpO2: 84, RR: 34, F: F('distress'), ...gaz(7.4, 34, 50) }, 'ETT');
T('E138 yalnız GBS işaretli', { ...Object.fromEntries(Object.keys(N).map((x) => [x, null])), F: {}, dx: dx('nmacute') }, 'INS', 'FVC');
T('E143 şok, P/F 109, 7,29/50', { ...PNE, dev: 'NRB', flow: 15, SBP: 82, DBP: 44, SpO2: 96, RR: 30, ...gaz(7.29, 50, 88) }, 'ETT');
T('E144 pnömoni, şok, GKS 9', { ...PNE, dev: 'NC', flow: 4, SBP: 76, DBP: 40, GCS: 9, SpO2: 91, RR: 30, ...gaz(7.38, 34, 68) }, 'ETT');

T('E159 opioid GKS 10, SS 9, 7,24/68', { ...TX, GCS: 10, RR: 9, SpO2: 88, F: F('revers'), ...gaz(7.24, 68, 54) }, 'HOLD', 'gazı tekrarla');
T('E160 postiktal GKS 10, laktat 12', { GCS: 10, glu: 140, lac: 12, dev: 'SM', flow: 4, SpO2: 95, F: F('revers'), ...gaz(7.12, 56, 82, 17.5) }, 'HOLD', 'postiktalde');
T('E161 KOAH 7,17/58, salbutamol laktatı', { ...K, lac: 4.3, ...gaz(7.17, 58, 54, 20.5) }, 'NIV_ICU');
T('E172 KOAH NIMV 6 sa, 7,31→7,33, rahat', { ...NV0(), min: 360, ipap: 22, RR: 20, HR: 88, pH0: 7.31, ...gaz(7.33, 57, 75) }, 'NIV');

T('E178 uyku apnesi + pnömoni P/F 190', { dx: dx('ohs', 'pneumonia'), dev: 'NC', flow: 4, SpO2: 93, RR: 28, ...gaz(7.44, 35, 70) }, 'HFNO');

T('NIMV altında, yeni değer yok', { ...Object.fromEntries(Object.keys(N).map((x) => [x, null])), F: {}, dx: dx('copd'), dev: 'NIV', min: 60, ipap: 18, pH0: 7.24 }, 'INS', 'desteği kesme');
T('HFNO altında, gaz yok ama ROX hesaplanır', { ...PNE, dev: 'HFNO', flow: 50, fio2: 0.5, min: 130, SpO2: 94, RR: 24, pH: null, pco2: null, po2: null, hco3: null }, 'HFNO', 'ROX');
// --- çıktıları okurken bulunanlar ---
{ const r = evaluate({ ...N, ...NV0(), min: 60, ipap: 18, pH0: 7.22, RR: 24, HR: 96, ...gaz(7.29, 62, 68) }); r.level === 'NIV' && /^Sürdür/.test(r.sub) ? pass() : fail('NIMV altındaki hastaya “şimdi başla”: ' + r.sub); }
T('F56 oda havasında SpO₂ 58, venöz gaz', { SpO2: 58, RR: 22, sample: 'v', pH: 7.36, pco2: 46, po2: null, hco3: 25 }, 'HFNO', 'rezervuarlı maskeyle O₂’yi hemen başlat');
T('F57 “arter” ama PaO₂ 34, SpO₂ 97', { po2: 34 }, 'O2', 'uyuşmuyor');
T('F94 hipoglisemi GKS 11', { GCS: 11, glu: 30 }, 'HOLD', 'dekstroz');
T('F117 tansiyon pnömotoraks', { dx: dx('trauma'), SBP: 64, DBP: 38, SpO2: 78, dev: 'NRB', flow: 15, RR: 40, HR: 140, GCS: 14, F: F('ptx', 'distress'), ...gaz(7.24, 48, 44) }, 'PTX');
T('F117b pnömotoraks + herniasyon', { dx: dx('trauma'), GCS: 5, F: F('ptx', 'hernia') }, 'ETT_NOW', 'dekompresyon');
T('F123 gebe astım, PaCO₂ 38', { sex: 'K', dx: dx('asthma', 'preg'), RR: 34, F: F('distress'), ...gaz(7.37, 38, 88) }, 'WATCH', 'yorulma işaretidir');
T('F127 masif hemoptizi, P/F 168', { dev: 'NC', flow: 4, SpO2: 91, RR: 28, F: F('vomit'), ...gaz(7.44, 34, 62) }, 'HFNO', 'geniş çaplı tüple');
T('F130 DNI + yanık', { dx: dx('burn'), F: F('dni') }, 'DNI_O2');
T('F131 DNI + hipoglisemi', { GCS: 5, glu: 25, F: F('dni') }, 'DNI_HOLD', 'yeniden değerlendir');
{ const r = evaluate({ ...N, GCS: 5, glu: 25, F: F('dni') }); /entübe et/.test(JSON.stringify([r.hold, r.reasons, r.notes, r.first])) ? fail('F131 DNI hastasına “entübe et” yazıyor') : pass(); }
{ const r = evaluate({ ...N, SBP: 76, dx: dx('pneumonia'), dev: 'NRB', flow: 15, SpO2: 86, RR: 36, F: F('ptx', 'distress'), ...gaz(7.36, 38, 52) }); r.level === 'PTX' && r.then === 'ETT' && r.reasons.length ? pass() : fail('PTX sonrası öneri yok ' + r.level + ' ' + r.then); }

// --- NIMV altında yanıt ---
const NV = { ...K, dev: 'NIV', flow: null, fio2: 0.35, epap: 6 };
T('NIMV 1 sa, düzeliyor', { ...NV, min: 60, ipap: 18, RR: 24, HR: 98, pH0: 7.22, ...gaz(7.29, 62, 68) }, 'NIV', 'yanıt var');
T('NIMV 2 sa, kötüleşiyor', { ...NV, min: 120, ipap: 22, pH0: 7.24, ...gaz(7.2, 86, 60) }, 'ETT', 'düşüyor');
T('NIMV 1 sa, basınç düşük', { ...NV, min: 60, ipap: 12, GCS: 15, RR: 28, HR: 95, ...gaz(7.23, 76, 66) }, 'NIV_ICU', 'IPAP');
T('NIMV 1 sa, basınç yeterli, 7,22', { ...NV, min: 60, ipap: 22, ...gaz(7.22, 78, 66) }, 'ETT');
T('NIMV’ye rağmen 7,10', { ...NV, min: 60, ipap: 14, ...gaz(7.1, 105, 60) }, 'ETT', '7,15');
T('NIMV 5 sa, düzelmiyor', { ...NV, min: 300, ipap: 24, pH0: 7.29, RR: 26, HR: 96, ...gaz(7.3, 64, 66) }, 'ETT', '4 saatte');
T('NIMV 10 dk', { ...NV, min: 10, ipap: 14, ...gaz(7.26, 72, 64) }, ['NIV', 'NIV_ICU']);
T('NIMV’yi tolere edemiyor', { ...NV, min: 60, ipap: 18, ...gaz(7.3, 60, 66), F: F('nomask') }, 'ETT', 'tolere');
T('NIMV altında kusma', { ...NV, min: 60, ipap: 18, ...gaz(7.3, 60, 66), F: F('vomit') }, 'ETT');
const PN = { age: 58, dx: dx('pneumonia'), HR: 118 };
T('Pnömoni NIMV 1 sa HACOR >5', { ...PN, dev: 'NIV', fio2: 0.7, min: 60, SpO2: 91, RR: 36, ...gaz(7.36, 38, 72) }, 'ETT', 'HACOR');
T('Pnömoni NIMV 1 sa iyi', { ...PN, dev: 'NIV', fio2: 0.4, min: 60, SpO2: 96, RR: 24, HR: 98, ...gaz(7.41, 37, 88) }, 'NIV');
T('Pnömoni NIMV, tidal 10,6 mL/kg', { ...PN, dev: 'NIV', fio2: 0.45, min: 60, SpO2: 95, RR: 26, HR: 98, vte: 750, ...gaz(7.4, 37, 80) }, 'NIV_ICU', '9,5');
T('Akc. ödemi NIMV 1 sa düzeldi', { dx: dx('acpe'), dev: 'NIV', fio2: 0.4, min: 60, SpO2: 96, RR: 22, ...gaz(7.38, 38, 100) }, 'NIV');
T('Akc. ödemi NIMV’de şok', { dx: dx('acpe'), dev: 'NIV', fio2: 0.6, min: 90, SBP: 78, DBP: 45, SpO2: 91, RR: 32, ...gaz(7.33, 38, 78) }, 'ETT', 'şok');

// --- akciğer ödemi ---
const AO = { age: 74, SBP: 195, DBP: 110, HR: 122, RR: 36, SpO2: 82, dev: 'NRB', flow: 15, dx: dx('acpe'), ...gaz(7.36, 38, 50) };
T('Hipertansif akciğer ödemi', AO, 'NIV', 'Kardiyojenik');
T('Akciğer ödemi, SKB 85', { ...AO, SBP: 85, DBP: 50 }, 'NIV_ICU', 'düşük basınçla');
T('Akciğer ödemi + şok + GKS 12', { ...AO, SBP: 80, DBP: 45, GCS: 12 }, 'ETT');
T('Akciğer ödemi + hiperkapni', { ...AO, ...gaz(7.22, 64, 55) }, 'NIV_ICU');
T('Akciğer ödemi, maske olmaz', { ...AO, F: F('nomask') }, 'ETT');

// --- hipoksemi ---
const H = { ...PN, RR: 30, SpO2: 90, dev: 'SM', flow: 8, ...gaz(7.43, 33, 60) };
T('Pnömoni P/F ~113, uyanık', H, 'HFNO');
T('Pnömoni P/F ~95 stabil', { ...H, dev: 'NRB', flow: 12, SpO2: 89, RR: 34, ...gaz(7.44, 32, 57) }, 'HFNO', 'Çok ağır');
T('Pnömoni ağır + şok', { ...H, dev: 'NRB', flow: 12, SpO2: 88, SBP: 78, DBP: 42, ...gaz(7.3, 34, 55) }, 'ETT', 'şok');
T('Pnömoni ağır + GKS 12', { ...H, dev: 'NRB', flow: 15, SpO2: 86, GCS: 12, ...gaz(7.38, 34, 53) }, 'ETT');
T('Oda havası SpO2 90', { ...PN, HR: 95, RR: 22, SpO2: 90, ...gaz(7.44, 34, 59) }, 'O2', 'önce nazal');
T('Oda havası SpO2 82, 34/dk', { ...PN, RR: 34, SpO2: 82, ...gaz(7.46, 30, 46) }, 'HFNO');
T('HFNO 2 sa ROX düşük', { ...PN, dev: 'HFNO', fio2: 0.9, flow: 60, min: 120, SpO2: 91, RR: 38, ...gaz(7.42, 34, 62) }, 'ETT', 'ROX');
T('HFNO 6 sa ROX iyi', { ...PN, dev: 'HFNO', fio2: 0.5, flow: 50, min: 360, SpO2: 96, RR: 24, HR: 95, ...gaz(7.42, 36, 84) }, 'HFNO', 'yanıt iyi');
T('HFNO’da KOAH asidozu', { ...K, dev: 'HFNO', flow: 40, fio2: 0.35, min: 60, ...gaz(7.27, 70, 62) }, 'NIV');
T('Emboli P/F 180', { dx: dx('pe'), RR: 30, SpO2: 92, SBP: 105, HR: 120, dev: 'SM', flow: 6, ...gaz(7.47, 29, 78) }, 'HFNO', 'Sağ kalp');
T('Travma, NRB ile SpO2 88', { dx: dx('trauma', 'chest'), RR: 32, SpO2: 88, dev: 'NRB', flow: 15, ...gaz(7.33, 40, 55) }, ['ETT', 'HFNO']);
T('Yanıtsız şok + hipoksemi', { dx: dx('sepsis'), SBP: 70, DBP: 40, RR: 30, SpO2: 92, dev: 'SM', flow: 6, ...gaz(7.25, 30, 85), F: F('shockref', 'pressor') }, 'ETT');
T('Şok, solunumu iyi', { SBP: 80, DBP: 45, HR: 125, dx: dx('sepsis'), ...gaz(7.37, 34, 95) }, 'WATCH', 'resüsitasyon');

// --- astım ---
const A = { age: 34, HR: 130, RR: 32, SpO2: 92, dev: 'SM', flow: 6, dx: dx('asthma'), F: F('distress') };
T('Astım 7,30/52', { ...A, ...gaz(7.3, 52, 85) }, 'NIV_ICU', 'ayrışıyor');
T('Astım 7,30/52 GKS 14', { ...A, GCS: 14, ...gaz(7.3, 52, 85) }, 'ETT');
T('Astım 7,15/80', { ...A, ...gaz(7.15, 80, 80) }, 'ETT');
T('Astım “normal” PaCO2', { ...A, ...gaz(7.38, 42, 130) }, 'WATCH', 'yorulma');
T('KOAH kompanse, 4 L ile SpO2 84', { ...K, SpO2: 84, flow: 5, RR: 26, ...gaz(7.37, 58, 50) }, 'HFNO');
T('Astım PaCO2 30', { ...A, RR: 26, F: yok, HR: 115, SpO2: 95, dev: 'NC', flow: 3, ...gaz(7.47, 30, 100) }, 'O2');

// --- metabolik asidoz ---
const M = { dx: dx('dka'), RR: 36, HR: 125, glu: 540, Na: 132, Cl: 98 };
T('DKA, kompanse', { ...M, ...gaz(6.98, 16, 118, 3.7) }, 'WATCH', 'kaçın');
T('DKA, kompanse edemiyor', { ...M, ...gaz(6.95, 32, 105, 6.8) }, 'NIV_ICU', 'kompanse edemiyor');
T('DKA, kompanse edemiyor + GKS 12', { ...M, GCS: 12, ...gaz(6.95, 32, 105, 6.8) }, 'ETT');
T('Septik karma asidoz', { dx: dx('sepsis'), SBP: 75, DBP: 40, RR: 34, SpO2: 93, dev: 'SM', flow: 6, lac: 9, ...gaz(7.08, 52, 90, 15) }, 'ETT', 'Karma');

// --- bilinç ---
const G = (g, x) => ({ GCS: g, ...x });
T('Kafa travması GKS 6', G(6, { dx: dx('brain', 'trauma') }), 'ETT_NOW');
T('Kafa travması GKS 10', G(10, { dx: dx('brain') }), 'WATCH');
T('Zehirlenme GKS 6 stabil', G(6, { dx: dx('tox') }), 'HOLD', 'ertelemek');
T('Zehirlenme GKS 6 + kusma', G(6, { dx: dx('tox'), F: F('vomit') }), 'ETT');
T('Zehirlenme GKS 6 + SpO2 86', G(6, { dx: dx('tox'), SpO2: 86, dev: 'NC', flow: 4, po2: 54 }), 'ETT');
T('Hipoglisemi GKS 5', G(5, { glu: 28 }), 'HOLD', 'dekstroz');
T('Hipoglisemi + kafa travması', { GCS: 6, glu: 38, dx: dx('trauma', 'brain') }, 'ETT_NOW', 'dekstrozu hemen ver');
T('Opioid GKS 6, 6/dk', G(6, { RR: 6, SpO2: 82, ...gaz(7.18, 78, 48), F: F('revers'), dx: dx('tox') }), 'HOLD', 'balon maske');
T('Arrest sonrası koma', G(3, { dx: dx('rosc') }), 'ETT_NOW');
T('Nedeni belirsiz koma', G(7, {}), 'ETT');
T('Herniasyon', G(9, { dx: dx('brain'), F: F('hernia') }), 'ETT_NOW');
T('Refrakter status', G(9, { F: F('seize') }), 'ETT');

// --- hava yolu ---
T('Stridor', { F: F('airway'), dx: dx('anaph') }, 'ETT_NOW', 'adrenalin');
T('Apne', { RR: 0 }, 'ETT_NOW');
T('Gasping', { F: F('arrest') }, 'ETT_NOW');
T('Bradipne 6/dk', { RR: 6, GCS: 13 }, 'ETT');
T('Yanık, hava yolu bulgusu yok', { dx: dx('burn') }, 'WATCH', 'erken entübe');

// --- nöromüsküler / göğüs duvarı / OHS ---
T('ALS 7,38/58', { dx: dx('nmd'), ...gaz(7.38, 58, 66) }, 'NIV', 'asidozu bekleme');
T('ALS bulber 7,30/66', { dx: dx('nmd'), ...gaz(7.3, 66, 60), F: F('bulbar') }, 'ETT', 'Bulber');
T('GBS FVC 14', { dx: dx('nmacute'), fvc: 14 }, 'ETT');
T('GBS FVC 18', { dx: dx('nmacute'), fvc: 18 }, 'WATCH');
T('GBS FVC 18 + bulber', { dx: dx('nmacute'), fvc: 18, F: F('bulbar') }, 'ETT');
T('GBS FVC 45', { dx: dx('nmacute'), fvc: 45 }, 'O2');
T('GBS FVC bilinmiyor', { dx: dx('nmacute') }, 'WATCH', 'FVC');
T('Kifoskolyoz 7,33/70', { dx: dx('cwd'), RR: 28, SpO2: 86, ...gaz(7.33, 70, 50) }, 'NIV');
T('OHS 7,28/75', { dx: dx('ohs'), h: 165, w: 135, SpO2: 85, RR: 26, dev: 'NC', flow: 3, ...gaz(7.28, 75, 54) }, 'NIV');
T('OHS uykulu 7,37/60', { dx: dx('ohs'), GCS: 14, SpO2: 89, ...gaz(7.37, 60, 58) }, 'NIV');

// --- entübasyon istemiyor ---
T('DNI + KOAH 7,22', { ...K, ...gaz(7.22, 80, 52), F: F('dni') }, 'DNI');
T('DNI + kusma', { ...K, ...gaz(7.18, 85, 52), F: F('dni', 'vomit') }, 'DNI_O2');
T('DNI + arrest', { F: F('dni', 'arrest') }, 'DNI_O2');

// --- veri kalitesi ---
T('Venöz gaz 7,27/68', { ...K, sample: 'v', ...gaz(7.27, 68, 35) }, 'NIV', 'Venöz');
T('İşaretsiz ama venöz', { ...K, RR: 22, SpO2: 93, sample: null, ...gaz(7.36, 48, 31) }, 'INS', 'venöz görünüyor');
T('pH yanlış okunmuş', { ...K, pH: 7.51, pco2: 70, hco3: 30 }, ['O2', 'NIV', 'INS'], 'uyuşmuyor');
T('pH 72,4 (ondalık)', { pH: 72.4 }, 'INS', 'olağan dışı');
T('COHb %28', { cohb: 28, dx: dx('burn'), GCS: 14 }, 'WATCH', 'güvenilmez');
T('K 6,8 uyarısı', { ...K, K: 6.8, GCS: 7, ...gaz(7.1, 100, 55) }, 'ETT', /[Ss]üksinilkolin verme/);

// --- hesap doğrulama ---
const near = (ad, a, b, e) => (Math.abs(a - b) <= e ? pass() : fail(`${ad}: ${a} ≠ ${b}`));
near('PBW erkek 175', pbw('E', 175), 70.6, 0.1);
near('PBW kadın 160', pbw('K', 160), 52.4, 0.1);
near('SpO2 90 → PaO2', pao2FromSpo2(90), 59, 2);
near('SpO2 80 → PaO2', pao2FromSpo2(80), 44.5, 1.5);
near('HCO3 7,40/40', hh(7.4, 40), 24.5, 0.3);
near('HACOR en yüksek', hacor({ HR: 150, pH: 7.1, GCS: 3, pf: 60, RR: 50 }), 25, 0);
near('HACOR sıfır', hacor({ HR: 90, pH: 7.4, GCS: 15, pf: 300, RR: 20 }), 0, 0);
near('HACOR-KOAH en yüksek', hacorCopd({ HR: 150, pH: 7.1, GCS: 3, pf: 60, RR: 50 }), 27, 0);
near('HACOR-KOAH örnek', hacorCopd({ HR: 112, pH: 7.27, GCS: 14, pf: 180, RR: 31 }), 1 + 3 + 2 + 0 + 1, 0);

// --- eksik veri asla ENTÜBASYON/NIMV üretmez ---
for (const k of Object.keys(N)) {
  const c = { ...N, [k]: null };
  const r = evaluate(c);
  RANK[r.level] >= 3 ? fail(`eksik ${k} → ${r.level}`) : pass();
}
// --- rastgele olgular: çökme, NaN, güvenlik sınırları ---
let seed = 20261222;
const rnd = () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (a) => a[Math.floor(rnd() * a.length)];
const U = (lo, hi, d = 0) => (rnd() < 0.12 ? null : +(lo + rnd() * (hi - lo)).toFixed(d));
const levels = {};
for (let i = 0; i < 40000; i++) {
  const c = {
    age: U(18, 95), sex: pick(['E', 'K', null]), h: U(145, 198), w: U(40, 160), SBP: U(60, 220), DBP: U(35, 120), HR: U(40, 170), RR: U(4, 55), SpO2: U(65, 100), GCS: rnd() < 0.7 ? U(13, 15) : U(3, 15),
    dev: pick(['RA', 'NC', 'SM', 'VM', 'NRB', 'HFNO', 'CPAP', 'NIV', 'BVM', null]), flow: U(1, 60), fio2: rnd() < 0.5 ? U(0.21, 1, 2) : null, min: U(0, 900), ipap: U(8, 28), epap: U(4, 10), vte: U(250, 900),
    sample: pick(['a', 'v', null]), pH: U(6.8, 7.6, 2), pco2: U(12, 120), po2: U(30, 250), hco3: U(3, 45), lac: U(0.5, 15, 1), K: U(2.5, 8, 1), Na: U(120, 155), Cl: U(85, 120), glu: U(20, 700), cr: U(0.4, 8, 1), bil: U(0.2, 10, 1), plt: U(10, 400), fvc: U(5, 60), cohb: U(0, 30),
    pH0: U(7, 7.45, 2), hacor0: U(0, 25),
    dx: Object.fromEntries(Object.keys(DX).filter(() => rnd() < 0.12).map((k) => [k, true])),
    F: Object.fromEntries(Object.keys(FIND).filter(() => rnd() < 0.8).map((k) => [k, rnd() < 0.05 ? 'present' : 'absent'])),
  };
  let r;
  try {
    r = evaluate(c);
    const niv = V.nivSettings(r), imv = V.imvSettings(r), hf = V.hfnoSettings(r), o2 = V.o2Settings(r), pr = V.prep(r), fl = V.failList(r);
    levels[r.level] = (levels[r.level] || 0) + 1;
    const txt = JSON.stringify([r.reasons, r.other, r.notes, r.warn, r.hold, r.scores, r.miss, niv, imv, hf, o2, pr, fl]);
    if (/NaN|undefined|Infinity|\[object/.test(txt)) { fail('metinde bozuk değer: ' + txt.match(/.{60}(NaN|undefined|Infinity|\[object).{20}/)?.[0]); break; }
    for (const s of txt.matchAll(/"src":\[([^\]]*)\]/g)) for (const k of s[1].replace(/"/g, '').split(',').filter(Boolean)) if (!SRC[k]) { fail('kaynak yok: ' + k); }
    if (!VERDICT[r.level]) fail('başlık yok: ' + r.level);
    const w = imv.wave;
    if (r.d.pbw && (w.vt / r.d.pbw > 8.2 || w.vt / r.d.pbw < 5.8)) fail(`tidal hacim ${w.vt / r.d.pbw} mL/kg`);
    if (w.rate < 8 || w.rate > 35 || w.peep < 0 || w.peep > 15) fail('hız/PEEP sınır dışı');
    if (60 / w.rate - w.ti < w.ti) fail('ekspiryum inspiryumdan kısa');
    if (!niv.running && (niv.wave.ipap - niv.wave.epap < 5 || niv.wave.ipap > 20 || niv.wave.epap > 10)) fail('NIMV basınç sınırı');
    const P = (k) => c.F[k] === 'present';
    if (P('dni') && ['ETT', 'ETT_NOW'].includes(r.level)) fail('DNI hastasına entübasyon');
    if (HARD.some(P) && ['NIV', 'NIV_ICU', 'DNI'].includes(r.level)) fail('engel varken NIMV: ' + HARD.filter(P) + ' ' + r.level);
    if (['ETT', 'ETT_NOW', 'NIV', 'NIV_ICU', 'HFNO', 'WATCH', 'PTX'].includes(r.level) && !r.reasons.length) fail('gerekçesiz karar ' + r.level);
    if (r.level === 'O2' && r.miss.length) fail('eksik veriyle “gerek yok”');
  } catch (e) { fail('çöktü: ' + e.stack.split('\n').slice(0, 3).join(' ') + JSON.stringify(c).slice(0, 300)); break; }
}
console.log('rastgele olgu dağılımı', levels);
console.log(`\n${ok} geçti, ${bad} kaldı`);
process.exit(bad ? 1 : 0);
