// Entuube 4 — sayfa: fotoğraf/metin → hekim kontrolü → karar motoru → ventilatör ekranı.
import { evaluate, DEVICES, DX, FIND, GROUPS, LABEL, RANGE, VERDICT, VERSION, SRC, fmt } from './engine.js';
import { nivSettings, hfnoSettings, o2Settings, imvSettings, failList, prep, PEEP_TABLE } from './vent.js';
import { readNumber, UNIT, labsFromText, clinicalFromText, sampleFromText, fromClaude, joinReads, chooseLabs, mergeStates } from './parse.js';
import { ORNEKLER, FOTOLAR } from './ornekler.js';
import { claudePrompt } from './istem.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const has = (v) => typeof v === 'number' && Number.isFinite(v);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const go = (el, block = 'start') => el?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block });

// ---------------- alanlar ----------------
const VITAL = ['RR', 'SpO2', 'HR', 'SBP', 'DBP', 'GCS'];
const SUP = { RA: [], NC: ['flow'], SM: ['flow'], NRB: ['flow'], BVM: ['flow'], VM: ['fio2'], HFNO: ['flow', 'fio2', 'min'], CPAP: ['epap', 'fio2', 'min'], NIV: ['ipap', 'epap', 'fio2', 'min', 'vte'], IMV: ['fio2'] };
const GAS = ['pH', 'pco2', 'po2', 'hco3', 'lac'];
const PREV = ['pH0', 'pco20', 'RR0', 'hacor0'];
const BODY = ['age', 'h', 'w'];
const LAB = ['glu', 'K', 'Na', 'Cl', 'cr', 'bil', 'plt', 'so2', 'cohb', 'methb'];
const NAME = { ...LABEL, RR: 'Solunum', SBP: 'Sistolik', DBP: 'Diyastolik', flow: 'O₂ akımı', min: 'Ne zamandır', vte: 'Ekshale VT', epap: 'EPAP / PEEP', pH0: 'Önceki pH', pco20: 'Önceki PaCO₂', RR0: 'Önceki sol.', hacor0: 'Önceki HACOR', plt: 'Trombosit', bil: 'T. bilirubin' };
const UN = { ...UNIT, fio2: '%', plt: 'bin' };
const DP = { pH: 2, pH0: 2, lac: 1, K: 1, cr: 1, bil: 1, hco3: 1, vte: 0 };
const show = (k, v) => (!has(v) ? '' : k === 'fio2' ? fmt(v * 100) : fmt(v, v % 1 === 0 && !['pH', 'pH0'].includes(k) ? 0 : (DP[k] ?? (v % 1 ? 1 : 0))));

const blank = () => ({
  v: {}, // alan → {v, raw, src:'auto'|'user'|'prev', q, note, alts, warn}
  sex: null, dev: null, sample: null, by: {}, // by: hangi seçim fotoğraftan geldi
  dx: {}, F: {}, // {state, src, q, hint}
  text: '', msgs: [], open: false, auto: false, ok: false, demo: null, tab: null, force: false, ask: false,
  og: { A: true, C: true, B: false, D: false, L: false },
});
let S = blank();
let R = null;
let imgs = []; // {id, name, canvas, masks:[[x,y,w,h]], url, done}

// ---------------- görüntüler ----------------
async function decode(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const k = Math.min(1, 2800 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
function masked(im, max = 1e9) {
  const k = Math.min(1, max / Math.max(im.canvas.width, im.canvas.height));
  const c = document.createElement('canvas');
  c.width = Math.round(im.canvas.width * k);
  c.height = Math.round(im.canvas.height * k);
  const g = c.getContext('2d');
  g.drawImage(im.canvas, 0, 0, c.width, c.height);
  g.fillStyle = '#000';
  for (const [x, y, w, h] of im.masks) g.fillRect(x * c.width, y * c.height, w * c.width, h * c.height);
  return c;
}
const blobOf = (c, q = 0.9) => new Promise((r) => c.toBlob(r, 'image/jpeg', q));
let uid = 0;
async function addImages(list) {
  for (const x of list) {
    const file = typeof x === 'string' ? null : x;
    if (file && !file.type.startsWith('image/') && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)) {
      say(`“${file.name}” bir görüntü değil. Fotoğraf veya ekran görüntüsü ekle.`, 'w1');
      continue;
    }
    const url = file ? URL.createObjectURL(file) : x;
    try {
      const im = { id: 'g' + ++uid, name: file?.name || x, masks: [], canvas: await decode(url), done: false };
      im.url = masked(im, 420).toDataURL('image/jpeg', 0.8);
      imgs.push(im);
    } catch {
      say(`“${file?.name || x}” açılamadı. JPEG veya PNG olarak yeniden dene.`, 'w1');
    } finally {
      if (file) URL.revokeObjectURL(url);
    }
  }
  thumbs();
}
function thumbs() {
  $('#ths').innerHTML = imgs
    .map((im, i) => `<div class="th" data-i="${im.id}"><button type="button" data-act="view" aria-label="${i + 1}. fotoğrafı büyüt"><img alt="" src="${im.url}"></button>
      <p>${i + 1}. foto${im.done ? ', okundu' : ''}${im.masks.length ? `, ${im.masks.length} alan karartıldı` : ''}</p>
      <div><button type="button" data-act="mask">Karart</button><button type="button" data-act="drop">Çıkar</button></div></div>`)
    .join('');
  readBtn();
}
const say = (t, cls = '') => ($('#readMsg').innerHTML = t ? `<div class="msg ${cls}">${esc(t)}</div>` : '');

// Karartma ekranı
let mk = null, drag = null;
const mc = $('#mc');
const geom = () => {
  const r = mc.getBoundingClientRect(), W = mk.canvas.width, H = mk.canvas.height, s = Math.min(r.width / W, r.height / H);
  return { r, W: W * s, H: H * s, x: (r.width - W * s) / 2, y: (r.height - H * s) / 2 };
};
function drawMask() {
  const p = devicePixelRatio || 1, q = geom();
  mc.width = q.r.width * p;
  mc.height = q.r.height * p;
  const g = mc.getContext('2d');
  g.scale(p, p);
  g.drawImage(mk.canvas, q.x, q.y, q.W, q.H);
  g.fillStyle = '#000';
  for (const [x, y, w, h] of mk.masks) g.fillRect(q.x + x * q.W, q.y + y * q.H, w * q.W, h * q.H);
  if (drag) {
    g.fillStyle = '#c42b2b99';
    g.fillRect(Math.min(drag[0], drag[2]), Math.min(drag[1], drag[3]), Math.abs(drag[2] - drag[0]), Math.abs(drag[3] - drag[1]));
  }
}
const at = (e) => { const r = mc.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
mc.addEventListener('pointerdown', (e) => { drag = [...at(e), ...at(e)]; mc.setPointerCapture(e.pointerId); });
mc.addEventListener('pointermove', (e) => { if (drag) { [drag[2], drag[3]] = at(e); drawMask(); } });
const endDrag = () => {
  if (!drag) return;
  const q = geom(), lim = (n) => Math.max(0, Math.min(1, n));
  const x0 = lim((Math.min(drag[0], drag[2]) - q.x) / q.W), x1 = lim((Math.max(drag[0], drag[2]) - q.x) / q.W);
  const y0 = lim((Math.min(drag[1], drag[3]) - q.y) / q.H), y1 = lim((Math.max(drag[1], drag[3]) - q.y) / q.H);
  if (x1 - x0 > 0.01 && y1 - y0 > 0.005) mk.masks.push([x0, y0, x1 - x0, y1 - y0]);
  drag = null;
  drawMask();
};
mc.addEventListener('pointerup', endDrag);
mc.addEventListener('pointercancel', () => { drag = null; drawMask(); });
$('#mUndo').onclick = () => { mk.masks.pop(); drawMask(); };
$('#mDone').onclick = () => {
  mk.url = masked(mk, 420).toDataURL('image/jpeg', 0.8);
  mk.done = false;
  mk = null;
  $('#mask').hidden = true;
  thumbs();
};
addEventListener('resize', () => mk && drawMask());
function openView(im, i) {
  $('#vImg').src = masked(im, 2200).toDataURL('image/jpeg', 0.9);
  $('#vCap').textContent = `${i + 1}. fotoğraf`;
  $('#vBox').classList.remove('x2');
  $('#vZoom').textContent = 'Büyüt';
  $('#view').hidden = false;
  $('#vClose').focus();
}
$('#vClose').onclick = () => { $('#view').hidden = true; $('#vImg').removeAttribute('src'); };
$('#vZoom').onclick = () => ($('#vZoom').textContent = $('#vBox').classList.toggle('x2') ? 'Küçült' : 'Büyüt');

// ---------------- okuma ----------------
let sample = null; // claude.ai: fotoğrafı Claude okur
let lims = null;
let mode = 'bekle'; // 'claude' | 'ocr' | 'yok' | 'bekle'
let busy = null;
const prog = (t, f) => {
  $('#pr').hidden = t == null;
  if (t == null) return;
  $('#prT').textContent = t;
  $('#prB').style.width = Math.round(Math.min(1, f) * 100) + '%';
};
$('#stop').onclick = () => busy?.abort();
const SUB = {
  bekle: 'Claude bağlantısı kuruluyor. Beklemeden metni yapıştırabilir ya da değerleri elle girebilirsin.',
  claude: 'Fotoğrafı Claude okur; görüntü bunun için Claude hesabına gönderilir. Ad, TC ve protokol numarasını önce Karart ile kapat.',
  ocr: 'Fotoğraf bu cihazda okunur, hiçbir yere gönderilmez. Basılı metin içindir; el yazısını okuyamaz. İlk kullanımda okuma dosyaları iner.',
  yok: 'Bu görünümde fotoğraf okunamıyor. Aşağıdan metni yapıştır ya da değerleri elle gir.',
};
function readBtn(why) {
  $('#read').disabled = !!busy || !imgs.length || !['claude', 'ocr'].includes(mode);
  $('#read').textContent = busy ? 'Okunuyor…' : imgs.length > 1 ? `${imgs.length} fotoğrafı oku` : 'Fotoğrafı oku';
  $('#readText').disabled = !!busy;
  $('#readSub').textContent = why || SUB[mode];
  if (mode === 'yok') $('#pasteBox').open = true;
}
const CERR = {
  not_granted: 'Claude ile okumaya izin verilmedi. Metni yapıştır ya da elle gir.',
  sampling_disabled: 'Bu hesapta Claude ile okuma kapalı.',
  not_declared: 'Bu sürümde Claude ile okuma açık değil.',
  capability_disabled: 'Bu görünümde Claude ile okuma kullanılamıyor.',
  capability_removed: 'Uygulama sürümün Claude ile okumayı desteklemiyor.',
  images_unavailable: 'Bu görünümde Claude’a fotoğraf gönderilemiyor.',
  rate_limited: 'Claude kullanım sınırına ulaşıldı. Biraz sonra dene; acilse değerleri elle gir.',
  session_expired: 'Claude oturumunun süresi doldu. Yeniden giriş yap.',
  image_rejected: 'Fotoğraf kabul edilmedi. Başka bir fotoğraf ya da ekran görüntüsü dene.',
  refused: 'Claude bu fotoğrafı işlemedi. Metni yapıştır ya da elle gir.',
  empty_completion: 'Yanıt boş geldi. Tekrar dene.',
  invalid_json: 'Yanıt çözülemedi. Tekrar dene.',
  upstream_error: 'Bağlantı hatası. Tekrar dene.',
};
const FATAL = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed', 'images_unavailable'];

// Uzun ekran görüntüsü küçültülünce okunmaz: üst üste binen parçalara böl.
async function tiles(limit) {
  const out = [], own = [];
  for (const [i, im] of imgs.entries()) {
    const c = masked(im, 3000), { width: w, height: h } = c, th = Math.round(w * 1.35);
    if (h <= th * 1.15) { out.push(await blobOf(c)); own.push(i + 1); continue; }
    for (let y = 0; y < h; y += Math.round(th * 0.88)) {
      const hh = Math.min(th, h - y);
      if (hh < th * 0.25 && y > 0) break;
      const t = document.createElement('canvas');
      t.width = w;
      t.height = hh;
      t.getContext('2d').drawImage(c, 0, y, w, hh, 0, 0, w, hh);
      out.push(await blobOf(t));
      own.push(i + 1);
      if (y + hh >= h) break;
    }
  }
  if (out.length <= limit) return { out, own };
  const whole = [];
  for (const im of imgs) whole.push(await blobOf(masked(im, 3000)));
  return { out: whole, own: whole.map((_, i) => i + 1) };
}

async function readPhotos() {
  if (busy || !imgs.length) return;
  busy = new AbortController();
  say('');
  readBtn();
  try {
    const paste = $('#paste').value.trim();
    if (mode === 'claude') {
      prog('Fotoğraflar hazırlanıyor', 0.05);
      const max = lims?.maxCount ?? 4; // tek istekte gönderilebilen fotoğraf sayısı
      const { out, own } = await tiles(max * 3);
      const turn = Math.ceil(out.length / max), rs = [], notes = [];
      for (let i = 0; i < turn; i++) {
        const part = out.slice(i * max, (i + 1) * max), ad = turn > 1 ? `Claude okuyor (${i + 1}/${turn})` : 'Claude okuyor';
        prog(ad, (i + 0.2) / turn);
        const json = await sample.json(claudePrompt(part.length), {
          images: part, signal: busy.signal, modelTier: 'default',
          onText: ({ text }) => prog(ad, (i + Math.min(0.95, 0.25 + text.length / 5000)) / turn),
        });
        const r = fromClaude(json);
        for (const l of r.labs) l.img = l.img ? own[i * max + l.img - 1] ?? null : null;
        rs.push(r);
      }
      const c = joinReads(rs, notes);
      if (c.identity) notes.unshift('Fotoğrafta kimlik bilgisi vardı. Bir dahaki sefere göndermeden önce karart.');
      if (!applyRead(c, [c.text, paste].filter(Boolean).join('\n'), notes)) throw { code: 'bos' };
    } else {
      const { ocr } = await import('./ocr.js');
      let text = '';
      for (const [i, im] of imgs.entries()) {
        text += '\n' + (await ocr(masked(im, 2600), (f) => prog(`${i + 1}. fotoğraf okunuyor`, (i + f) / imgs.length), busy.signal));
        if (busy.signal.aborted) throw { code: 'cancelled' };
      }
      if (!applyRead(null, [text.trim(), paste].filter(Boolean).join('\n'))) throw { code: 'bos' };
    }
    imgs.forEach((im) => (im.done = true));
    opened();
  } catch (e) {
    const code = e?.code;
    if (code === 'cancelled' || e?.name === 'AbortError') say('Okuma durduruldu.');
    else if (code === 'bos') say('Fotoğraftan değer okunamadı. Daha yakından, düz ve ışıklı bir fotoğraf dene ya da değerleri elle gir.', 'w1');
    else {
      say(CERR[code] || `Fotoğraf okunamadı (${e?.message || code || 'bilinmeyen hata'}). Tekrar dene ya da değerleri elle gir.`, 'w1');
      if (FATAL.includes(code)) { mode = 'yok'; }
    }
  } finally {
    busy = null;
    prog(null);
    thumbs();
  }
}
function readPasted() {
  const t = $('#paste').value.trim();
  if (!t) return say('Önce metni yapıştır.', 'w1');
  if (!applyRead(null, t)) return say('Metinde tanınan bir değer yok. Örnek: “pH 7,24 pCO2 78 HCO3 33, solunum 32/dk, SpO2 84”.', 'w1');
  say('');
  opened();
}
function opened() {
  S.open = true;
  renderAll();
  go($('#s2'));
}

// Okunanı forma işle. c: Claude çıktısı (yoksa null), text: serbest metin. Döner: alınan veri sayısı
function applyRead(c, text, extra = []) {
  const t = clinicalFromText(text);
  const msgs = [...extra];
  const manual = Object.fromEntries(Object.entries(S.v).filter(([, x]) => x.src === 'user' && has(x.v)));
  const inR = (l) => l.v >= RANGE[l.key][0] && l.v <= RANGE[l.key][1];
  const { cur, prev, notes } = chooseLabs([...(c?.labs || []), ...labsFromText(text).filter(inR)]);
  msgs.push(...notes);
  const v = {};
  let n = 0;
  for (const [k, l] of Object.entries(cur)) {
    if (!RANGE[k] || k === 'be') continue;
    const q = [l.note && l.line && `“${l.line}”`, has(l.time) && clock(l.time)].filter(Boolean).join(', ');
    v[k] = { v: l.v, src: 'auto', q, img: l.img || null, note: l.note, alts: l.alts.map((a) => ({ v: a.v, t: has(a.time) ? clock(a.time) : '' })), warn: l.unsure || l.conflict || !inR(l) };
    n++;
  }
  if (prev.pH) v.pH0 = { v: prev.pH.v, src: 'auto', q: clock(prev.pH.time) };
  if (prev.pco2) v.pco20 = { v: prev.pco2.v, src: 'auto', q: clock(prev.pco2.time) };
  for (const k of new Set([...Object.keys(c?.vals || {}), ...Object.keys(t.vals)])) {
    const a = c?.vals[k], b = t.vals[k], x = a || b;
    const alts = (a?.alts || []).map((w) => ({ v: w, t: 'başka foto' }));
    if (!a) for (const w of b.alts || []) alts.push({ v: w, t: 'metinde' });
    if (a && b && Math.abs(a.v - b.v) > 0.011 && !alts.some((w) => Math.abs(w.v - b.v) < 0.011)) alts.push({ v: b.v, t: 'metinde' });
    v[k] = { v: x.v, src: 'auto', alts, warn: alts.length > 0 };
    n++;
  }
  S.v = { ...v, ...manual };
  const pick = (k, a, b, lab) => {
    if (S.by[k] === 'user' && S[k]) return;
    if (a && b && a !== b) msgs.push(`${lab}: fotoğraf ve metin farklı okundu. Kontrol et.`);
    S[k] = a || b || null;
    S.by[k] = S[k] ? 'auto' : null;
    if (S[k]) n++;
  };
  pick('sex', c?.sex, t.sex, 'Cinsiyet');
  pick('dev', c?.dev, t.dev, 'Solunum desteği');
  pick('sample', cur.pH?.sample || cur.pco2?.sample, sampleFromText(text), 'Kan gazı türü');
  const F = mergeStates(c?.F || {}, t.F, FIND, msgs);
  const dx = mergeStates(c?.dx || {}, t.dx, DX, msgs);
  for (const [src, dst] of [[F, S.F], [dx, S.dx]]) {
    for (const k of Object.keys(dst)) if (dst[k].src === 'auto') delete dst[k];
    for (const [k, x] of Object.entries(src)) {
      if (dst[k]?.src === 'user') continue;
      const sure = x.state === 'present' || x.state === 'absent';
      dst[k] = { state: sure ? x.state : null, src: 'auto', q: x.quote, hint: sure ? null : x.state };
      n++;
    }
  }
  for (const g of ['B', 'D']) if (Object.entries(S.F).some(([k, x]) => FIND[k].g === g && (x.state === 'present' || x.hint))) S.og[g] = true;
  if (LAB.some((k) => S.v[k])) S.og.L = true;
  if (t.identity && !c) msgs.push('Metinde kimlik bilgisi olabilir (ad, TC, protokol no). Paylaşmadan önce sil.');
  Object.assign(S, { text, msgs: [...new Set(msgs)], auto: true, ok: false, demo: null, tab: null, force: false });
  return n;
}
const clock = (m) => (has(m) ? `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` : '');

// ---------------- form ----------------
const HINT = { possible: 'Metinde şüpheli geçiyor: ', nd: 'Metinde kaydedilmemiş: ', conflict: 'İki okuma farklı: ' };
function field(k) {
  const x = S.v[k] || {};
  const raw = x.raw ?? show(k, x.v);
  const out = has(x.v) && (x.v < RANGE[k][0] || x.v > RANGE[k][1]);
  const bad = out || (raw && !has(x.v)) || x.warn;
  const meta = [
    raw && !has(x.v) ? 'Sayı değil' : '',
    out ? 'Olağan dışı: karara girmez' : '',
    x.warn && !out ? 'Kontrol et' : '',
    esc(x.note || ''),
    x.src === 'auto' ? esc(x.q || '') : '',
  ].filter(Boolean).join('. ');
  const alts = (x.alts || []).map((a) => `<button type="button" data-alt="${k}" data-to="${a.v}">${show(k, a.v)}${a.t ? ` (${a.t})` : ''} kullan</button>`).join('');
  const pic = x.src === 'auto' && x.img && imgs[x.img - 1] ? `<button type="button" data-pic="${x.img}">${x.img}. foto</button>` : '';
  return `<div class="f${x.src === 'auto' ? ' au' : ''}${bad ? ' bad' : ''}" data-fk="${k}"><label for="i-${k}">${NAME[k]}</label>
    <div class="in"><input id="i-${k}" data-k="${k}" inputmode="decimal" autocomplete="off" enterkeyhint="next" value="${esc(raw)}">${UN[k] ? `<i>${UN[k]}</i>` : ''}</div>${meta || alts || pic ? `<div class="m">${meta} ${pic}${alts}</div>` : ''}</div>`;
}
const grid = (ks) => `<div class="g">${ks.map(field).join('')}</div>`;
const seg = (name, opts, label) =>
  `<div class="f wide${S.by[name] === 'auto' ? ' au' : ''}" data-fk="${name}"><label>${label}</label><div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-seg="${name}" data-v="${v}" aria-pressed="${S[name] === v}">${t}</button>`).join('')}</div></div>`;
function rowF(k) {
  const x = S.F[k] || {}, f = FIND[k];
  const sub = x.q ? `<small class="ev">${HINT[x.hint] || ''}“${esc(x.q)}”</small>` : f.help ? `<small>${f.help}</small>` : '';
  const b = (v, t) => `<button type="button" data-v="${v}" aria-pressed="${x.state === v}">${t}</button>`;
  return `<div class="fr" data-f="${k}"><p>${f.tr}</p><div class="seg" role="group" aria-label="${esc(f.tr)}">${b('present', 'Var')}${b('absent', 'Yok')}</div>${sub}</div>`;
}
const inG = (g) => Object.keys(FIND).filter((k) => FIND[k].g === g);
const openQ = (ks) => ks.filter((k) => !S.F[k]?.state);
const noneBtn = (ks) => {
  const q = openQ(ks).filter((k) => !S.F[k]?.hint);
  return q.length ? `<button class="b none" type="button" data-none="${q.join(',')}">${q.length === ks.length ? 'Hiçbiri yok' : `Kalan ${q.length} madde yok`}</button>` : '';
};
function groupBody(g) {
  const ks = inG(g), yes = ks.filter((k) => S.F[k]?.state === 'present').length, q = openQ(ks).length;
  return `<summary>${GROUPS[g]}<span>${yes ? `${yes} var${q ? ', ' : ''}` : ''}${q ? `${q} yanıtsız` : yes ? '' : 'hepsi yok'}</span></summary>${ks.map(rowF).join('')}${noneBtn(ks)}`;
}
const group = (g) => `<details class="fg" data-g="${g}"${S.og[g] ? ' open' : ''}>${groupBody(g)}</details>`;
function renderForm() {
  const sup = [...(SUP[S.dev] || [])];
  if (['NC', 'SM', 'NRB', 'BVM'].includes(S.dev) && S.v.fio2) sup.push('fio2');
  const prev = ['NIV', 'CPAP', 'HFNO'].includes(S.dev) || PREV.some((k) => S.v[k]);
  const labs = LAB.filter((k) => S.v[k]).length;
  $('#form').innerHTML = `
    ${group('A')}
    <div class="card"><h3>Vital bulgular</h3>${grid(VITAL)}</div>
    <div class="card"><h3>Şu an aldığı solunum desteği</h3><div class="g">
      <div class="f wide${S.by.dev === 'auto' ? ' au' : ''}" data-fk="dev"><label for="i-dev">Araç</label><div class="in"><select id="i-dev"><option value="">Seç</option>${Object.entries(DEVICES).map(([k, t]) => `<option value="${k}"${S.dev === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div></div>
      ${sup.map(field).join('')}</div></div>
    <div class="card"><h3>Kan gazı</h3><div class="g">${seg('sample', [['a', 'Arter'], ['v', 'Ven']], 'Örnek türü')}${GAS.map(field).join('')}</div>
      ${prev ? `<p class="note" style="margin-bottom:8px">Önceki değerler: destek işe yarıyor mu, bununla anlaşılır.</p>${grid(PREV)}` : ''}</div>
    <div class="card"><h3>Hasta</h3><div class="g">${BODY.map(field).join('')}${seg('sex', [['E', 'Erkek'], ['K', 'Kadın']], 'Cinsiyet')}</div>
      <p class="note">Tidal hacim boy ve cinsiyetten hesaplanır.</p></div>
    <div class="card"><h3>Tanı ve eşlik eden durum</h3><div class="chips" id="dx">${chips()}</div>${['nmacute', 'nmd', 'cwd'].some((k) => S.dx[k]?.state === 'present') || S.v.fvc ? `<div style="margin-top:10px">${grid(['fvc'])}</div>` : ''}</div>
    ${group('C')}${group('B')}${group('D')}
    <details class="fg" data-g="L"${S.og.L ? ' open' : ''}><summary>Diğer laboratuvar<span>${labs ? `${labs} değer` : 'isteğe bağlı'}</span></summary>${grid(LAB)}<div style="height:12px"></div></details>`;
}
const COMMON = ['copd', 'asthma', 'acpe', 'pneumonia', 'sepsis', 'pe', 'dka', 'brain', 'trauma', 'tox'];
const chips = () => Object.entries(DX).filter(([k]) => S.allDx || COMMON.includes(k) || S.dx[k]?.state === 'present' || S.dx[k]?.hint).map(([k, t]) => {
  const x = S.dx[k] || {};
  return `<button type="button" data-dx="${k}" aria-pressed="${x.state === 'present'}"${x.hint ? ' class="q"' : ''}>${t}${x.hint ? ' ?' : ''}</button>`;
}).join('') + (S.allDx ? '' : '<button type="button" data-act="alldx" style="border-style:dashed">Diğer tanılar</button>') + Object.entries(S.dx).filter(([, x]) => x.src === 'auto' && x.q && (x.hint || x.state === 'present')).map(([k, x]) => `<p class="ev">${DX[k]}: “${esc(x.q)}”${x.hint ? '. Kesin yazılmamış; geçerliyse seç.' : ''}</p>`).join('');
function renderMsgs() {
  const auto = S.auto && !S.ok;
  $('#msgs').innerHTML =
    (S.demo ? `<div class="msg">Kurgusal örnek: ${esc(S.demo)}. Gerçek hasta değil.</div>` : '') +
    (auto ? '<div class="msg">Mavi alanlar otomatik okundu. Her birini kaynakla karşılaştır, yanlışı düzelt, eksiği tamamla.</div>' : '') +
    S.msgs.map((m) => `<div class="msg w1">${esc(m)}</div>`).join('');
  $('#textBox').hidden = !S.text;
  $('#textOut').textContent = S.text;
}
function renderAll() {
  $('#s2').hidden = !S.open;
  if (S.open) renderForm();
  renderMsgs();
  run();
}

// ---------------- değerlendirme ----------------
function caseOf() {
  const c = { sex: S.sex || undefined, dev: S.dev || undefined, sample: S.sample || undefined, dx: {}, F: {} };
  const sup = [...(SUP[S.dev] || []), ...(['NC', 'SM', 'NRB', 'BVM'].includes(S.dev) ? ['fio2'] : [])];
  for (const [k, x] of Object.entries(S.v)) {
    if (!has(x.v)) continue;
    if (['flow', 'fio2', 'min', 'ipap', 'epap', 'vte'].includes(k) && !sup.includes(k)) continue; // seçili araçla ilgisiz
    c[k] = x.v;
  }
  for (const [k, x] of Object.entries(S.dx)) if (x.state === 'present') c.dx[k] = true;
  for (const [k, x] of Object.entries(S.F)) if (x.state) c.F[k] = x.state;
  return c;
}
const visible = () => S.open && (!S.auto || S.ok);
function run() {
  R = evaluate(caseOf());
  ladder();
  const need = new Set(visible() || S.auto ? R.miss.map((m) => m.k) : []);
  for (const el of document.querySelectorAll('#form [data-fk]')) el.classList.toggle('need', need.has(el.dataset.fk) || (need.has('pH') && el.dataset.fk === 'pco2' && !has(S.v.pco2?.v)));
  renderOut();
  dock();
  try { window.claude?.hot?.snapshot?.(() => JSON.parse(JSON.stringify(S))); } catch { /* sürüm geçişi yoksa */ }
}
const NOW = { RA: null, NC: 'O2', SM: 'O2', VM: 'O2', NRB: 'O2', HFNO: 'HFNO', CPAP: 'NIV', NIV: 'NIV', IMV: 'ETT' };
const GO = { ETT_NOW: 'ETT', ETT: 'ETT', TUBED: 'ETT', NIV_ICU: 'NIV', NIV: 'NIV', DNI: 'NIV', HFNO: 'HFNO', O2: 'O2' };
const lead = () => R.then || R.level; // pnömotoraksta asıl öneri boşaltma sonrasınadır
const step = () => (R.level === 'DNI_O2' ? (R.d.hyx ? 'HFNO' : 'O2') : GO[lead()]);
function ladder() {
  const now = S.open ? NOW[S.dev] : null, to = visible() ? step() : null, c = VERDICT[lead()].c;
  for (const el of document.querySelectorAll('#lad [data-r]')) {
    const k = el.dataset.r;
    el.className = [k === now && 'now', k === to && 'go', k === to && c].filter(Boolean).join(' ');
    $('small', el).textContent = k === to ? (k === now ? 'sürdür' : R.then ? 'sonra' : 'öneri') : k === now ? 'şu an' : '';
  }
  const n = { O2: 'O₂', HFNO: 'HFNO', NIV: 'NIMV', ETT: 'entübasyon' };
  $('#lad').setAttribute('aria-label', `Destek basamakları: O₂, HFNO, NIMV, entübasyon.${now ? ` Şu an ${n[now]}.` : ''}${to ? ` Öneri ${n[to]}.` : ''}`);
}

// ---------------- sonuç ----------------
const srcs = (ks) => {
  const u = [...new Set(ks || [])];
  return u.length ? `<span class="src">${u.map((k) => (SRC[k].u ? `<a href="${SRC[k].u}" target="_blank" rel="noopener">${SRC[k].s}</a>` : SRC[k].s)).join(', ')}</span>` : '';
};
const TL = { A: 'Hava yolu', O: 'Oksijen', V: 'CO₂', C: 'Dolaşım', N: 'Bilinç' };
const TS = { crit: 'kritik', warn: 'bozuk', ok: 'uygun', unk: 'veri yok' };
function ask(ks, title, sub, compact, cls = 'card') {
  if (!ks.length) return '';
  const rows = compact && !S.ask ? '' : ks.map(rowF).join('');
  const btn = noneBtn(ks) || '';
  return `<div class="${cls}"><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}${rows}<div class="acts2" style="margin:8px 0">${btn.replace('b none', 'b')}${compact && !S.ask ? '<button class="b" type="button" data-act="ask">Tek tek yanıtla</button>' : ''}</div></div>`;
}
function renderOut() {
  const box = $('#s3');
  box.hidden = !visible();
  if (box.hidden) return void ($('#out').innerHTML = '');
  const r = R, vd = VERDICT[r.level], lv = lead();
  if (r.level === 'OUT') return void ($('#out').innerHTML = `<div class="dec slate" id="dec"><div class="w"><h2>${vd.t}</h2><p class="s">${vd.s}</p></div></div>`);
  const why = r.hold ? [{ text: r.hold.t, src: r.hold.src }, ...r.reasons] : r.reasons;
  const li = (x) => `<li>${esc(x.text)} ${srcs(x.src)}</li>`;
  const ett = ['ETT_NOW', 'ETT', 'HOLD', 'WATCH', 'NIV_ICU'].includes(lv);
  const nivish = ['NIV', 'NIV_ICU', 'DNI'].includes(lv);
  const early = r.level === 'INS' || lv === 'HFNO'; // olumsuz bir hüküm içeriyorsa eksikler ayarlardan önce görünür
  const vf = r.verify.map((x) => x.k.slice(2));
  const mf = r.miss.filter((m) => m.k.startsWith('f:')).map((m) => m.k.slice(2)).filter((k) => !vf.includes(k)), mv = r.miss.filter((m) => !m.k.startsWith('f:'));
  const jump = mv.length ? `<div class="jump">${mv.map((m) => `<button type="button" data-go="${m.k}">${m.t}</button>`).join('')}</div>` : '';
  const miss = (jump ? `<div class="card"><h3>${r.level === 'INS' ? 'Karar için gerekli' : 'Eksik: kararı değiştirebilir'}</h3>${jump}</div>` : '') + (mf.length ? ask(mf, 'Bunlar var mı?') : '');
  const vfTxt = ask(vf, nivish ? 'Maskeyi takmadan doğrula' : 'NIMV’ye geçilebilir mi?', S.ask ? '' : `Yanıtlanmadı: ${vf.map((k) => low(FIND[k].tr)).join('; ')}.`, true, nivish ? 'chk' : 'card');
  $('#out').innerHTML = `
    <div class="dec ${vd.c}" id="dec"><div class="w"><h2 tabindex="-1">${vd.t}</h2><p class="s">${r.sub}</p>
      ${S.demo ? '<p class="src">Kurgusal örnek hasta</p>' : ''}
      ${r.first.length ? `<div class="fst"><b>Önce</b><ul>${r.first.map((x) => `<li>${esc(x.t)} ${srcs(x.src)}</li>`).join('')}</ul></div>` : ''}
      ${r.then ? `<p class="s">Boşaltma sonrası öneri: ${VERDICT[r.then].t}</p>` : ''}
      ${why.length ? `<ul>${why.slice(0, 4).map(li).join('')}</ul>${why.length > 4 ? `<details><summary>${why.length - 4} gerekçe daha</summary><ul style="margin-top:0">${why.slice(4).map(li).join('')}</ul></details>` : ''}` : ''}
      <div class="tl">${Object.entries(TL).map(([k, t]) => `<div class="${r.tiles[k]}">${t}<b>${TS[r.tiles[k]]}</b></div>`).join('')}</div></div></div>
    <div class="w">${r.warn.map((x) => `<div class="msg w1">${esc(x)}</div>`).join('')}
      ${early ? miss : ''}${nivish ? vfTxt : ''}</div>
    ${r.level === 'INS' && !S.force ? '<div class="w"><div class="acts2"><button class="b" type="button" data-act="force">Yine de ventilatör ayarlarını göster</button></div></div>' : `<div class="vp" id="vp">${panel()}</div>`}
    <div class="w">
      ${nivish || lv === 'HFNO' ? `<div class="card"><h3>${lv === 'HFNO' ? 'Bekleme, entübe et' : r.level === 'DNI' ? 'NIMV yetmiyor demektir' : 'NIMV’yi bırak, entübe et'}</h3><ul class="ls">${(lv === 'HFNO' ? ['FiO₂ ≥0,6 ile SpO₂ <%90 sürüyor', 'Solunum >35/dk ve solunum işi azalmıyor', 'GKS düşüyor, şok gelişiyor ya da sekresyon atılamıyor'] : failList(r)).map((x) => `<li>${x}</li>`).join('')}</ul></div>` : ''}
      ${ett ? `<div class="card"><h3>${lv.startsWith('ETT') ? 'Entübasyondan önce' : 'Entübasyon gerekirse, önce'}</h3><ul class="ls">${prep(r).sort((a, b) => b.crit - a.crit).map((x) => `<li${x.crit ? ' class="cr"' : ''}>${esc(x.t)} ${srcs(x.src)}</li>`).join('')}</ul></div>` : ''}
      ${early ? '' : miss}${!nivish && r.level !== 'INS' ? vfTxt : ''}
      ${r.other.length || r.notes.length ? `<div class="card"><h3>Ek notlar</h3><ul class="ls">${[...r.notes, ...r.other].map(li).join('')}</ul></div>` : ''}
      ${r.scores.length ? `<div class="card"><h3>Skorlar ve hesaplar</h3><div class="sc">${r.scores.map((x) => (String(x.v).length > 13 ? `<div>${x.n}</div><b class="lg">${esc(x.v)}</b>` : `<div>${x.n}</div><b>${esc(x.v)}</b><span>${esc(x.t)} ${srcs(x.src)}</span>`)).join('')}</div></div>` : ''}
      <div class="acts2">${['INS', 'TUBED', 'ETT', 'ETT_NOW'].includes(r.level) ? '' : '<button class="b k" type="button" data-act="again">Yeniden değerlendir</button>'}<button class="b" type="button" data-act="copy">Özeti kopyala</button></div>${['INS', 'TUBED', 'ETT', 'ETT_NOW'].includes(r.level) ? '' : '<p class="note">Yeniden değerlendirirken önceki pH, PaCO₂, solunum ve HACOR saklanır; yalnız yeni değerleri girersin.</p>'}
      <div id="copyOut" aria-live="polite"></div>
    </div>`;
}
const low = (s) => (/^\p{Lu}[\p{Ll}\s-]/u.test(s) ? s.charAt(0).toLocaleLowerCase('tr') + s.slice(1) : s);

// Ventilatör ekranı
const TAB = { O2: 'O₂', HFNO: 'HFNO', NIV: 'NIMV', ETT: 'İnvaziv' };
function tabState() {
  const tabs = R.level === 'TUBED' ? ['ETT'] : R.dni ? ['O2', 'HFNO', 'NIV'] : ['O2', 'HFNO', 'NIV', 'ETT'];
  const best = step() || (['WATCH', 'DNI_HOLD'].includes(lead()) ? 'O2' : 'ETT');
  return { tabs, best, cur: tabs.includes(S.tab) ? S.tab : best };
}
function panel() {
  const { tabs, best, cur } = tabState();
  const x = { O2: o2Settings, HFNO: hfnoSettings, NIV: nivSettings, ETT: imvSettings }[cur](R);
  const block = cur === 'NIV' && R.hard.length ? `NIMV bu hastada uygun değil: ${R.hard.map(low).join(', ')}.` : cur === 'HFNO' && R.d.pH <= 7.25 && R.d.respAcid ? `HFNO yeterli değil: pH ${fmt(R.d.pH, 2)}. Kılavuz HFNO’yu yalnız pH >7,25 iken seçenek sayıyor.` : '';
  const state = R.level === 'INS' ? 'karar verilmedi' : cur === best && step() ? (R.then ? 'boşaltma sonrası' : 'öneri') : cur === 'ETT' ? 'gerekirse' : 'seçenek';
  const body = block
    ? `<div class="cf">${esc(block)}</div>`
    : `${x.wave ? wave(cur, x.wave) : '<div style="height:8px"></div>'}
      <div class="vg"${x.rows.length < 3 ? ' style="grid-template-columns:1fr 1fr"' : ''}>${x.rows.map((o) => `<div><p>${o.k}</p><strong${String(o.v).length > 5 ? ' class="sm"' : ''}>${esc(o.v)}${o.u ? `<i>${o.u}</i>` : ''}</strong>${o.s ? `<small>${esc(o.s)}</small>` : ''}</div>`).join('')}</div>
      ${x.vtMissing ? `<div class="tg"><button class="b" type="button" data-go="${has(R.c.h) ? 'sex' : 'h'}">${has(R.c.h) ? 'Cinsiyet seç' : S.sex ? 'Boy gir' : 'Boy ve cinsiyet gir'}: tidal hacim mL olarak hesaplansın</button></div>` : ''}
      ${x.targets ? `<div class="tg">${x.targets.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
      ${(x.conflict || []).map((t) => `<div class="cf">${esc(t)}</div>`).join('')}
      ${x.table ? `<table class="pt"><tr><th>FiO₂</th>${PEEP_TABLE.map((t) => `<td>${t[0]}</td>`).join('')}</tr><tr><th>PEEP</th>${PEEP_TABLE.map((t) => `<td>${t[1]}</td>`).join('')}</tr></table>` : ''}
      ${x.steps.length ? `<ul>${x.steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <p class="src">Dayanak: ${srcs(x.src)}</p>`;
  return `<div class="w"><div class="tabs" role="tablist" aria-label="Solunum desteği ayarları">${tabs.map((k) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === cur}">${TAB[k]}</button>`).join('')}</div>
    <div class="vh">${x.running ? 'NIMV ayarı' : cur === 'O2' ? 'Oksijen' : 'Başlangıç ayarı'}: ${low(x.name)}<span>${state}</span></div>${body}</div>`;
}
// Dalga formu girilen ayarlardan çizilir: NIMV'de basınç, invazivde tidal hacim
function wave(kind, w) {
  const T = Math.max(8, (60 / w.rate) * 2.4), per = 60 / w.rate, pts = [];
  const niv = kind === 'NIV', lo = 0.86, hi = 0.14;
  for (let i = 0; i <= 480; i++) {
    const t = (i / 480) * T, p = t % per;
    let y;
    if (niv) y = p < w.ti ? Math.min(1, p / 0.18) : Math.max(0, 1 - (p - w.ti) / 0.14);
    else y = p < w.ti ? p / w.ti : Math.exp(-(p - w.ti) / Math.min(0.9, (per - w.ti) / 4));
    pts.push(`${((t / T) * 1000).toFixed(1)},${((lo - (lo - hi) * y) * 100).toFixed(1)}`);
  }
  const top = niv ? `IPAP ${w.ipap}` : `VT ${Math.round(w.vt)} mL`, bot = niv ? `EPAP ${w.epap}` : `PEEP ${w.peep}`;
  return `<div class="wv"><div><span>${top}</span><span>${bot}</span></div><svg class="wave" viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label="${niv ? 'Basınç' : 'Hacim'} eğrisi: ${top}, ${bot}, ${w.rate}/dk"><path d="M0 ${hi * 100}H1000M0 ${lo * 100}H1000" stroke="#3a4f5c" stroke-width="1" stroke-dasharray="3 5" vector-effect="non-scaling-stroke"/><polyline points="${pts.join(' ')}" fill="none" stroke="${niv ? '#7fd3ff' : '#ffd479'}" stroke-width="2.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><small>${Math.round(T)} saniye</small></div>`;
}

// ---------------- alt çubuk ----------------
let atOut = false;
function dock() {
  const d = $('#dock');
  d.hidden = !S.open;
  if (!S.open) return;
  const wait = S.auto && !S.ok, vd = VERDICT[R.level];
  $('#dDot').style.background = wait ? 'var(--amber)' : `var(--${vd.c})`;
  const t = wait ? 'Okunan değerleri kontrol et' : vd.t;
  if ($('#dTxt').textContent !== t) $('#dTxt').textContent = t;
  $('#dGo').textContent = wait ? 'Doğru, kararı göster' : atOut ? 'Değerlere dön' : 'Kararı gör';
}
let tick = false;
addEventListener('scroll', () => {
  if (tick) return;
  tick = true;
  requestAnimationFrame(() => {
    tick = false;
    const o = !$('#s3').hidden && $('#s3').getBoundingClientRect().top < innerHeight * 0.55;
    if (o !== atOut) { atOut = o; dock(); }
  });
}, { passive: true });
$('#dGo').onclick = () => {
  if (S.auto && !S.ok) { S.ok = true; renderMsgs(); run(); }
  else if (atOut) return go($('#s2'));
  go($('#dec') || $('#s3'));
};

// ---------------- özet ----------------
function summary() {
  const r = R, c = r.c, vd = VERDICT[r.level], d2 = (n) => String(n).padStart(2, '0'), t = new Date();
  const { cur } = tabState();
  const x = { O2: o2Settings, HFNO: hfnoSettings, NIV: nivSettings, ETT: imvSettings }[cur](r);
  const j = (a) => a.filter(Boolean).map((x) => String(x).trim()).join(', ');
  const val = (k, n = NAME[k], u = '') => has(c[k]) && `${n} ${show(k, c[k])}${u}`;
  return [
    `ENTUUBE 4 karar destek özeti, ${d2(t.getDate())}.${d2(t.getMonth() + 1)}.${t.getFullYear()} ${d2(t.getHours())}:${d2(t.getMinutes())}${S.demo ? ' (KURGUSAL ÖRNEK)' : ''}`,
    `Öneri: ${vd.t}. ${r.sub}`,
    r.first.length && `Önce: ${r.first.map((a) => a.t).join('; ')}`,
    r.then && `Boşaltma sonrası öneri: ${VERDICT[r.then].t}`,
    r.hold && `Gerekçe: ${r.hold.t}`,
    r.reasons.length && `Gerekçe: ${r.reasons.map((a) => a.text).join('; ')}`,
    `Hasta: ${j([val('age', '', ' yaş'), c.sex && (c.sex === 'E' ? 'erkek' : 'kadın'), val('h', '', ' cm'), has(r.d.pbw) && `ideal kilo ${fmt(r.d.pbw)} kg`, ...Object.keys(c.dx).map((k) => DX[k])])}`,
    `Vital: ${j([has(c.SBP) && `TA ${c.SBP}/${has(c.DBP) ? c.DBP : '?'}`, val('HR', 'nabız'), val('RR', 'solunum', '/dk'), has(c.SpO2) && `SpO₂ %${c.SpO2}`, val('GCS', 'GKS'), c.dev && DEVICES[c.dev], val('flow', '', ' L/dk'), has(r.d.fio2) && `FiO₂ %${fmt(r.d.fio2 * 100)}${r.d.fio2Est ? ' (tahmini)' : ''}`])}`,
    has(c.pH) && `Kan gazı (${c.sample === 'v' ? 'ven' : c.sample === 'a' ? 'arter' : 'türü belirsiz'}): ${j([val('pH', 'pH'), val('pco2', 'PCO₂'), val('po2', 'PO₂'), val('hco3', 'HCO₃'), val('lac', 'laktat')])}`,
    r.level !== 'INS' && `Ayar (${x.kind}): ${x.rows.map((o) => `${o.k} ${o.v}${o.u ? ' ' + o.u : ''}`).join(', ')}`,
    r.miss.length && `Eksik: ${r.miss.map((m) => m.t).join(', ')}`,
    r.warn.length && `Uyarı: ${r.warn.join(' ')}`,
    'Karar destek çıktısıdır; son karar hekimindir.',
  ].filter(Boolean).join('\n');
}

// ---------------- yeniden değerlendirme ----------------
function again() {
  const old = S.v, lv = R.level, d = R.d, v = {};
  for (const k of [...BODY, 'fvc', ...LAB.filter((k) => !['so2', 'cohb', 'methb', 'glu'].includes(k))]) if (old[k]) v[k] = { ...old[k], src: 'user', q: '', alts: [], warn: false, raw: undefined };
  const keep = (k, x) => { if (has(x)) v[k] = { v: x, src: 'prev' }; };
  keep('pH0', d.pH); keep('pco20', d.pco2 != null ? Math.round(d.pco2) : null); keep('RR0', R.c.RR); keep('hacor0', d.hacor);
  const to = { NIV: 'NIV', NIV_ICU: 'NIV', DNI: 'NIV', HFNO: 'HFNO', DNI_O2: 'HFNO' }[lv];
  const same = to && (S.dev === to || (to === 'NIV' && S.dev === 'CPAP'));
  if (to || ['NIV', 'CPAP', 'HFNO'].includes(S.dev)) v.min = { v: (lv === 'NIV_ICU' ? 30 : 60) + (same ? old.min?.v || 0 : 0), src: 'user' };
  if (to && !same) S.dev = to;
  S.v = v;
  S.sample = null;
  S.by = { sex: 'user', dev: 'user' };
  for (const k of ['arrest', 'airway', 'noprotect', 'tired', 'distress', 'shockref', 'vomit', 'secret', 'uncoop', 'nomask', 'pressor', 'hernia', 'seize', 'course', 'ptx']) delete S.F[k];
  Object.assign(S, { ok: true, auto: false, demo: S.demo, tab: null, ask: false, text: '', msgs: ['Önceki pH, PaCO₂, solunum ve HACOR saklandı. Şimdiki vital bulguları, kan gazını ve desteğin süresini gir.'] });
  S.og.A = S.og.C = true;
  renderAll();
  go($('#s2'));
}
function reset() {
  busy?.abort();
  S = blank();
  imgs = [];
  $('#paste').value = '';
  say('');
  $('#newAsk').hidden = $('#exMenu').hidden = true;
  thumbs();
  renderAll();
  scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
}
function example(i) {
  const e = ORNEKLER[i];
  S = blank();
  imgs = [];
  thumbs();
  for (const [k, x] of Object.entries(e.c)) if (RANGE[k]) S.v[k] = { v: x, src: 'user' };
  Object.assign(S, { sex: e.c.sex, dev: e.c.dev, sample: e.c.sample, demo: e.t, open: true, ok: true });
  for (const k of e.c.dx) S.dx[k] = { state: 'present', src: 'user' };
  for (const k of Object.keys(FIND)) S.F[k] = { state: e.c.F.includes(k) ? 'present' : 'absent', src: 'user' };
  for (const g of ['B', 'D']) S.og[g] = inG(g).some((k) => e.c.F.includes(k));
  renderAll();
  go($('#dec'));
}

// ---------------- olaylar ----------------
$('#file').addEventListener('change', async (e) => {
  const fs = [...e.target.files];
  e.target.value = '';
  say('');
  await addImages(fs);
});
$('#read').onclick = readPhotos;
$('#readText').onclick = readPasted;
$('#manual').onclick = opened;
$('#exMenu').innerHTML = `<button class="b" type="button" data-act="photos">Örnek fotoğrafları yükle</button>${ORNEKLER.map((e, i) => `<button class="b" type="button" data-ex="${i}">${esc(e.t)}</button>`).join('')}<p>Hepsi kurgusal hastadır.</p>`;
$('#exBtn').onclick = () => {
  const h = ($('#exMenu').hidden = !$('#exMenu').hidden);
  $('#exBtn').setAttribute('aria-expanded', String(!h));
  $('#newAsk').hidden = true;
};
$('#newBtn').onclick = () => {
  if (!S.open && !imgs.length && !$('#paste').value) return reset();
  $('#newAsk').hidden = !$('#newAsk').hidden;
  $('#exMenu').hidden = true;
  go($('header'));
};
$('#s1').addEventListener('click', (e) => {
  const b = e.target.closest('.th button');
  if (!b) return;
  const id = b.closest('.th').dataset.i, i = imgs.findIndex((x) => x.id === id);
  if (b.dataset.act === 'drop') { imgs.splice(i, 1); thumbs(); }
  if (b.dataset.act === 'view') openView(imgs[i], i);
  if (b.dataset.act === 'mask') { mk = imgs[i]; $('#mask').hidden = false; drawMask(); }
});
$('#form').addEventListener('input', (e) => {
  const k = e.target.dataset.k;
  if (!k) return;
  const raw = e.target.value.trim(), n = raw ? readNumber(raw) : null;
  let v = n && !n.cmp ? n.v : undefined;
  if (k === 'fio2' && v > 1) v /= 100;
  if (k === 'h' && v > 1 && v < 2.5) v *= 100;
  if (raw) S.v[k] = { raw, v, src: 'user' };
  else delete S.v[k];
  const box = e.target.closest('.f'), out = has(v) && (v < RANGE[k][0] || v > RANGE[k][1]);
  box.classList.remove('au');
  box.classList.toggle('bad', !!raw && (!has(v) || out));
  $('.m', box)?.remove();
  run();
});
$('#form').addEventListener('focusout', (e) => {
  const k = e.target.dataset?.k, x = k && S.v[k];
  if (!x || x.src !== 'user') return;
  const old = e.target.closest('.f');
  if (old && (old.classList.contains('bad') || old.querySelector('.m'))) {
    const need = old.classList.contains('need');
    old.outerHTML = field(k);
    if (need) $(`[data-fk="${k}"]`, $('#form'))?.classList.add('need');
  }
});
$('#form').addEventListener('change', (e) => {
  if (e.target.id !== 'i-dev') return;
  S.dev = e.target.value || null;
  S.by.dev = 'user';
  renderAll();
});
$('#form').addEventListener('toggle', (e) => { if (e.target.dataset?.g) S.og[e.target.dataset.g] = e.target.open; }, true);
$('#form').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.dataset.k) return;
  e.preventDefault();
  const all = [...document.querySelectorAll('#form input')].filter((x) => x.offsetParent);
  const nx = all[all.indexOf(e.target) + 1];
  nx ? nx.focus() : e.target.blur();
});
function setF(ks, st) {
  for (const k of ks) {
    const x = S.F[k];
    if (x?.state === st && ks.length === 1) delete S.F[k];
    else S.F[k] = { state: st, src: 'user', q: x?.q };
    const g = $(`#form details[data-g="${FIND[k].g}"]`);
    if (g) g.innerHTML = groupBody(FIND[k].g);
  }
  run();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const D = b.dataset;
  const row = b.closest('.fr');
  if (row && D.v) {
    const inOut = !!b.closest('#out'), k = row.dataset.f;
    setF([k], D.v);
    $(`${inOut ? '#out' : '#form'} .fr[data-f="${k}"] button[data-v="${D.v}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (D.none) return setF(D.none.split(','), 'absent');
  if (D.seg) {
    S[D.seg] = S[D.seg] === D.v ? null : D.v;
    S.by[D.seg] = 'user';
    const box = b.closest('.f');
    box.classList.remove('au');
    for (const x of box.querySelectorAll('button')) x.setAttribute('aria-pressed', String(S[D.seg] === x.dataset.v));
    return run();
  }
  if (D.dx) {
    const on = S.dx[D.dx]?.state !== 'present';
    S.dx[D.dx] = { state: on ? 'present' : 'absent', src: 'user' };
    if (['nmd', 'nmacute', 'cwd'].includes(D.dx)) renderForm();
    else $('#dx').innerHTML = chips();
    return run();
  }
  if (D.pic) return openView(imgs[D.pic - 1], D.pic - 1);
  if (D.alt) {
    S.v[D.alt] = { v: Number(D.to), src: 'user' };
    $(`#form [data-fk="${D.alt}"]`).outerHTML = field(D.alt);
    return run();
  }
  if (D.tab) {
    S.tab = D.tab;
    $('#vp').innerHTML = panel();
    return $(`#vp [data-tab="${D.tab}"]`).focus({ preventScroll: true });
  }
  if (D.go) {
    const el = $(`#form [data-fk="${D.go}"]`);
    go(el, 'center');
    $('input,select,button', el)?.focus({ preventScroll: true });
    return;
  }
  if (D.ex) return $('#exBtn').click(), example(+D.ex);
  const act = {
    photos: async () => { $('#exBtn').click(); reset(); await addImages(FOTOLAR); go($('#s1')); },
    'new-yes': reset,
    'new-no': () => ($('#newAsk').hidden = true),
    ask: () => { S.ask = true; renderOut(); },
    alldx: () => { S.allDx = true; $('#dx').innerHTML = chips(); },
    force: () => { S.force = true; renderOut(); },
    again,
    copy: () => {
      const t = summary();
      const manual = () => {
        $('#copyOut').innerHTML = '<p class="note">Kopyalanamadı. Metni seçip kendin kopyala.</p><textarea readonly rows="8" aria-label="Özet"></textarea>';
        $('#copyOut textarea').value = t;
        $('#copyOut textarea').select();
      };
      try { navigator.clipboard.writeText(t).then(() => ($('#copyOut').innerHTML = '<div class="msg">Özet kopyalandı. Kimlik bilgisi içermez.</div>'), manual); } catch { manual(); }
    },
  }[D.act];
  act?.();
});
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('#view').hidden) $('#vClose').click();
  else if (!$('#mask').hidden) $('#mDone').click();
});

// ---------------- başlangıç ----------------
function start(data) {
  if (data && data.v && data.F) S = { ...blank(), ...data, og: { ...blank().og, ...data.og } };
  $('#refs').innerHTML = Object.values(SRC).map((s) => `<li>${s.u ? `<a href="${s.u}" target="_blank" rel="noopener">${esc(s.n)}</a>` : esc(s.n)}</li>`).join('');
  $('#ver').textContent = 'Sürüm ' + VERSION;
  thumbs();
  renderAll();
}
const hot = window.claude?.hot;
hot?.ready ? hot.ready(start) : start(hot?.data);
(async () => {
  let why = '';
  if (!window.claude?.use) mode = 'ocr';
  else {
    try {
      const s = await window.claude.use('sample');
      const lim = s && (await s.limits().catch(() => null));
      if (lim?.images) { sample = s; lims = lim.images; mode = 'claude'; }
      else { mode = 'yok'; }
    } catch { mode = 'yok'; why = 'Fotoğraf okuma bu görünümde açılamadı. Sayfayı Claude uygulamasında aç; acilse metni yapıştır ya da elle gir.'; }
  }
  $('#priv').textContent = mode === 'claude' ? 'Fotoğraflar okunmak üzere Claude hesabına gönderilir.' : 'Hiçbir veri dışarı gönderilmez.';
  readBtn(why);
})();
