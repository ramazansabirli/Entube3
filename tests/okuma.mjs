// Metin ve Claude çıktısı okuma testleri.  node tests/okuma.mjs
import { labsFromText, clinicalFromText, fromClaude, chooseLabs, toUnit, sampleFromText, mergeStates, joinReads } from '../parse.js';
import { FIND } from '../engine.js';
import { tamir } from '../ocr.js';
let ok = 0, bad = 0;
const sira = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sira(x[k])])) : x);
const eq = (ad, a, b) => (JSON.stringify(sira(a)) === JSON.stringify(sira(b)) ? ok++ : (bad++, console.log(`✗ ${ad}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`)));
const L = (t) => Object.fromEntries(labsFromText(t).map((x) => [x.key, x.v]));
const C = (t) => {
  const r = clinicalFromText(t);
  return { ...Object.fromEntries(Object.entries(r.vals).map(([k, x]) => [k, x.v])), dev: r.dev, sex: r.sex, F: Object.fromEntries(Object.entries(r.F).map(([k, x]) => [k, x.state])), dx: Object.fromEntries(Object.entries(r.dx).map(([k, x]) => [k, x.state])) };
};
// --- laboratuvar ---
eq('tek satır gaz', L('AKG: pH 7,21 pCO2 78 mmHg pO2 52 mmHg HCO3 31 mmol/L Laktat 2,1 mmol/L BE 4,2'), { pH: 7.21, pco2: 78, po2: 52, hco3: 31, be: 4.2, lac: 2.1 });
eq('alt alta', L('pH\n7.24\npCO2\n68.3 mmHg\nHCO3\n28.9'), { pH: 7.24, pco2: 68.3, hco3: 28.9 });
eq('tablo', L('pH | 7.18 | | 7.35 - 7.45\npCO2 | 62.1 | mmHg | 35 - 45\nPotasyum | 5.9 | mmol/L | 3.5 - 5.1\nSodyum | 138 | mmol/L | 136 - 145\nGlukoz | 142 | mg/dL | 74 - 106\nPLT | 212 | 10^3/uL | 150 - 400'), { pH: 7.18, pco2: 62.1, K: 5.9, Na: 138, glu: 142, plt: 212 });
eq('kPa', L('PaCO2 9,3 kPa  PaO2 7,1 kPa'), { pco2: 69.8, po2: 53.3 });
eq('Radiometer', L('pH(T) 7.29\npCO2(T) 58.4 mmHg\ncHCO3-(P,st)c 24.1 mmol/L\nsO2 86.2 %\nFCOHb 1.8 %\ncLac 3.4 mmol/L\ncK+ 4.4 mmol/L\ncNa+ 139 mmol/L\ncCl- 101 mmol/L\ncGlu 188 mg/dL'), { pH: 7.29, pco2: 58.4, hco3: 24.1, so2: 86.2, cohb: 1.8, lac: 3.4, K: 4.4, Na: 139, Cl: 101, glu: 188 });
eq('biyokimya', L('Kreatinin 1,8 mg/dL\nTotal Bilirubin 0,9 mg/dL\nTrombosit 98'), { cr: 1.8, bil: 0.9, plt: 98 });
eq('mikromol', L('Kreatinin 159 umol/L'), { cr: 1.8 });
eq('K kadın değil', L('72 yaş K hasta, K 5,1'), { K: 5.1 });
eq('tarih karışmasın', L('Kontrol 12.10.2026'), {});
eq('referans önce', L('Potasyum 3.5-5.1 6.2 mmol/L'), { K: 6.2 });
eq('örnek türü', [sampleFromText('Venöz kan gazı'), sampleFromText('AKG'), sampleFromText('kan gazı')], ['v', 'a', null]);
eq('birim', [toUnit('fio2', 60).v, toUnit('plt', 98000).v, toUnit('h', 1.72).v], [0.6, 98, 172]);
// --- anamnez ---
const a1 = C('68 yaşında erkek hasta, bilinen KOAH. 2 gündür artan nefes darlığı ve balgam. TA: 145/85 mmHg, nabız 118/dk, solunum sayısı 32/dk, SpO2 %84 (nazal 2 L/dk O2 ile). GKS 14, uykuya meyilli. Yardımcı solunum kaslarını kullanıyor. Kusma, stridor yok. Akciğer grafisinde pnömotoraks saptanmadı. Boy 172 cm, 80 kg.');
eq('KOAH anamnezi', a1, { age: 68, h: 172, w: 80, SBP: 145, DBP: 85, HR: 118, RR: 32, SpO2: 84, GCS: 14, flow: 2, dev: 'NC', sex: 'E', F: { airway: 'absent', vomit: 'absent', ptx: 'absent', distress: 'present' }, dx: { copd: 'present' } });
eq('kısa yaş/cinsiyet', [C('72 y kadın').age, C('72/E hasta').age, C('72/E hasta').sex, C('45Y K').sex, C('45Y K').age, C('3 yıl önce KOAH, 5 y önce op').age, C('TA 72/40').age], [72, 72, 'E', 'K', 45, undefined, undefined]);
const a2 = C('55 y kadın, ateş öksürük. Oda havasında SpO2 78, rezervuarlı maske 15 lt/dk ile SpO2 90. SS: 38. TA 82/45. Bilateral yaygın infiltrasyon mevcut. Noradrenalin infüzyonu başlandı. Pnömoni, septik şok düşünüldü.');
eq('pnömoni', [a2.dev, a2.flow, a2.SpO2, a2.RR, a2.SBP, a2.F.bilat, a2.F.pressor, a2.dx.pneumonia, a2.dx.sepsis], ['NRB', 15, 90, 38, 82, 'present', 'present', 'present', 'present']);
const a3 = C('Araç içi trafik kazası. GKS E1M4V2. Hava yolu koruyamıyor. Anizokori var. Hematemez yok.');
eq('travma', [a3.GCS, a3.F.noprotect, a3.F.hernia, a3.F.vomit, a3.dx.trauma], [7, 'present', 'present', 'absent', 'present']);
const a4 = C('1 saattir BiPAP altında, IPAP 18 EPAP 6 FiO2 %40. SpO2 90. Evde BiPAP kullanıyor. Koopere.');
eq('NIMV altında', [a4.dev, a4.min, a4.ipap, a4.epap, a4.fio2, a4.dx.co2, a4.F.uncoop], ['NIV', 60, 18, 6, 0.4, 'present', 'absent']);
eq('uyku apnesi apne değil', C('Uyku apnesi mevcut, morbid obez.').F, {});
eq('arrest sonrası', [C('Arrest sonrası ROSC sağlandı.').F.arrest, C('Arrest sonrası ROSC sağlandı.').dx.rosc], [undefined, 'present']);
eq('entübasyonu reddediyor', C('Hasta entübasyonu kabul etmiyor.').F.dni, 'present');
eq('olumsuz liste', C('Kusma, hematemez, stridor, ajitasyon yok.').F, { airway: 'absent', vomit: 'absent', uncoop: 'absent' });
eq('kaydedilmemiş', C('Kusma kaydedilmemiş.').F, { vomit: 'nd' });
// --- Claude çıktısı ---
const j = fromClaude({
  labs: [{ test: 'pH', key: 'pH', value: '7,22', unit: '', time: '14:10', sample: 'a', img: 1 }, { test: 'pH', key: 'pH', value: '7,29', unit: '', time: '15:20', sample: 'a', img: 2 }, { test: 'pCO2', key: 'pco2', value: '9.3', unit: 'kPa', time: '15:20', img: 2 }, { key: 'zararli', value: '1' }, { key: 'K', value: '<script>' }],
  patient: { age: 68, sex: 'E', h: 1.72, w: '80' }, vitals: { SBP: 145, DBP: 85, HR: 118, RR: 32, SpO2: 84, GCS: 44 }, support: { device: 'NIV', fio2: 40, min: 60, ipap: 16 },
  dx: [{ key: 'copd', state: 'present', quote: 'KOAH' }, { key: '__proto__', state: 'present' }], findings: [{ key: 'vomit', state: 'absent', quote: 'kusma yok' }, { key: 'airway', state: 'not_documented' }], notes: 'metin', identifiersSeen: true,
});
eq('Claude alanları', [j.labs.length, j.vals.h.v, j.vals.w.v, j.vals.GCS, j.vals.fio2.v, j.dev, Object.keys(j.dx), j.F.vomit.state, j.F.airway.state, j.identity], [3, 172, 80, undefined, 0.4, 'NIV', ['copd'], 'absent', 'nd', true]);
const ch = chooseLabs(j.labs);
eq('en yeni gaz', [ch.cur.pH.v, ch.prev.pH.v, ch.cur.pco2.v], [7.29, 7.22, 69.8]);
eq('saatsiz çelişki', [chooseLabs([{ key: 'pH', v: 7.2 }, { key: 'pH', v: 7.3 }]).cur.pH.conflict, chooseLabs([{ key: 'pH', v: 7.2 }, { key: 'pH', v: 7.2 }]).cur.pH.conflict], [true, false]);
eq('OCR onarımı', tamir('pC02 78 HC03 33 Nat 138 Kt 4,6 (nazal 2 It/dk 02 altında) 1O2'), 'pCO2 78 HCO3 33 Na+ 138 K+ 4,6 (nazal 2 lt/dk O2 altında) 102');
eq('örnek türü satırı', [sampleFromText('Örnek türü : Arter'), sampleFromText('Numune tipi: Venöz')], ['a', 'v']);
eq('infiltrasyon yok', C('İnfiltrasyon izlenmedi.').F, { bilat: 'absent' });
const jr = joinReads([fromClaude({ vitals: { SpO2: 84, HR: 110 }, labs: [{ key: 'pH', value: '7.24' }], notes: 'a', findings: [{ key: 'vomit', state: 'absent', quote: 'x' }] }), fromClaude({ vitals: { SpO2: 92 }, support: { device: 'NIV' }, labs: [{ key: 'pH', value: '7.24' }, { key: 'K', value: '5' }], notes: 'b', identifiersSeen: true })]);
eq('grupları birleştir', [jr.vals.SpO2.v, jr.vals.SpO2.alts, jr.vals.HR.v, jr.dev, jr.text, jr.identity, jr.labs.length, jr.F.vomit.state], [84, [92], 110, 'NIV', 'a\nb', true, 3, 'absent']);
// --- dağınık acil notları ---
eq('duyulmadı = yok', C('Stridor duyulmadı. Kusma izlenmiyor. Pnömotoraks tespit edilmedi.').F, { airway: 'absent', vomit: 'absent', ptx: 'absent' });
eq('tarif etmiyor', C('Yutma güçlüğü tarif etmiyor.').F, { bulbar: 'absent' });
eq('öğürme alınmadı', C('Öğürme refleksi alınmadı.').F, { noprotect: 'present' });
eq('kabul etmiyor = var', C('Entübasyonu kabul etmiyor.').F, { dni: 'present' });
eq('iki SpO2', (() => { const v = clinicalFromText('SpO2 oda havasında 76, 10 lt maske ile 91.').vals.SpO2; return [v.v, v.alts]; })(), [91, [76]]);
eq('SpO2 akımla karışmaz', C('SpO2 88 nazal 4 lt/dk ile. SS 28').SpO2, 88);
eq('boy metre', C('1.70 cm 95 kg').h, 170);
eq('kan gazı (venöz)', sampleFromText('Kan gazı (venöz): pH 7.12'), 'v');
eq('aynı satırda iki gaz', (() => { const { cur, prev } = chooseLabs(labsFromText('Kontrol AKG 15:40 pH:7,19 pCO2:92. Önceki AKG 13:30 pH:7,24 pCO2:84')); return [cur.pH.v, prev.pH.v, cur.pco2.v, prev.pco2.v]; })(), [7.19, 7.24, 92, 84]);
eq('tanı “düşünüldü”', [C('Pnömoni düşünüldü.').dx.pneumonia, C('Pulmoner emboli ekarte edilmeli.').dx.pe, C('Pnömoni? düşünüldü').dx.pneumonia, C('Pulmoner emboli düşünülmedi.').dx.pe], ['present', 'possible', 'possible', 'absent']);
eq('parantezli eksi', C('Kusma (-), hematemez (-), stridor (-)').F, { vomit: 'absent', airway: 'absent' });
eq('artı işareti', C('Anizokori (+). Kusma (+)').F, { hernia: 'present', vomit: 'present' });
eq('aile ve eski öykü', [C('Babasında KOAH var.').dx, C('İnme öyküsü var, 2019’da.').dx.brain, C('Yüksekten düşme öyküsü ile getirildi.').dx.trauma, C('KOAH öyküsü mevcut.').dx.copd], [{}, 'possible', 'present', 'present']);
eq('kardiyotrop zehirlenme', [C('Suisid amaçlı 30 tablet amitriptilin içmiş.').F.cardio, C('EKG’de geniş QRS mevcut.').F.cardio, C('Hipertansiyon için metoprolol kullanıyor.').F.cardio, C('EKG: QRS genişlemesi yok.').F.cardio], ['present', 'present', undefined, 'absent']);
const nt = [];
eq('okuma çelişkisi', [mergeStates({ vomit: { state: 'present', quote: 'a' } }, { vomit: { state: 'absent', quote: 'b' } }, FIND, nt).vomit.state, nt.length], ['conflict', 1]);
for (const x of [null, 5, 'metin', [], { labs: 'x', dx: 5, findings: {}, vitals: [] }]) { try { fromClaude(x); ok++; } catch (e) { bad++; console.log('✗ bozuk çıktı', x, e.message); } }
console.log(`${ok} geçti, ${bad} kaldı`);
process.exit(bad ? 1 : 0);
