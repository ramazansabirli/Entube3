// Entuube 4 — okuma katmanı. Fotoğraf (Claude) veya yapıştırılan metin → form alanları.
// Burada karar verilmez; çıkan her değer hekimin kontrolüne sunulur.
import { RANGE, LABEL, DX, FIND, DEVICES, fmt } from './engine.js';

// ---------------- metin yardımcıları ----------------
export function fold(s) {
  return String(s ?? '')
    .replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().replace(/ı/g, 'i')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[₀-₉]/g, (d) => String(d.charCodeAt(0) - 0x2080))
    .replace(/[⁰¹²³⁴-⁹]/g, (d) => ({ '⁰': '0', '¹': '1', '²': '2', '³': '3' })[d] ?? String(d.charCodeAt(0) - 0x2070))
    .replace(/⁺/g, '+').replace(/[⁻−–—]/g, '-').replace(/[µμ]/g, 'u').replace(/[“”„]/g, '"').replace(/[‘’]/g, "'");
}
const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const has = (v) => typeof v === 'number' && Number.isFinite(v);

// "7,18" → 7.18 · "<0,5" → {v:0.5, cmp:'<'}
export function readNumber(raw) {
  const m = /^([<>≤≥])?\s*(-?\d+(?:[.,]\d+)?)$/.exec(String(raw ?? '').replace(/\s/g, ''));
  if (!m) return null;
  const v = Number(m[2].replace(',', '.'));
  return Number.isFinite(v) ? { v, cmp: m[1] || null } : null;
}

// ---------------- birimler ----------------
export const UNIT = {
  pH: '', pco2: 'mmHg', po2: 'mmHg', hco3: 'mmol/L', be: 'mmol/L', lac: 'mmol/L', so2: '%', cohb: '%', methb: '%',
  K: 'mmol/L', Na: 'mmol/L', Cl: 'mmol/L', glu: 'mg/dL', cr: 'mg/dL', bil: 'mg/dL', plt: '×10³/µL',
  SBP: 'mmHg', DBP: 'mmHg', HR: '/dk', RR: '/dk', SpO2: '%', GCS: '', flow: 'L/dk', fio2: '', min: 'dk', ipap: 'cmH₂O', epap: 'cmH₂O', vte: 'mL',
  age: 'yaş', h: 'cm', w: 'kg', fvc: 'mL/kg', pH0: '', pco20: 'mmHg', RR0: '/dk', hacor0: '',
};
const unitKey = (u) => {
  const s = fold(u).replace(/\s+/g, '');
  if (/^kpa$/.test(s)) return 'kPa';
  if (/^mm\.?hg$|^torr$/.test(s)) return 'mmHg';
  if (/^mg\/?d[l1i]$/.test(s)) return 'mg/dL';
  if (/^umol\/?[l1]$/.test(s)) return 'umol/L';
  if (/^m?mol\/?[l1]$|^meq\/?[l1]$/.test(s)) return 'mmol/L';
  return s || null;
};
// Kanonik birime çevir. Birim yoksa ve değer yalnız öteki birimde makulse yine çevirir ve not düşer.
export function toUnit(key, v, unit) {
  const u = unitKey(unit);
  const inR = (x) => !RANGE[key] || (x >= RANGE[key][0] && x <= RANGE[key][1]);
  let out = v, note = '';
  const conv = (f, from) => { out = v * f; note = `${fmt(v, v % 1 ? (v < 10 ? 2 : 1) : 0)} ${from} çevrildi`; };
  if (key === 'pco2' || key === 'po2' || key === 'pco20') {
    if (u === 'kPa') conv(7.50062, 'kPa’dan');
    else if (!u && v < 8) conv(7.50062, 'kPa varsayılıp');
  } else if (key === 'lac') {
    if (u === 'mg/dL' || (!u && v > 35)) conv(1 / 9.008, 'mg/dL’den');
  } else if (key === 'glu') {
    if (u === 'mmol/L') conv(18.016, 'mmol/L’den');
  } else if (key === 'cr') {
    if (u === 'umol/L' || (!u && v > 30)) conv(1 / 88.4, 'µmol/L’den');
  } else if (key === 'bil') {
    if (u === 'umol/L') conv(1 / 17.1, 'µmol/L’den');
  } else if (key === 'plt') {
    if (v > 2500) out = v / 1000;
  } else if (key === 'fio2') {
    if (v > 1) out = v / 100;
  } else if (key === 'so2' || key === 'SpO2') {
    if (v > 0 && v <= 1) out = v * 100;
  } else if (key === 'h') {
    if (v > 1 && v < 2.5) out = v * 100;
  }
  const dp = key === 'pH' || key === 'pH0' || key === 'fio2' ? 2 : ['K', 'lac', 'cr', 'bil', 'hco3', 'be'].includes(key) ? 1 : out % 1 ? 1 : 0;
  if (note) out = +out.toFixed(dp);
  return { v: out, note, ok: inR(out) };
}

// ---------------- laboratuvar satırları (yapıştırılan metin) ----------------
const NAMES = {
  pH: 'p\\s?h',
  pco2: 'p\\s?[av]?\\s?c\\s?o\\s?2',
  po2: 'p\\s?[av]?\\s?o\\s?2',
  hco3: '(?:c?hco\\s?3|bikarbonat|bicarbonate|sbc)',
  be: '(?:c?be(?:\\s?\\(?(?:ecf|b|vt)\\)?)?|baz\\s(?:acigi|fazlasi)|base\\sexcess|abe|sbe)',
  lac: '(?:laktat|lactate|c?lac)',
  so2: 's\\s?a?\\s?o\\s?2',
  cohb: '(?:f?co\\s?-?hb|karboksihemoglobin)',
  methb: '(?:f?met\\s?-?hb|methemoglobin)',
  K: '(?:potasyum|potassium|c?k\\s?\\+?)',
  Na: '(?:sodyum|sodium|c?na\\s?\\+?)',
  Cl: '(?:klor(?:ur)?|chloride|c?cl\\s?-?)',
  glu: '(?:glukoz|glikoz|glucose|kan\\ssekeri|c?glu)',
  cr: '(?:kreatinin|creatinine|crea|krea|cre|cr)',
  bil: '(?:total\\sbil(?:irubin)?|bilirubin,?\\s?\\(?total\\)?|t\\.?\\s?bil(?:irubin)?)',
  plt: '(?:trombosit|platelet|plt)',
};
const LAB_RE = Object.entries(NAMES).map(([k, n]) => [k, new RegExp(`(?<![a-z0-9])${n}(?![a-z])(?:\\s*-)?(?:\\s*\\([^)]*\\)c?)*\\s*[:=|]*\\s*`, 'g')]);
const NUM = /^([<>]?\s?-?\d+(?:[.,]\d+)?)\s*(kpa|mm\s?hg|mmol\/?l|meq\/?l|mg\/?dl|umol\/?l|%|g\/dl|10\^?3\/?ul|x?10\S*ul)?/;
const TIME = /(?<!\d)([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d|[.,]\d)/;
export const minutesOf = (s) => {
  const m = TIME.exec(String(s ?? ''));
  return m ? +m[1] * 60 + +m[2] : null;
};
const SHORT = new Set(['K', 'Na', 'Cl', 'cr', 'be']); // başka anlama gelebilen kısa adlar: makul değer şart

export function labsFromText(text) {
  const raw = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // "pH" / "7,21" gibi alt alta kopyalanan hücreleri birleştir
  const lines = [];
  for (let i = 0; i < raw.length; i++) {
    let l = raw[i];
    const f = fold(l).replace(/[|\t]/g, ' ').trim();
    const only = LAB_RE.some(([, re]) => ((re.lastIndex = 0), re.exec(f)?.[0].length === f.length && f.length > 0));
    if (only && raw[i + 1] && /^[<>]?\s?-?\d+(?:[.,]\d+)?/.test(raw[i + 1])) l += ' ' + raw[++i];
    lines.push(l);
  }
  const out = [];
  for (const line of lines) {
    const f = fold(line).replace(/[|\t]+/g, ' ').replace(/\s+/g, ' ');
    if (/\bidrar\b|\btit\b|strip/.test(f)) continue; // idrar pH’sı, idrar glukozu
    const clocks = /kan\s*gaz|ornek|saat|numune|akg|vkg/.test(f) ? [...f.matchAll(new RegExp(TIME.source, 'g'))].map((m) => ({ i: m.index, t: +m[1] * 60 + +m[2] })) : [];
    for (const [key, re] of LAB_RE) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(f))) {
        let rest = f.slice(m.index + m[0].length);
        // referans aralığı önce yazılmışsa atla
        const ref = /^[[(]?\s*\d+(?:[.,]\d+)?\s*-\s*\d+(?:[.,]\d+)?\s*[\])]?\s*/.exec(rest);
        if (ref) rest = rest.slice(ref[0].length);
        const n = NUM.exec(rest);
        if (!n) continue;
        const num = readNumber(n[1]);
        if (!num || num.cmp) continue;
        if (/^\s*[/.]\s*\d/.test(rest.slice(n[0].length)) && !n[2]) continue; // tarih, tansiyon
        const t = toUnit(key, num.v, n[2]);
        if (SHORT.has(key) && !t.ok) continue;
        out.push({ key, v: t.v, raw: n[1].trim(), unit: n[2] || '', note: t.note, line: tidy(line).slice(0, 120), time: (clocks.filter((x) => x.i < m.index).pop() ?? clocks[0])?.t ?? null, src: 'metin' });
      }
    }
  }
  return out;
}

// ---------------- Türkçe olumsuzluk / şüphe kuralları ----------------
const NEG = /\b(?:yok|yoktu|yoktur|degil|degildi|negatif|dislandi|ekarte edildi)\b|\b(?:izlen|gorul|gorun|gozlen|saptan|duyul|isitil|edil|rastlan|bulun|dusunul|gelis|ol|tanimla|tarifle|tarif et|ifade et|belirt|eslik et|sikayet et|goster|kullan)(?:m[ae](?:di|mis|kte|z)|m[iu]yor)\w*|\(\s*-\s*\)|(?:^|\s)-\s*(?=$|,|;)/;
const UNC = /\b(?:supheli|suphesi|suphe|olasi|muhtemel|dusunuldu|dusunulmekte|dusunulen|ekarte edilmeli|dislanmali|ayirici tani|olabilir|acisindan|on tani)\b|\?|\br\/o\b/;
const POS = /\b(?:var|vardi|mevcut|mevcuttu|saptandi|saptanmis|izlendi|izleniyor|goruldu|gozlendi|pozitif|tarifliyor|tariflemekte|gelisti|basladi|duyuldu|duyuluyor|alindi)\b|\(\s*\+\s*\)|\+{1,3}/;
const ND = /\b(?:kaydi yok|kaydedilmemis(?:tir)?|kaydedilmedi|belirtilmemis(?:tir)?|belirtilmedi|not edilmemis|bilgi (?:yok|verilmemis)|sorgulanmamis|degerlendirilmemis|degerlendirilmedi|bilinmiyor|degerlendirilemedi)\b/;
const PAST = /\b(?:gecirilmis|daha once|eskiden|\d+\s*(?:yil|ay)\s*once)\b/;

export function sentences(text) {
  const merged = [];
  for (const l of String(text ?? '').replace(/\r/g, '').split('\n').map((x) => x.trim()).filter(Boolean)) {
    const prev = merged[merged.length - 1];
    if (prev && !/[.;!?:]$/.test(prev) && /^[a-zçğıöşü(%+]/.test(l)) merged[merged.length - 1] = prev + ' ' + l;
    else merged.push(l);
  }
  return merged.flatMap((p) => p.split(/(?<=[^\d\s][.;!?])\s+(?=\S)|(?<=\d[.;!?])\s+(?=[A-ZÇĞİÖŞÜ])/)).map((s) => s.trim()).filter(Boolean);
}
const marker = (t) => (ND.test(t) ? 'nd' : NEG.test(t) ? 'absent' : UNC.test(t) ? 'possible' : POS.test(t) ? 'present' : null);
// Tanı sözcüğü eski öyküye veya aileye aitse kesin sayılmaz
const HX = /\b(?:gecirilmis|gecirmis|ozgecmis\w*|eski|sekel\w*|gecmiste|\d+\s*(?:yil|ay)\s*once|(?:19|20)\d\d)\b/;
const KIN = /\b(?:baba|anne|kardes|abla|agabey|amca|dayi|teyze|dede|soygecmis|aile)\w*/;
const ACUTE = new Set(['acpe', 'pneumonia', 'sepsis', 'pe', 'dka', 'nmacute', 'brain', 'rosc', 'anaph', 'tox', 'trauma', 'chest', 'burn']);
const EVENT = new Set(['tox', 'trauma', 'chest', 'burn']); // "düşme öyküsü ile getirildi" güncel olaydır
const BELIEF = /\b(?:dusunuldu|dusunulmekte|dusunulen)\b/;
function polarity(f, i, len) {
  const segs = [];
  const re = /,|;| ama | fakat | ancak | ise | olup | ve /g;
  let last = 0, m;
  while ((m = re.exec(f))) { segs.push([last, m.index]); last = m.index + m[0].length; }
  segs.push([last, f.length]);
  let si = segs.findIndex(([a, b]) => i >= a && i < b);
  if (si < 0) si = segs.length - 1;
  const own = marker(f.slice(i + len, segs[si][1])) ?? marker(f.slice(segs[si][0], i));
  if (own) return own;
  for (let j = si + 1; j < segs.length; j++) {
    const k = marker(f.slice(...segs[j]));
    if (k) return k; // "kusma, stridor, siyanoz yok": listedeki "yok" hepsine uygulanır
  }
  return 'present';
}
const TERMS = [
  ['arrest', /(?:kardiyak|solunum|kardiyopulmoner)\s*arrest\w*|\bgasping\b|ic\s*cekme\s*(?:tarzi\w*|seklinde)?\s*solunum\w*|agonal\s*solunum\w*|(?<!uyku )(?<!uykuda )\bapne(?:ik)?\b(?!\s*sendrom)/, /arrest\w*\s*(?:sonrasi|sonra)|rosc/],
  ['airway', /stridor\w*|anji?yo\s*odem\w*|anjio\s*odem\w*|(?:larinks|larengeal|laringeal|uvula|dil|epiglot)\w*\s*(?:odem|sislig|sisme|sis\b)\w*|ust\s*(?:hava|solunum)\s*yolu\w*\s*(?:obstruks|tikan|odem)\w*|epiglottit\w*|boyun\w*\s*(?:genisleyen\s*)?hematom\w*/],
  ['noprotect', /(?:ogurme|gag|oksuruk|farenks|koruyucu|hava\s*yolu)\w*\s*refleks\w*\s*(?:yok|kayb\w*|alinam\w*|alinma\w*|zayif\w*)|hava\s*yolu\w*\s*(?:koruyam\w*|korunam\w*|guvenli\s*degil|acik\s*degil)/, null, 'present'],
  ['noprotect', /(?:ogurme|gag|koruyucu)\w*\s*refleks\w*\s*(?:var|mevcut|alindi|dogal|korunmus)|hava\s*yolu\w*\s*(?:acik(?!\s*degil)|korunuyor|guvende)/, null, 'absent'],
  ['tired', /solunum\w*\s*(?:durmak\s*uzere|yavasl\w*|yuzeyelles\w*)|bradipne\w*|solunum\s*tukenme\w*|solunum\s*kas\w*\s*(?:yorgunlug|tuken)\w*/],
  ['vomit', /kus(?:ma|tu|uyor|mus)\w*|hematemez\w*|masif\s*hemoptizi\w*|kahve\s*telvesi\w*/],
  ['nomask', /(?:yuz|maksillofasiyal)\w*\s*(?:travma|yanig|yanik|kirig|fraktur|deformite)\w*|maske\w*\s*(?:uygulanam|oturm|tolere\s*edem)\w*/],
  ['shockref', /refrakter\s*sok|(?:sivi|vazopres\w*|noradrenalin|norepinefrin)\w*\s*(?:tedavisine\s*)?(?:ragmen|yanitsiz)\w*|yuksek\s*doz\s*(?:noradrenalin|norepinefrin|vazopres)\w*|ventrikuler\s*(?:tasikardi|fibrilasyon)\w*/],
  ['ptx', /pnomotoraks\w*/, /(?:drene|tup\s*takil|gogus\s*tupu\s*takil)/],
  ['secret', /(?:bol|yogun|asiri)\s*(?:puruler?\w*\s*)?(?:sekresyon|balgam)\w*|(?:sekresyon|balgam)\w*\s*(?:atam\w*|cikaram\w*|bol|yogun)/],
  ['uncoop', /ajit\w*|non\s*-?\s*koopere|koopere\s*degil|(?:nimv|bipap|niv)\w*\s*(?:uyum\s*saglayam|uyumsuz|tolere\s*edem)\w*/],
  ['uncoop', /(?<!non )(?<!non-)koopere(?!\s*degil)/, null, 'absent'],
  ['gisurg', /(?:ozofagus|mide|gastrik|bariatrik|sleeve|ust\s*gis|ust\s*batin)\w*\s*(?:cerrahi|operasyon|ameliyat|rezeksiyon)\w*/],
  ['distress', /yardimci\s*(?:solunum\s*)?kas\w*|(?:interkostal|suprasternal|supraklavikuler|subkostal)\w*\s*(?:retraksiyon|cekilme)\w*|paradoks\w*\s*solunum\w*|cumle\s*(?:kuram|tamamlayam)\w*|kelime\s*kelime|konusam\w*|solunum\s*(?:isi|eforu)\s*art\w*|belirgin\s*(?:dispne|solunum\s*sikinti)\w*|ortopne\w*/],
  ['bilat', /(?:bilateral|iki\s*tarafli|her\s*iki\s*akciger\w*)\s*(?:\S+\s){0,4}?(?:infiltra|opasite|konsolid|buzlu\s*cam|dansite)\w*/],
  ['bilat', /(?:infiltra|konsolid|opasite)\w*\s*(?:alani\s*)?(?:yok|izlenmedi|saptanmadi|gorulmedi)/, null, 'absent'],
  ['pressor', /noradrenalin\w*|norepinefrin\w*|vazopres[oö]r\w*|dopamin\w*|dobutamin\w*|adrenalin\s*infuzyon\w*|inotrop\w*/],
  ['hernia', /herniasyon\w*|anizokori\w*|fiks\s*dilate|deserebre\w*|dekortike\w*|\bkibas\b|cushing\s*(?:yaniti|refleksi|triadi)|orta\s*hat\w*\s*(?:sift|kayma|itilme)\w*/],
  ['seize', /refrakter\s*(?:status|nobet)\w*|status\s*epileptikus\w*|nobet\w*\s*(?:devam\s*ed|suruyor|durdurulam)\w*/],
  ['revers', /postiktal\w*|nalokson\w*|opioid\s*(?:intoks|doz|alim)\w*|flumazenil\w*/],
  ['bulbar', /yutma\s*guclug\w*|yutam\w*|disfaji\w*|bulber\s*(?:tutulum|disfonksiyon|bulgu)\w*|nazone\w*/],
  ['cardio', /genis\s*qrs\w*|qrs\w*\s*(?:genis|uzam)\w*|uzun\s*qt\w*|qtc?\w*\s*uza\w*|(?:trisiklik|amitriptilin|imipramin|klomipramin|verapamil|diltiazem|propranolol|metoprolol|digoksin)\w*[^.]{0,45}(?:alim|icmis|icme|icti|intoks|zehirlen|yuksek\s*doz|tablet\s*al|suisid)\w*/],
  ['dni', /entubasyon\w*\s*(?:kabul\s*etm|istem|redd)\w*|entube\s*edilmek\s*istem\w*|\bdni\b|\bdnr\b|tavan\s*tedavi\w*/],
];
const DXT = [
  ['copd', /\bkoah\w*|kronik\s*obstruktif\w*|\bcopd\b|amfizem\w*/],
  ['asthma', /\bastim\w*|\basthma\b|status\s*astmatikus/],
  ['acpe', /(?:akciger|pulmoner)\s*odem\w*|akut\s*(?:dekompanse\s*)?kalp\s*yetm?ezlig\w*|dekompanse\s*(?:kalp|kky|ky)\w*/],
  ['pneumonia', /pnomoni\w*|zatur+e\w*/],
  ['ards', /\bards\b/],
  ['sepsis', /\bsepsis\w*|septik\s*sok\w*|urosepsis/],
  ['pe', /pulmoner\s*(?:trombo\s*-?\s*)?emboli\w*|\bpte\b|sag\s*(?:kalp|ventrikul)\w*\s*(?:yetm?ezlig|dilat|yuklen)\w*/],
  ['dka', /ketoasidoz\w*|\bdka\b/],
  ['ohs', /obezite\s*-?\s*hipoventilasyon\w*|\bohs\b|\bosas\b|\bouas\b|uyku\s*apne\w*|morbid\s*obez\w*/],
  ['nmd', /\bals\b|amiyotrofik\w*|amyotrofik\w*|duchenne\w*|\bdmd\b|muskuler\s*distrofi\w*/],
  ['nmacute', /guillain\w*|\bgbs\b|m[iy]+asten\w*|botulizm\w*/],
  ['cwd', /kifoskolyoz\w*|skolyoz\w*|gogus\s*duvari\s*deform\w*/],
  ['brain', /(?:travmatik\s*beyin|kafa\s*trav)\w*|intrakranial\w*|intraserebral\w*|\bsak\b|subarak\w*|subdural\w*|epidural\s*hematom\w*|\binme\w*|\bsvo\b|serebrovaskuler\w*|beyin\s*kanama\w*/],
  ['tox', /intoksikasyon\w*|zehirlen\w*|(?:ilac|hap)\s*(?:alimi|icme|icmis|icen)\w*|suisid\w*|ozkiyim\w*|overdoz\w*|organofosfat\w*/],
  ['rosc', /\brosc\b|spontan\s*dolasim\w*|arrest\w*\s*sonrasi/],
  ['trauma', /multi\s*-?\s*travma\w*|coklu\s*travma\w*|trafik\s*kaza\w*|\badtk\b|\baitk\b|yuksekten\s*dus\w*/],
  ['chest', /toraks\s*travma\w*|kot\s*(?:kirik|kirig|fraktur)\w*|yelken\s*gogus|akciger\s*kontuzyon\w*|hemotoraks\w*/],
  ['burn', /\byanik\w*|\byanig\w*|duman\s*inhalasyon\w*|inhalasyon\s*yaralan\w*|\byangin\w*|karbon\s*monoksit\w*/],
  ['anaph', /anafilaks\w*|anji?yo\s*odem\w*|anjio\s*odem\w*/],
  ['immuno', /im+un\s*-?\s*(?:supres|yetm?ezlig)\w*|kemoterapi\w*|notropeni\w*|(?:bobrek|karaciger|kemik\s*iligi)\s*nakl\w*/],
  ['co2', /(?:evde|ev\s*tipi)\s*(?:bipap|nimv|niv|noninvaziv)\w*|kronik\s*(?:hiperkapni|co2)\w*|uzun\s*sureli\s*oksijen\w*|\busot\b|evde\s*(?:oksijen|o2)\w*/],
  ['preg', /\bgebe\b|\bgebelik\w*|\bhamile\w*/],
];
function scan(text, defs) {
  const res = {};
  for (const sent of sentences(text)) {
    const f = fold(sent);
    if (defs === DXT && KIN.test(f)) continue;
    for (const [key, re, skip, fixed] of defs) {
      const g = new RegExp(re.source, 'g');
      let m;
      while ((m = g.exec(f))) {
        if (skip && skip.test(f)) break;
        let st = fixed || polarity(f, m.index, m[0].length);
        if (st === 'present' && PAST.test(f) && !DX[key]) st = 'possible';
        if (st === 'possible' && DX[key] && BELIEF.test(f) && !UNC.test(f.replace(new RegExp(BELIEF.source, 'g'), ''))) st = 'present';
        if (st === 'present' && ACUTE.has(key) && (HX.test(f) || (!EVENT.has(key) && /\boykusu\b/.test(f)))) st = 'possible';
        (res[key] ??= []).push({ st, q: tidy(sent).slice(0, 150) });
        if (fixed) break;
      }
    }
  }
  const out = {};
  for (const [k, xs] of Object.entries(res)) {
    const p = ['present', 'possible', 'absent', 'nd'].map((s) => xs.find((x) => x.st === s)).find(Boolean);
    out[k] = { state: p.st, quote: p.q, mixed: xs.some((x) => x.st === 'present') && xs.some((x) => x.st === 'absent') };
  }
  return out;
}

// ---------------- anamnez metni ----------------
const lastNum = (re, f) => {
  let m, r = null;
  const g = new RegExp(re.source, 'g');
  while ((m = g.exec(f))) r = Number(m[m.length - 1].replace(',', '.'));
  return r;
};
export function identityRisk(text) {
  return /\b(?:tc\s*kimlik|t\.?\s*c\.?\s*(?:no|kimlik)|ad[i]?\s*soyad|hasta\s*(?:adi|numara|no)|protokol\s*(?:no|numara|[:#])|dosya\s*no|dogum\s*tarihi)|\b[1-9]\d{10}\b|\b(?:0\s*)?5\d\d[ -]?\d{3}[ -]?\d\d[ -]?\d\d\b/.test(fold(text));
}
export function clinicalFromText(text) {
  const vals = {}, notes = [];
  const f = fold(text).replace(/\s+/g, ' ');
  if (!f.trim()) return { vals, dx: {}, F: {}, notes, identity: false };
  const put = (k, v, q) => { if (has(v) && RANGE[k] && v >= RANGE[k][0] && v <= RANGE[k][1]) vals[k] = { v, line: q }; };
  // Hasta
  const ages = [...f.matchAll(/\b(\d{1,3})\s*(?:yas\w*|ys|y\/o|y)\b(?!\s*(?:once|dir|boyunca))|\byas\w*\s*[:=]?\s*(\d{1,3})\b|\b(\d{2})\s*\/\s*[ek]\b/g)].map((m) => +(m[1] ?? m[2] ?? m[3])).filter((n) => n > 0 && n < 116);
  if (new Set(ages).size === 1) put('age', ages[0]);
  const sx = /\b(erkek|kadin|bayan)\b/.exec(f);
  const sh = /\b\d{2}\s*(?:\/|y\b|yas\w*)\s*([ek])\b/.exec(f);
  const sex = sx ? (sx[1] === 'erkek' ? 'E' : 'K') : sh ? sh[1].toUpperCase() : null;
  put('h', lastNum(/\b(?:boy\w*\s*[:=]?\s*)(1[.,]\d{2}|\d{3})\b/, f) ?? lastNum(/\b(1\d{2}|2[01]\d)\s*cm\b/, f));
  if (vals.h && vals.h.v < 3) vals.h.v *= 100;
  const hm = lastNum(/\bboy\w*\s*[:=]?\s*(1[.,]\d{2})\b/, f);
  const hs = hm ?? lastNum(/\b(1[.,]\d{2})\s*(?:cm|m|mt|metre)\b/, f);
  if (hs) put('h', Math.round(hs * 100));
  put('w', lastNum(/\b(\d{2,3}(?:[.,]\d)?)\s*(?:kg|kilo)\b/, f));
  // Vital
  const bp = [...f.matchAll(/\b(?:ta|kb|tansiyon\w*|kan\s*basinci|bp)\s*(?:arteriyel)?\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})/g)].pop() || /\b(\d{2,3})\s*\/\s*(\d{2,3})\s*mm\s*hg/.exec(f);
  if (bp) { put('SBP', +bp[1]); put('DBP', +bp[2]); }
  else put('SBP', lastNum(/\b(?:skb|sistolik\s*(?:kan\s*basinci|ta|kb)?|sbp)\s*[:=]?\s*(\d{2,3})\b/, f));
  put('HR', lastNum(/\b(?:nabiz\w*|nb|kta|kalp\s*(?:hizi|atim\s*hizi)|hr)\s*[:=]?\s*(\d{2,3})/, f));
  put('RR', lastNum(/\b(?:ss|dss|solunum\s*(?:sayisi|hizi)|rr|solunum)\s*[:=]?\s*(\d{1,2})(?=\s*(?:\/|dk|dak|,|;|\.|$|\s))/, f));
  // SpO2: aynı cümlede birden çok ölçüm olabilir ("oda havasında 76, maskeyle 91"); en son yazılan alınır, ötekiler seçenek kalır
  const sats = [...f.matchAll(/\b(?:sp\s*o\s*2|sat(?:urasyon\w*)?|o2\s*sat\w*|parmak\s*ucu\s*(?:sat\w*|o2))\s*[:=]?\s*(?:(?:oda\s*hava\w*|o2\s*(?:siz|altinda|ile)|nazal\w*(?:\s*o2)?(?:\s*(?:ile|altinda))?)\s*[:=]?\s*)?%?\s*(\d{2,3})(?!\s*(?:l|lt|litre)\b)([^.;\n]{0,40}?(?:maske\w*|kanul\w*|nazal\w*|o2|oksijen)\s*(?:ile|altinda)\s*%?\s*(\d{2,3})(?!\s*(?:l|lt|litre|\/)))?/g)].flatMap((m) => [m[1], m[3]]).filter(Boolean).map(Number).filter((n) => n >= RANGE.SpO2[0] && n <= RANGE.SpO2[1]);
  if (sats.length) {
    put('SpO2', sats[sats.length - 1]);
    const rest = [...new Set(sats)].filter((n) => n !== sats[sats.length - 1]);
    if (rest.length) vals.SpO2.alts = rest;
  }
  let g = lastNum(/\b(?:gks|gcs|glasgow\w*(?:\s*koma\s*(?:skalasi|skoru))?)\s*[:=]?\s*(\d{1,2})\b/, f);
  const emv = /\be\s*([1-4])\s*[-,/]?\s*m\s*([1-6])\s*[-,/]?\s*v\s*([1-5])\b|\be\s*([1-4])\s*[-,/]?\s*v\s*([1-5])\s*[-,/]?\s*m\s*([1-6])\b/.exec(f);
  if (emv) g = +(emv[1] ?? emv[4]) + +(emv[2] ?? emv[6]) + +(emv[3] ?? emv[5]);
  put('GCS', g);
  // Destek: metinde en son anılan
  const DEV = [
    ['IMV', /entube\s*(?:edildi|edilmis|geldi|getirildi|halde|hasta|olarak)|mekanik\s*ventilat\w*\s*(?:bagli|altinda)/g],
    ['NIV', /(?<!evde )(?<!ev tipi )\b(?:nimv|niv|bipap|bpap|non\s*-?\s*invaziv\w*(?:\s*(?:mekanik\s*)?ventilasyon)?)\b(?:'?\w*)?\s*(?:mv\s*)?(?:altinda|uygulan\w*|baslan\w*|basla\w*|takil\w*|ile|alti\w*|devam\w*|1\.|\d)/g],
    ['CPAP', /\bcpap\b\s*(?:altinda|uygulan\w*|baslan\w*|ile|\d)/g],
    ['HFNO', /\bhfn[oc]\b|\bhfot\b|yuksek\s*akim\w*\s*(?:nazal\s*)?(?:o2|oksijen|kanul)\w*/g],
    ['NRB', /re[sz]ervuar\w*|non\s*-?\s*rebreath\w*/g],
    ['VM', /venturi\w*/g],
    ['NC', /nazal\s*(?:o2|oksijen|kanul)\w*|\bnazal\b(?=[^.]{0,12}\d\s*(?:l|lt)\b)|\d\s*(?:l|lt)(?:\/dk)?\s*nazal/g],
    ['SM', /(?:basit|yuz|oksijen|o2)\s*maske\w*|maske\w*\s*(?:ile\s*)?(?:o2|oksijen)|\d\s*(?:l|lt)(?:\/dk)?\s*(?:o2\s*|oksijen\s*)?maske/g],
    ['BVM', /\bambu\w*|balon\s*maske\w*/g],
    ['RA', /oda\s*hava\w*|oksijensiz|o2\s*(?:almiyor|siz)/g],
  ];
  let dev = null, at = -1;
  for (const [k, re] of DEV) for (const m of f.matchAll(re)) if (m.index > at || (m.index === at && k !== 'SM')) { dev = k; at = m.index; }
  if (dev) {
    const near = f.slice(Math.max(0, at - 30), at + 60);
    const fl = /(\d{1,2}(?:[.,]\d)?)\s*(?:l|lt|litre)(?:\s*\/?\s*(?:dk|dak|min))?\b/.exec(near);
    if (fl && dev !== 'RA') put('flow', Number(fl[1].replace(',', '.')));
  }
  const fi = lastNum(/\bfi\s*o\s*2\s*[:=]?\s*%?\s*(\d{1,3}(?:[.,]\d+)?)/, f);
  if (has(fi)) put('fio2', fi > 1 ? fi / 100 : fi);
  put('ipap', lastNum(/\bipap\s*[:=]?\s*(\d{1,2})\b/, f));
  put('epap', lastNum(/\b(?:epap|peep)\s*[:=]?\s*(\d{1,2})\b/, f));
  const du = /(\d{1,3})\s*(saat|sa|dk|dakika)\w*\s*(?:boyunca\s*|suredir\s*)?(?:nimv|bipap|hfno|hfnc|cpap)|(?:nimv|bipap|hfno|hfnc|cpap)\w*\s*(?:\S+\s){0,4}?(\d{1,3})\s*(saat|sa|dk|dakika)|(?:nimv|bipap|hfno|hfnc|cpap)\w*\s*(\d{1,2})\.\s*saat/.exec(f);
  if (du) put('min', +(du[1] ?? du[3] ?? du[5]) * (/^s/.test(du[2] ?? du[4] ?? 'saat') ? 60 : 1));
  const vc = /\b(?:fvc|vital\s*kapasite|vk)\s*[:=]?\s*(\d{1,2}(?:[.,]\d)?)\s*ml\s*\/\s*kg/.exec(f);
  if (vc) put('fvc', Number(vc[1].replace(',', '.')));
  const F = {}, dx = {};
  for (const [k, r] of Object.entries(scan(text, TERMS))) F[k] = r;
  for (const [k, r] of Object.entries(scan(text, DXT))) dx[k] = r;
  if (F.uncoop && dx.tox && F.uncoop.state === 'nd') delete F.uncoop;
  return { vals, sex, dev, dx, F, notes, identity: identityRisk(text) };
}
export function sampleFromText(text) {
  const f = fold(text);
  const s = /(?:ornek|numune|sample)\s*(?:turu|tipi|type)?\s*[:=]?\s*(arter|ven)/.exec(f);
  if (s) return s[1] === 'ven' ? 'v' : 'a';
  const g = /kan\s*gaz\w*\s*[:(\-]*\s*(arter|ven)/.exec(f);
  if (g) return g[1] === 'ven' ? 'v' : 'a';
  if (/venoz\s*kan\s*gaz|\bvkg\b|\bvbg\b/.test(f)) return 'v';
  if (/arter\w*\s*kan\s*gaz|\bakg\b|\babg\b/.test(f)) return 'a';
  return null;
}

// ---------------- Claude çıktısını denetle (yalnız beyaz listedeki alanlar) ----------------
const LABK = Object.keys(NAMES);
const VITK = ['SBP', 'DBP', 'HR', 'RR', 'SpO2', 'GCS'];
const SUPK = ['flow', 'fio2', 'min', 'ipap', 'epap', 'vte'];
const PATK = ['age', 'h', 'w', 'fvc'];
export function fromClaude(json) {
  const o = json && typeof json === 'object' && !Array.isArray(json) ? json : {};
  const str = (x, n = 160) => (typeof x === 'string' || typeof x === 'number' ? String(x).slice(0, n) : '');
  const labs = [];
  for (const l of Array.isArray(o.labs) ? o.labs.slice(0, 120) : []) {
    const key = str(l?.key, 12);
    if (!LABK.includes(key)) continue;
    const raw = str(l.value, 16).trim();
    const n = readNumber(raw);
    if (!n) continue;
    const t = toUnit(key, n.v, str(l.unit, 16));
    labs.push({
      key, v: t.v, raw, unit: str(l.unit, 16), note: [t.note, n.cmp ? `sonuç ${n.cmp} işaretli` : ''].filter(Boolean).join('; '), line: str(l.test, 60) + ' ' + raw,
      time: minutesOf(str(l.time, 24)), sample: ['a', 'v'].includes(l.sample) ? l.sample : null, img: Number.isInteger(l.img) ? l.img : null, unsure: l.unsure === true || !!n.cmp, src: 'claude',
    });
  }
  const vals = {};
  const grab = (obj, keys) => {
    for (const k of keys) {
      const x = obj?.[k];
      const n = typeof x === 'number' ? { v: x } : typeof x === 'string' ? readNumber(x) : null;
      if (!n) continue;
      const v = toUnit(k, n.v, '').v;
      if (v >= RANGE[k][0] && v <= RANGE[k][1]) vals[k] = { v, src: 'claude' };
    }
  };
  grab(o.patient, PATK);
  grab(o.vitals, VITK);
  grab(o.support, SUPK);
  const pick = (list, dict) => {
    const out = {};
    for (const x of Array.isArray(list) ? list.slice(0, 80) : []) {
      const k = str(x?.key, 20);
      if (!Object.hasOwn(dict, k)) continue;
      const st = { present: 'present', absent: 'absent', possible: 'possible', not_documented: 'nd', unknown: 'nd' }[x.state];
      if (st) out[k] = { state: st, quote: str(x.quote, 150), src: 'claude' };
    }
    return out;
  };
  const dev = str(o.support?.device, 6);
  return {
    labs, vals, sex: o.patient?.sex === 'E' || o.patient?.sex === 'K' ? o.patient.sex : null,
    dev: Object.hasOwn(DEVICES, dev) ? dev : null,
    dx: pick(o.dx, DX), F: pick(o.findings, FIND),
    text: str(o.notes, 20000), identity: o.identifiersSeen === true,
  };
}

// ---------------- birleştirme ----------------
// Çok fotoğraf gruplar halinde okunur; grupların sonuçlarını tek okumaya indirir.
export function joinReads(rs, notes = []) {
  const out = { labs: [], vals: {}, sex: null, dev: null, dx: {}, F: {}, text: '', identity: false };
  for (const r of rs) {
    out.labs.push(...r.labs);
    for (const [k, x] of Object.entries(r.vals)) {
      const y = out.vals[k];
      if (!y) out.vals[k] = { ...x };
      else if (Math.abs(y.v - x.v) > 0.011) (y.alts ??= []).push(x.v);
    }
    for (const [k, ad] of [['sex', 'Cinsiyet'], ['dev', 'Solunum desteği']]) {
      if (out[k] && r[k] && out[k] !== r[k]) notes.push(`${ad} fotoğraflarda farklı geçiyor. Kontrol et.`);
      out[k] ??= r[k];
    }
    out.dx = mergeStates(out.dx, r.dx, DX, notes);
    out.F = mergeStates(out.F, r.F, FIND, notes);
    out.text = [out.text, r.text].filter(Boolean).join('\n');
    out.identity ||= r.identity;
  }
  return out;
}
// Aynı testin birden çok sonucu: saati en yeni olan kullanılır; saat yoksa ilk değer + seçenekler.
export function chooseLabs(labs) {
  const by = {};
  for (const l of labs) (by[l.key] ??= []).push(l);
  const cur = {}, prev = {}, notes = [];
  for (const [k, xs0] of Object.entries(by)) {
    const xs = xs0.filter((x, i) => xs0.findIndex((y) => y.v === x.v && y.time === x.time) === i);
    const timed = xs.length > 1 && xs.every((x) => has(x.time)) && new Set(xs.map((x) => x.time)).size > 1;
    const s = timed ? [...xs].sort((a, b) => b.time - a.time) : xs;
    const alts = [...new Map(s.slice(1).filter((x) => x.v !== s[0].v).map((x) => [x.v, x])).values()].slice(0, 3);
    cur[k] = { ...s[0], alts, conflict: !timed && alts.length > 0 };
    if (timed && s[1].v !== s[0].v) prev[k] = s[1];
  }
  const multi = Object.entries(cur).filter(([, x]) => x.conflict).map(([k]) => LABEL[k]);
  if (multi.length) notes.push(`Birden çok sonuç var ve saati okunamadı: ${multi.join(', ')}. Güncel değeri seç.`);
  return { cur, prev, notes };
}
// Metin taramasını (b) Claude okumasıyla (a) birleştir: uyuşmazlıkta "bilinmiyor" + not
export function mergeStates(a, b, dict, notes) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const u = out[k];
    if (!u || (u.state === 'nd' && v.state !== 'nd')) out[k] = v;
    else if (['present', 'absent'].includes(u.state) && ['present', 'absent'].includes(v.state) && u.state !== v.state) {
      out[k] = { state: 'conflict', quote: [u.quote, v.quote].filter(Boolean).join(' / ') };
      notes.push(`${dict[k].tr ?? dict[k]}: iki okuma farklı (var / yok). Metne bakıp seç.`);
    }
  }
  return out;
}
