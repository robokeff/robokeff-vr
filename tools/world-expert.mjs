#!/usr/bin/env node
// מומחה עיצוב העולמות של VRKeff: בודק עולם JSON לפי docs/WORLD_DESIGN_EXPERT.md
// כל עולם נבנה לפי התבנית הקבועה docs/WORLD_TEMPLATE.md. הבודק מסמן את מה שהעולם צריך לספק לה
// (כותרת משנה, 4 שורות פתיח, ברכה, תג, משימה בכל תחנה, חידון).
// שימוש:  node tools/world-expert.mjs world.json        (עולם אחד או מערך עולמות)
//         node tools/world-expert.mjs - < worlds.json   (קריאה מ-stdin)
//         node tools/world-expert.mjs --json world.json  (פלט JSON למכונה)
// מערך יכול להכיל עולמות, או שורות {title, world} כמו שחוזרות מ-vr_content.
// קוד יציאה 1 אם יש עולם עם פריט "חובה".
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname, join} from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// רשימות הדגמים, התבניות והסגנונות נלקחות מהקוד עצמו, כדי שלא יתיישנו.
function catalog(){
  let html = ''
  try { html = readFileSync(join(root, 'index.html'), 'utf8') } catch { return null }
  const block = (start, endRe) => { const i = html.indexOf(start); if (i < 0) return ''; const rest = html.slice(i); const m = rest.search(endRe); return rest.slice(0, m < 0 ? 20000 : m) }
  const keys = (src, re) => new Set([...src.matchAll(re)].map(m => m[1]))
  const models = keys(block('const WMODELS = {', /\n};/), /^ {2}([a-z0-9]+):/gm)
  for (const m of html.matchAll(/Object\.assign\(WMODELS, \{/g)) {
    const rest = html.slice(m.index), end = rest.search(/\n\}\);/)
    keys(rest.slice(0, end < 0 ? 20000 : end), /^\s{2,4}([a-z0-9]+):\s*\(/gm).forEach(k => models.add(k))
  }
  const glb = html.match(/WGLB = (\{[^\n]*?\});/)
  if (glb) { try { Object.keys(JSON.parse(glb[1])).forEach(k => models.add(k)) } catch {} }
  const layouts = keys(block('const WLAYOUTS = {', /\n};/), /^ {2}([a-z]+):/gm)
  const styles = keys(block('const WSTYLES = {', /\n};/), /^ {2}([a-z]+):/gm)
  return {models, layouts, styles}
}
const CAT = catalog()

const LIMITS = {name: 30, fact: 60, fun: 70, line: 45, taskQ: 90, option: 40, welcome: 160, title: 40, subtitle: 60}
const GENERIC_ICONS = new Set(['🔴', '🟠', '🟡', '🟢', '🔵', '🟣', '🟤', '⚫', '⚪', '🟥', '🟧', '🟨', '🟩', '🟦', '🟪', '🟫', '⬛', '⬜', '✨', '⭐', '❓', '❔', '▪️', '◼️'])
const SEQ_LAYOUTS = new Set(['path', 'timeline', 'spiral'])
const INFER = /(למה|מדוע|מה יקרה|מה יכול|אם |איך |איזה .*(מתאים|נכון)|מה ההבדל|במה .*שונה|מה משותף|כמה)/
const len = s => [...String(s || '')].length

// תבניות הפעילות בידיים (RK_ACT ב-index.html). כל תבנית והשדות שהיא צריכה
export const ACT_TYPES = {sort: 'מיון לסלים', order: 'סידור לפי הסדר', timeline: 'ציר זמן שהולכים בו', match: 'התאמה', assemble: 'הרכבת חלקים לשלם', collect: 'חיפוש ואיסוף בעולם',
  balance: 'מאזניים', words: 'הרכבת מילים מאותיות', build: 'בנייה עם חוקים', experiment: 'ניסוי סיבה ותוצאה', scale: 'שינוי קנה מידה', journey: 'מסע בתחנות'}
export function activityIssues(A, items = []){
  const out = [], M = m => out.push(['M', m]), S = m => out.push(['S', m]), arr = v => Array.isArray(v) ? v : []
  if (!A) { M('חסרה פעילות בידיים (activity) מתוך ספריית התבניות: ' + Object.keys(ACT_TYPES).join(', ')); return out }
  if (!ACT_TYPES[A.type]) { M(`תבנית הפעילות "${A.type}" לא קיימת. אפשר: ${Object.keys(ACT_TYPES).join(', ')}`); return out }
  if (!String(A.title || '').trim()) S('לפעילות אין כותרת (activity.title)')
  const labels = l => l.every(x => String(x?.label || '').trim())
  switch (A.type) {
    case 'sort': { const b = arr(A.bins), t = arr(A.tokens)
      if (b.length < 2 || b.length > 5) M(`מיון: צריך 2-5 סלים (יש ${b.length})`)
      if (t.length < 4 || t.length > 12) M(`מיון: צריך 4-12 כרטיסים (יש ${t.length})`)
      if (t.some(x => !b.some(y => y.id === x.bin))) M('מיון: יש כרטיס שה-bin שלו לא קיים בסלים')
      if (b.some(y => !t.some(x => x.bin === y.id))) S('מיון: יש סל ריק, בלי אף כרטיס ששייך אליו'); break }
    case 'order': case 'timeline': { const t = arr(A.tokens), max = A.type === 'timeline' || A.walk ? 8 : 7
      if (t.length < 3 || t.length > max) M(`סידור: צריך 3-${max} כרטיסים, לפי הסדר הנכון (יש ${t.length})`)
      if (A.type === 'timeline' && arr(A.labels).length !== t.length) M('ציר זמן: צריך labels (שנה או תקופה) לכל משבצת, באותו מספר כמו הכרטיסים'); break }
    case 'match': { const p = arr(A.pairs); if (p.length < 3 || p.length > 7) M(`התאמה: צריך 3-7 זוגות (יש ${p.length})`); if (p.some(x => !x.label || !x.target)) M('התאמה: לכל זוג צריך label ו-target'); break }
    case 'assemble': { const p = arr(A.parts); if (p.length < 3 || p.length > 10) M(`הרכבה: צריך 3-10 חלקים (יש ${p.length})`); if (!A.whole) S('הרכבה: כדאי לכתוב מה השלם (whole)'); break }
    case 'collect': { const t = arr(A.tokens), good = t.filter(x => x.ok !== false).length, bad = t.length - good
      if (good < 3) M(`איסוף: צריך לפחות 3 כרטיסים נכונים (יש ${good})`); if (bad < 2) S('איסוף: כדאי לפחות 2 מסיחים (ok:false) כדי שיהיה צריך לחשוב'); if (t.length > 12) M('איסוף: עד 12 כרטיסים'); break }
    case 'balance': { const r = arr(A.rounds); if (r.length < 2 || r.length > 5) M(`מאזניים: צריך 2-5 סיבובים (יש ${r.length})`)
      r.forEach((x, i) => { const L = (Array.isArray(x.left) ? x.left : [x.target ?? x.left]).map(v => +(v?.value ?? v)), T = arr(x.tokens || A.tokens).map(v => +(v?.value ?? v))
        if (!L.every(Number.isFinite) || !T.length) { M(`מאזניים, סיבוב ${i + 1}: צריך left או target, ו-tokens`); return }
        const goal = L.reduce((a, b) => a + b, 0), can = new Set([0]); T.forEach(v => [...can].forEach(c => can.add(c + v)))
        if (!can.has(goal)) M(`מאזניים, סיבוב ${i + 1}: אי אפשר להגיע ל-${goal} מהמשקולות שיש`) }); break }
    case 'words': { const r = arr(A.rounds); if (r.length < 2 || r.length > 6) M(`מילים: צריך 2-6 מילים (יש ${r.length})`)
      r.forEach((x, i) => { const w = [...String(x.word || '')]; if (w.length < 2 || w.length > 7) M(`מילים, מילה ${i + 1}: צריך 2-7 אותיות`)
        if (x.letters) { const pool = [...String(x.letters).replace(/\s/g, '')]; if (!w.every(c => { const k = pool.indexOf(c); if (k < 0) return false; pool.splice(k, 1); return true })) M(`מילים, מילה ${i + 1}: אין מספיק אותיות ב-letters כדי ליצור את "${x.word}"`); if ([...String(x.letters)].length > 9) S(`מילים, מילה ${i + 1}: עד 9 אותיות`) } }); break }
    case 'build': { const n = +A.slots || 3, t = arr(A.tokens), good = t.filter(x => x.ok !== false).length
      if (n < 2 || n > 5) M('בנייה: slots בין 2 ל-5'); if (good < n) M(`בנייה: צריך לפחות ${n} חלקים נכונים`); if (!t.some(x => x.ok === false)) M('בנייה: צריך חלקים שגויים (ok:false) עם why, כדי שיהיה מה שקורס')
      if (t.some(x => x.ok === false && !x.why)) S('בנייה: לכל חלק שגוי כדאי why: למה הוא קורס'); break }
    case 'experiment': { const f = arr(A.factors), r = arr(A.rules); if (f.length < 2) M('ניסוי: צריך לפחות 2 גורמים (factors)'); if (r.length < 2) M('ניסוי: צריך לפחות 2 חוקים (rules)')
      if (!r.some(x => x.goal)) M('ניסוי: צריך לפחות חוק אחד עם goal:true (התוצאה שמחפשים)'); const ids = new Set(f.map(x => x.id || x.label))
      if (r.some(x => arr(x.when).some(w => !ids.has(w)))) M('ניסוי: יש חוק שמזכיר גורם שלא קיים'); if (!A.goal) S('ניסוי: כדאי goal: השאלה שהניסוי עונה עליה'); break }
    case 'scale': { const l = arr(A.levels); if (l.length < 2 || l.length > 3) M(`קנה מידה: צריך 2-3 רמות (יש ${l.length})`); if (l.some(x => !(+x.scale > 0) || !x.label || !x.text)) M('קנה מידה: לכל רמה צריך label, scale ו-text')
      if (!l.some(x => arr(x.find).length)) S('קנה מידה: כדאי find (מה מוצאים בכל גודל), כדי שתהיה משימה ולא רק צפייה'); break }
    case 'journey': { const s = arr(A.stops); if (s.length && s.some(x => !items.some(i => i.id === x.item))) M('מסע: יש עצירה שלא מצביעה על תחנה קיימת'); if (!s.some(x => x.text)) S('מסע: כדאי text בעצירות: מה קורה בדרך בין התחנות'); break }
  }
  for (const k of ['tokens', 'factors']) if (arr(A[k]).length && !labels(arr(A[k]).filter(x => typeof x === 'object'))) M(`בפעילות יש ${k} בלי label`)
  return out
}
export function checkWorld(W, {library} = {}){
  const must = [], should = [], items = W.items || [], quiz = W.quiz || []
  const M = s => must.push(s), S = s => should.push(s)
  if (W.layout === 'code') return {must, should, score: 100, note: 'עולם תכנות (layout=code) נבדק בנפרד'}

  // מבנה
  if (!W.title) M('חסר שם לעולם')
  // אולם תצוגה (showroom): כל עמדה עומדת בפני עצמה עם לוח מידע, ולכן עד 10 עמדות
  const maxItems = W.layout === 'showroom' ? 10 : 8
  if (items.length < 4 || items.length > maxItems) M(`צריך 4-${maxItems} תחנות (יש ${items.length})`)
  const ids = items.map(i => i.id)
  if (new Set(ids).size !== ids.length) M('יש מזהי תחנות כפולים')
  // 17.12: שאלה בכמה צורות: {q, answer: id של תחנה}, {type:'tf', q, answer: true/false}, {type:'mc', q, options:[2-3], answer: 0-2}
  quiz.forEach((q, i) => {
    if (q.type === 'tf') { if (typeof q.answer !== 'boolean') M(`שאלה ${i + 1} (נכון/לא נכון): answer צריך להיות true או false`) }
    else if (q.type === 'mc') { const o = (q.options || []).filter(Boolean); if (o.length < 2 || o.length > 3) M(`שאלה ${i + 1} (בחירה בלוח): צריך 2-3 תשובות`); if (!(q.answer >= 0 && q.answer < o.length)) M(`שאלה ${i + 1} (בחירה בלוח): answer צריך להיות מספר התשובה הנכונה (מ-0)`) }
    else if (!ids.includes(q.answer)) M(`שאלה ${i + 1}: התשובה לא מצביעה על תחנה קיימת`) })
  const forms = new Set(quiz.map(q => q.type === 'tf' || q.type === 'mc' ? q.type : 'station'))
  if (quiz.length >= 6 && forms.size < 2) S('כל שאלות החידון באותה צורה. מומלץ לשלב: הצבעה על תחנה, נכון/לא נכון, בחירה בלוח')
  if (quiz.length < 6) M(`צריך לפחות 6 שאלות בחידון (יש ${quiz.length})`)
  else if (quiz.length < 8) S(`מומלץ 8 שאלות בחידון (יש ${quiz.length})`)
  const qs = quiz.map(q => String(q.q).trim())
  if (new Set(qs).size < qs.length) M('יש שאלות כפולות בחידון')
  const infer = qs.filter(q => INFER.test(q)).length
  if (quiz.length && infer < 2) S(`בחידון רק ${infer} שאלות הבנה או הסקה (מומלץ לפחות 2)`)
  if (!(W.grades || []).length) M('לא נבחרו כיתות')
  if (!(W.subjects || []).length) M('לא נבחרו מקצועות')
  if ((W.lines || []).length !== 4) S(`מומלץ 4 שורות פתיח (יש ${(W.lines || []).length})`)
  if (!W.welcome) M('חסרה ברכת קריין')
  if (!W.badge) S('חסר תג הישג')

  // 17.12.2026 (ברוך: "מאוד חשוב התוכן. סתם משחק ואווירה, יש הרבה"): כל עולם בנוי סביב מטרת למידה, והפעולה בידיים היא הדרך ללמוד אותה
  const L = W.learn || {}, txt = s => String(s || '').trim()
  if (!txt(L.goal)) M('חסרה מטרת למידה (learn.goal): מה הילד יודע או יכול לעשות בסוף, מתוכנית הלימודים לשכבה ולמקצוע')
  else if (len(L.goal) < 15) M('מטרת הלמידה קצרה מדי. כותבים משפט שלם: "בסוף העולם התלמידים יודעים ל..."')
  const cons = (L.concepts || []).map(txt).filter(Boolean)
  if (cons.length < 2) M(`צריך 2-6 מושגים שהעולם מלמד (learn.concepts, יש ${cons.length})`)
  else if (cons.length > 6) S(`יותר מדי מושגים לעולם אחד (${cons.length}). עדיף עד 6`)
  if (!txt(L.activity)) M('חסרה פעילות מעשית שמלמדת (learn.activity): מה עושים בידיים כדי להבין, ולא רק לראות')
  else if (!/(תופס|תפיס|מרכיב|הרכב|ממיינ|מיון|מודד|מדיד|מנסה|ניסוי|שוקל|מזיז|מסדר|בונה|בונים|מחבר|משווה|מכניס|מזרים|מסובב|מערבב|מוזג|ממלא)/.test(L.activity)) M('הפעילות המעשית לא מתארת פעולה (לתפוס, להרכיב, למיין, למדוד, לנסות). פעולה שהיא רק קישוט לא מלמדת')
  if (!txt(L.check)) M('חסרה בדיקת הבנה בסוף (learn.check): איך יודעים שהילד הבין (למשל חידון הסקה או משימת יישום)')
  const body = [...items.flatMap(it => [it.name, it.fun, ...(it.facts || []), it.task?.q, ...(it.task?.options || [])]), ...quiz.map(q => q.q)].join(' ')
  const miss = cons.filter(c => !body.includes(c.split(' ')[0]))
  if (cons.length >= 2 && miss.length) S(`מושגים שלא מופיעים בתחנות או בחידון: ${miss.join(', ')}`)
  // 17.12 (ברוך: "כל פעם רק חידון... זה משעמם"): פעילות בידיים מתוך ספריית התבניות, שמשרתת את מטרת הלמידה
  // 18.12: עולם עם עמדות (כמו "חדר הרובוטיקה") יכול לתת לכל עמדה פעילות משלה: activities: [{item: id של תחנה, type, ...}]
  const acts = Array.isArray(W.activities) ? W.activities : []
  if (acts.length) {
    if (W.activity) activityIssues(W.activity, items).forEach(([k, m]) => (k === 'M' ? M : S)(m))
    acts.forEach((A, i) => { const at = items.find(it => it.id === A?.item), n = `פעילות עמדה ${i + 1}${at ? ' (' + at.name + ')' : ''}`
      if (!at) M(`${n}: item צריך להצביע על תחנה קיימת`)
      if (['scale', 'journey'].includes(A?.type)) M(`${n}: תבנית ${A.type} משנה את כל העולם ולא מתאימה לעמדה אחת. שימו אותה ב-activity`)
      activityIssues(A, items).forEach(([k, m]) => (k === 'M' ? M : S)(`${n}: ${m}`)) })
    const ai = acts.map(a => a?.item); if (new Set(ai).size < ai.length) M('יש שתי פעילויות לאותה תחנה')
    const types = acts.map(a => a?.type), rep = types.filter((t, i) => types.indexOf(t) !== i)
    if (acts.length >= 3 && new Set(types).size < Math.ceil(acts.length * 0.6)) S(`הפעילויות בעמדות חוזרות על אותן תבניות (${[...new Set(rep)].join(', ')}). כדאי לגוון`)
  } else activityIssues(W.activity, items).forEach(([k, m]) => (k === 'M' ? M : S)(m))
  const tasks = items.filter(it => it.task?.q).length
  if (items.length && tasks < Math.ceil(items.length / 2) && quiz.length < 6) M('עולם של אווירה בלבד: כמעט אין משימות ואין חידון. עולם כזה נפסל')

  // תבנית וסגנון
  if (CAT){
    if (W.layout && !CAT.layouts.has(W.layout)) M(`התבנית "${W.layout}" לא קיימת בקוד`)
    if (W.style && CAT.styles.size && !CAT.styles.has(W.style)) S(`הסגנון "${W.style}" לא מוכר בקוד (יוצג כמעבדה)`)
  }
  if (W.layout === 'gallery' && items.length > 6) M('תבנית גלריה מתאימה לעד 6 תחנות')
  if (library){
    const same = library.filter(o => o !== W && o.layout === W.layout).length
    if (library.length >= 8 && same / library.length > .25) S(`התבנית ${W.layout} כבר בשימוש ב-${same} עולמות. שקלו תבנית פחות נפוצה`)
    const act = W.activity?.type, sameAct = act ? library.filter(o => o !== W && o.activity?.type === act).length : 0
    if (library.length >= 8 && sameAct / library.length > .2) S(`תבנית הפעילות ${act} כבר בשימוש ב-${sameAct} עולמות. כדאי לגוון`)
  }

  // תחנות
  items.forEach(it => {
    const n = `"${it.name || it.id}"`
    if (len(it.name) > LIMITS.name) S(`${n}: שם התחנה ארוך מ-${LIMITS.name} תווים`)
    const facts = it.facts || []
    if (facts.length < 2 || facts.length > 3) S(`${n}: מומלץ 2-3 עובדות (יש ${facts.length})`)
    facts.forEach(f => { if (len(f) > LIMITS.fact) S(`${n}: עובדה ארוכה מ-${LIMITS.fact} תווים`) })
    if (!it.fun) S(`${n}: אין עובדה מפתיעה`); else if (len(it.fun) > LIMITS.fun) S(`${n}: העובדה המפתיעה ארוכה מ-${LIMITS.fun} תווים`)
    if (!it.task?.q) S(`${n}: אין משימה בתחנה (נוצרת אוטומטית ופחות טובה)`)
    else {
      const opts = (it.task.options || []).filter(Boolean)
      if (opts.length < 3) M(`${n}: למשימה צריך תשובה נכונה ושתי שגויות`)
      if (!(it.task.answer >= 0 && it.task.answer < opts.length)) M(`${n}: התשובה הנכונה במשימה לא מצביעה על אפשרות`)
      if (new Set(opts).size < opts.length) M(`${n}: יש תשובות כפולות במשימה`)
      if (len(it.task.q) > LIMITS.taskQ) S(`${n}: שאלת המשימה ארוכה מ-${LIMITS.taskQ} תווים`)
      opts.forEach(o => { if (len(o) > LIMITS.option) S(`${n}: תשובה במשימה ארוכה מ-${LIMITS.option} תווים`) })
    }
    if (quiz.length && !quiz.some(q => q.answer === it.id)) S(`${n}: אף שאלה בחידון לא עונה בתחנה הזו`)
    const base = String(it.model || '').split(':')[0]
    if (!it.model) S(`${n}: אין דגם תלת-ממדי (מוצג רק אמוג'י או תמונה)`)
    else if (CAT && !['fraction', 'letter', 'number', 'solid'].includes(base) && !CAT.models.has(base)) M(`${n}: הדגם "${it.model}" לא קיים בקוד`)
    if (base === 'solid' && !(W.subjects || []).includes('מתמטיקה')) S(`${n}: גוף הנדסי מתאים רק לשיעורי גאומטריה`)
    if (!it.icon) S(`${n}: אין אמוג'י`)
    else if (GENERIC_ICONS.has(it.icon) && !(W.subjects || []).includes('אמנות')) S(`${n}: האמוג'י ${it.icon} כללי ולא מראה את הדבר עצמו`)
    if (!it.img) S(`${n}: אין תמונה (אפשר להוסיף מהספרייה בעורך)`)
  })
  const models = items.map(i => i.model).filter(Boolean)
  if (new Set(models).size < models.length) S('אותו דגם מופיע בשתי תחנות. קשה להבדיל ביניהן')

  // טקסט
  if (len(W.title) > LIMITS.title) S(`שם העולם ארוך מ-${LIMITS.title} תווים`)
  if (len(W.subtitle) > LIMITS.subtitle) S(`כותרת המשנה ארוכה מ-${LIMITS.subtitle} תווים`)
  if (!String(W.subtitle || '').trim()) S('אין כותרת משנה. היא מופיעה בדף תצוגת המורה והתקציר כשמשתפים את הקישור לעולם (דף השיתוף w/)')
  if (len(W.welcome) > LIMITS.welcome) S(`ברכת הקריין ארוכה מ-${LIMITS.welcome} תווים`)
  ;(W.lines || []).forEach(l => { if (len(l) > LIMITS.line) S(`שורת פתיח ארוכה מ-${LIMITS.line} תווים: "${l}"`) })
  const all = [W.title, W.subtitle, W.welcome, W.badge, ...(W.lines || []), ...items.flatMap(it => [it.name, it.fun, ...(it.facts || []), it.task?.q, ...(it.task?.options || [])]), ...quiz.map(q => q.q)].join(' ')
  if (/[*|]/.test(all)) M('יש בטקסט כוכבית או קו |')
  // 17.12.2026 (ברוך): כל עולם עובד גם בבקרים וגם בידיים. הוראה שמדברת רק על כפתורי השלט משאירה ילד בלי בקרים בלי דרך
  if (/(על ההדק|בהדק|את הבקר|בשלט|כפתור [ABXY]\b|בג['׳]ויסטיק)/.test(all) && !/(ביד|צביט|צובט)/.test(all)) M('יש הוראה רק לבקרים (הדק, כפתור, ג׳ויסטיק). כתבו "כוונו ולחצו" או הוסיפו את הדרך בידיים (מכוונים ביד וצובטים)')
  if (/\S\/(ת|ה|ות|ים)\b/.test(all)) M('יש ניסוח עם לוכסן (כמו "חוקר/ת"). פונים ברבים')

  // ציון: חובה מוריד 15, כדאי מוריד 2 (תמונה חסרה מורידה 1)
  const minus = must.length * 15 + should.reduce((s, x) => s + (/אין תמונה/.test(x) ? 1 : 2), 0)
  return {must, should, score: Math.max(0, 100 - minus)}
}

function load(arg){
  const text = arg === '-' ? readFileSync(0, 'utf8') : readFileSync(arg, 'utf8')
  const data = JSON.parse(text)
  const list = Array.isArray(data) ? data : [data]
  return list.map(r => r.world ? {...r.world, title: r.world.title || r.title} : r)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]){
  const args = process.argv.slice(2), asJson = args.includes('--json'), file = args.find(a => a !== '--json')
  if (!file){ console.error('שימוש: node tools/world-expert.mjs <world.json | -> [--json]'); process.exit(2) }
  if (!CAT) console.error('אזהרה: index.html לא נמצא, לא נבדקו שמות דגמים ותבניות')
  const worlds = load(file), results = worlds.map(W => ({title: W.title, ...checkWorld(W, {library: worlds.length > 1 ? worlds : null})}))
  if (asJson) console.log(JSON.stringify(results, null, 1))
  else results.forEach(r => {
    console.log(`\n${r.score >= 80 && !r.must.length ? '✅' : '⚠️'} ${r.title}: ${r.score}/100${r.note ? ' (' + r.note + ')' : ''}`)
    r.must.forEach(x => console.log('  ⛔ חובה: ' + x))
    r.should.forEach(x => console.log('  • כדאי: ' + x))
  })
  process.exit(results.some(r => r.must.length) ? 1 : 0)
}
