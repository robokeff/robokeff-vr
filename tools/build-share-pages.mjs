// דפי שיתוף לעולמות: לכל עולם דף קטן ב-w/<id>/ עם כותרת, תקציר ותמונה,
// כדי שקישור שנשלח בוואטסאפ (או בכל מקום) יציג את העולם ולא רק "VRKeff".
// רץ ב-GitHub Actions (כל חצי שעה ובכל שינוי בכלי), קורא רק תוכן כללי שמותר לקריאה ציבורית.
// הרצה מקומית: node tools/build-share-pages.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BASE = 'https://robokeff.github.io/robokeff-vr/';
const OUT = path.join(ROOT, 'w');

const cfgText = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8');
const URL_ = cfgText.match(/SUPABASE_URL:\s*'([^']+)'/)?.[1];
const KEY = cfgText.match(/SUPABASE_ANON_KEY:\s*'([^']+)'/)?.[1];
if (!URL_ || !KEY) throw new Error('config.js: חסרים פרטי החיבור');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const abs = u => !u ? BASE + 'assets/icon-512.png' : /^https:\/\//.test(u) ? u : /^(data:|blob:|http:)/.test(u) ? BASE + 'assets/icon-512.png' : BASE + u.replace(/^\.?\//, '');
const list = (a, sep = ', ') => Array.isArray(a) && a.length ? a.join(sep) : '';

// עולם הדבורה מוגדר בקוד (index.html) ולא במסד
function beeFromIndex(){
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const m = html.match(/const beeContent=(\{[^;]*\});/);
  if (!m) return null;
  try { return {...Function('return ' + m[1])(), description: 'דבורים והאבקה: מסע בפרדס עם חקר וחידון · נבחרת המובילים 787', play: BASE + '?bee=787', world: {icon: '🐝', grades: ['ה', 'ו', 'ז', 'ח'], subjects: ['מדעים', 'סביבה']}, slug: 'bee787'}; }
  catch { return null; }
}

async function loadContent(){
  if (process.env.SHARE_FROM) return JSON.parse(fs.readFileSync(process.env.SHARE_FROM, 'utf8')); // בדיקה מקומית
  const q = `${URL_}/rest/v1/vr_content?select=id,type,url,title,description,thumbnail,category,world&school_id=is.null&type=in.(world,webxr)&order=title`;
  const r = await fetch(q, {headers: {apikey: KEY, Authorization: 'Bearer ' + KEY}});
  if (!r.ok) throw new Error('קריאת התכנים נכשלה: ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}

function summary(c){
  const w = c.world || {};
  const d = (c.description || w.subtitle || '').trim();
  const g = list(w.grades), s = list(w.subjects);
  const extra = [s ? 'עולם VR ב' + s : (c.type === 'webxr' ? 'מעבדת VR' : 'עולם VR'), g ? 'לכיתות ' + g : ''].filter(Boolean).join(' ');
  return {d, extra, full: [d, extra].filter(Boolean).join(' · ').slice(0, 280)};
}

function page(c){
  const w = c.world || {};
  const slug = c.slug || c.id;
  const url = BASE + 'w/' + slug + '/';
  const icon = w.icon || '🥽';
  const img = abs(c.thumbnail);
  const {d, extra, full} = summary(c);
  const chips = [...(w.grades?.length ? ['כיתות ' + list(w.grades)] : []), ...(w.subjects || [])].map(x => `<span class="chip">${esc(x)}</span>`).join('');
  const waText = `${icon} ${c.title}\n${d}\n${url}`;
  const waBtn = `<a class="btn wa" href="https://wa.me/?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#063b1c" d="M16 3C9 3 3.3 8.6 3.3 15.6c0 2.5.7 4.8 2 6.8L3.2 29l6.8-2.1c1.9 1.1 4 1.6 6.1 1.6 7 0 12.7-5.6 12.7-12.6S23 3 16 3zm0 23.1c-1.9 0-3.8-.5-5.4-1.5l-.4-.2-4 1.2 1.3-3.9-.3-.4c-1.1-1.7-1.7-3.6-1.7-5.6C5.5 10 10.2 5.3 16 5.3s10.5 4.7 10.5 10.4S21.8 26.1 16 26.1z"/></svg>שיתוף בוואטסאפ</a>`;
  const playBtn = c.play ? `<a class="btn primary" href="${esc(c.play)}">▶ לנסות עכשיו בדפדפן</a>` : '';
  return `<!doctype html>
<html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(c.title)} · VRKeff</title>
<meta name="description" content="${esc(full)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="VRKeff מבית רובוכיף">
<meta property="og:title" content="${esc(icon + ' ' + c.title + ' · עולם VR')}">
<meta property="og:description" content="${esc(full)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:alt" content="${esc(c.title)}">
<meta property="og:locale" content="he_IL">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${esc(url)}">
<link rel="icon" href="../../assets/icon.svg">
<style>
  body{margin:0;font-family:Rubik,system-ui,Arial,sans-serif;background:#f4f6fb;color:#141a2e;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
  .card{max-width:560px;width:100%;background:#fff;border-radius:22px;overflow:hidden;box-shadow:0 8px 30px rgba(20,26,46,.12)}
  .card img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block;background:#dfe5f2}
  .in{padding:20px 22px 24px}
  h1{margin:0 0 8px;font-size:26px} .d{font-size:18px;line-height:1.55;margin:0 0 6px;color:#2c3552} .x{color:#5a6684;margin:0 0 12px}
  .chip{display:inline-block;margin:0 0 6px 6px;padding:3px 11px;border-radius:99px;background:#eef1f8;border:1px solid #d8deec;font-size:14px}
  .acts{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
  .btn{display:inline-block;padding:12px 18px;border-radius:12px;text-decoration:none;font-weight:700;border:1px solid #d8deec;color:#141a2e;background:#fff}
  .btn.wa{background:#25D366;border-color:#25D366;color:#063b1c;display:inline-flex;align-items:center;gap:8px}
  .btn.wa svg{width:20px;height:20px}
  .btn.primary{background:#ff7a1a;border-color:#ff7a1a;color:#1a0d00}
  .brand{margin-top:16px;font-size:14px;color:#6b7694} .brand b{color:#ff7a1a}
</style></head>
<body><div class="card">
  <img src="${esc(img)}" alt="${esc(c.title)}">
  <div class="in">
    <h1>${esc(icon)} ${esc(c.title)}</h1>
    ${d ? `<p class="d">${esc(d)}</p>` : ''}
    ${extra ? `<p class="x">${esc(extra)}</p>` : ''}
    <div>${chips}</div>
    <div class="acts">${playBtn}<a class="btn${c.play ? '' : ' primary'}" href="../../">🥽 מה זה VRKeff ואיך מצטרפים</a>${waBtn}</div>
    <div class="brand">VR<b>KEFF</b> מבית רובוכיף · עולמות VR בעברית לכיתה שלמה במשקפות Meta Quest</div>
  </div>
</div></body></html>
`;
}

const loaded = await loadContent();
// הדבורה נמצאת גם בספרייה (מ-17.12). כותרת, תקציר ותמונה שנערכו בניהול גוברים על ברירת המחדל
const dbBee = loaded.find(c => c.url === 'builtin:bee787');
const items = loaded.filter(c => c.url !== 'builtin:bee787');
const beeBase = beeFromIndex();
const bee = beeBase && {...beeBase, ...(dbBee ? Object.fromEntries(['title', 'description', 'thumbnail'].filter(k => dbBee[k]).map(k => [k, dbBee[k]])) : {})};
const all = [...(bee ? [bee] : []), ...items];
if (!items.length) throw new Error('לא התקבלו עולמות. לא מוחקים דפים קיימים');
fs.rmSync(OUT, {recursive: true, force: true});
for (const c of all) {
  const dir = path.join(OUT, c.slug || c.id);
  fs.mkdirSync(dir, {recursive: true});
  fs.writeFileSync(path.join(dir, 'index.html'), page(c));
}
// הדבורה גם לפי המזהה שלה, כדי שכפתור השיתוף בספרייה יעבוד לכל תוכן באותה צורה
if (bee) { const d = path.join(OUT, bee.id); fs.mkdirSync(d, {recursive: true}); fs.writeFileSync(path.join(d, 'index.html'), page({...bee, slug: bee.id})); }
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(all.map(c => ({id: c.id, slug: c.slug || c.id, title: c.title})), null, 1) + '\n');
console.log(`נוצרו ${all.length} דפי שיתוף ב-w/`);
