// בדיקת תקן VRKeff (docs/VR_WORLD_STANDARD.md). מריצים לפני כל דחיפה: node scripts/vr-standard-check.mjs
// כל בדיקה כאן היא דרישה שברוך ביקש במפורש. בדיקה שנכשלת = לא דוחפים.
import {readFileSync} from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const wf = readFileSync(new URL('../.github/workflows/bump-version.yml', import.meta.url), 'utf8');
const checks = [
  ['מספר גרסה פשוט (APP_NUM/VER_TXT)', /const APP_NUM = \d+; const VER_TXT =/.test(html)],
  ['הבוט מעלה את APP_NUM וכותב n ל-version.json', /APP_NUM/.test(wf) && /"n":%s/.test(wf)],
  ['שלט הלובי מציג גרסה פשוטה', html.includes("sign(RK_BRAND+'  ·  גרסה '+VER_TXT")],
  ['מספר אפליקציית המשקפת לא מוצג בכרטיס הגרסה', !/אפליקציית המשקפת ' \+ appV/.test(html)],
  ['הקראה דולקת בכל כניסה', html.includes("if (this.voice === 'off') this.voice = p.lastVoice || 'Kore';")],
  ['טעינה מראש של הקראת כפתורי המצב בכניסה ללובי', /RKX\.prewarm\(\['מצב ישיבה','מצב עמידה','מצב הליכה בחדר'/.test(html)],
  ['תנועה בלובי (rk-move פעיל)', html.includes("if(mv&&!mv.isPlaying&&mode!=='room'&&mode!=='keys')mv.play();")],
  ['כפתורי הגדרות המשקפת הוסרו', !/<[^>]*\b(data-msettings|data-gb|data-gs)\b[^>]*>/.test(html)],
  ['קריינות מהירה (1.22)', html.includes('src.playbackRate.value = 1.22')],
  ['פינת משחקים סגורה בכל כניסה (לא נשמרת)', html.includes('const pcOn=()=>!!window.__rkPC;')],
  ['בקשת bounded-floor לגבול החדר', (html.match(/bounded-floor/g) || []).length >= 5],
  ['תפיסה מקופסה הדוקה ולא מכדור עוטף', html.includes('d = b.distanceToPoint(p)')],
  ['חפץ נצמד לכף היד', html.includes('window.rkSnapHeld = ')],
  ['תפיסה מרחוק בהצבעה', html.includes('window.rkRayGrab = ') && (html.match(/rkRayGrab\?\./g) || []).length >= 2],
  ['חפץ שנפל חוזר למעמד (3 שניות)', html.includes('this.data.stay ? Math.min(this.data.home, 3)')],
  ['סל: התנגשות בלוח ובטבעת', html.includes('// הלוח: חזית ב-z=-0.085') && html.includes('// הטבעת: מעגל ברדיוס 0.16')],
  ['סל: לוח ניקוד ושיא', html.includes("rk_hoop_best")],
  ['עזרת זריקה לסל', html.includes('window.rkHoopAssist = ')],
  ['רדיו מדבר (RK_RADIO_SHOW)', html.includes('window.RK_RADIO_SHOW = [')],
  ['פינת משחקים מוסתרת כברירת מחדל', html.includes('<a-entity class="rk-playcorner" visible="false">')],
  ['שמי כוכבים בלובי', html.includes("registerComponent('rk-starfield'")],
  ['לוגו המובילים רק בעולם הדבורה (לא בלובי)', !/lobbyEnv0[\s\S]{0,4000}787/.test(html.slice(html.indexOf('function lobbyEnv0'), html.indexOf('function lobbyEnv0') + 4000))],
  ['סל לכל חפץ נזרק (לא רק כדור), עם בדיקה רציפה של הלוח', html.includes("if (!g || g.data?.bat || !e.object3D) continue;") && html.includes('pz >= -0.085 + r')],
  ['צליל מיידי בסל', html.includes("< Math.max(0.08, 0.16 - (e._rkR || 0.09) * 0.4) && t - this.last > 1200) { try { RKX.fx('win'); } catch {}")],
  ['אין מוזיקת רקע אוטומטית (רק כשהמשתמש מדליק 🎵)', html.includes('if (!opt?.user && !this.music)') && html.includes('this.music = p.m18 === true;')],
  ['רדיו דיבור בלבד, בלי מוזיקה', !html.includes("RKX.__radio = 'space'; RKX.playMusic('space')")],
  ['סגירת מדריך עוצרת את ההקראה', html.includes("if (k === 'close') { try { RKX.shutUp(); } catch {}")],
  ['רק קולות Google, בלי קול הדפדפן הרובוטי', html.includes("if (cloudOnly || voice !== 'browser' || !window.speechSynthesis) return done();")],
  ['לוגו VRKeff כתמונת PNG (לא SVG בתוך הסצנה)', !/<a-image src="assets\/logo\.svg"/.test(html) && /icon-512\.png/.test(html)],
  ['פסנתר גדול קרוב (2 אוקטבות)', html.includes('rk-piano="oct:2"')],
  ['מעמד כדורים ליד המשתמש', (html.match(/rk-grab="home:6;ball:true"/g) || []).length >= 6],
  ['בתקן יש בדיקת מומחה לפני בנייה', readFileSync(new URL('../docs/VR_WORLD_STANDARD.md', import.meta.url), 'utf8').includes('## 0. בדיקת מומחה לפני בנייה')],
  ['ערכי אחיזה מרוכזים, צביטה 6.5 ס"מ, אגרוף והשהיה בשחרור', html.includes('window.RK_GRAB = {pinch: 0.065') && html.includes('this.tipGap(h) < RK_GRAB.letGo') && html.includes('this.curl(h) < RK_GRAB.fistClose')],
  ['פסנתר אמיתי: תווים על הקלידים, צליל נמשך כל עוד לוחצים', html.includes("noteOn(i){") && html.includes("'דו#'")],
  ['שלט גרסה חדשה יוצא מ-VR לפני טעינה', html.includes("s.end().catch(fin)")],
  ['רדיו מרחוק וכפתור רדיו בתפריט', html.includes("sign(window.__rkRadioOn?'⏹ עצירת הרדיו':'📻 רדיו'")],
  ['לוגו מעוגל על מעמד עגול', html.includes('theta-length="41"')],
  ['הגנה מלחיצה בטעות בכניסה (1.8 שניות, הידעת בלי נגיעה)', html.includes('performance.now()-(window.__rkEnterAt||0)<1800') && html.includes("hit.classList.add('clickable','rk-nopoke')")],
  ['גבול חדר: bounded-floor עם העברת הידיים, וחזרה ל-local-floor', html.includes("requestReferenceSpace('bounded-floor')") && html.includes("xr.setReferenceSpace(null)") && html.includes('window.__rkRefSpace = got')],
  ['העברה מיד ליד (rkGrabNear עם holder)', html.includes('window.rkGrabNear = (p, max, holder)') && html.includes('if (!this.holder) this.parent = o.parent;')],
  ['חפץ לא נבלע בכף היד (rkKeepOutOfPalm)', html.includes('window.rkKeepOutOfPalm = ')],
  ['מטקה מגיעה ליד גם מרחוק', html.includes('if (c.data.bat) { holder.updateMatrixWorld(true);')],
  ['זריקה חזקה (כדור ×1.6)', html.includes('v.multiplyScalar(1.6); rkHoopAssist')],
  ['פסנתר: אצבע אחת = קליד אחד, לחיצה כלפי מטה', html.includes('if (py == null || !(py - PAD > p.y - PAD)) return;') && html.includes('const W = 0.068')],
  ['פסנתר: שמות תווים גדולים בפס מעל הקלידים', html.includes('position="${x} 0.05 -0.1135"')],
  ['לחיצה ביד: שטח גדול, מסלול האצבע והדגשה', html.includes('pokeHover(h, tip)') && html.includes('box.expandByScalar(0.022)')],
  ['עדכון גרסה בתוך ה-VR (sessiongranted)', html.includes("addEventListener?.('sessiongranted'")],
  ['סל אמיתי עם רשת וכדורסל', html.includes("registerComponent('rk-net'") && (html.match(/rk-bball radius/g) || []).length >= 6],
  ['רדיו: כפתור עצירה בתפריט', html.includes("'⏹ עצירת הרדיו'") && html.includes('window.rkRadioStop = ')],
  ['יד שאבדה מוסתרת', html.includes('if (h.hand.object3D.visible !== show)')],
  ['VR כיף גדול על שולחן המטקות', html.includes('he-text="value:*VR כיף; width:.72; height:.24')],
  ['ידיים בצבע עור בכל הסצנות', !/hand-tracking-controls="hand: (left|right)"/.test(html)],
  ['תפריט ☰: מסגרת מחושבת מהכפתורים ובדיקה בזמן ריצה', html.includes('window.rkMenuGrid(acts.length,MG)') && html.includes("window.rkFrameCheck('☰ תפריט לובי',cells)") && !html.includes("shade.setAttribute('width',3.5)")],
  ['תפריט ☰: כל כפתור בתוך המסגרת (1 עד 24 כפתורים)', (() => { try { const src = html.match(/window\.rkMenuGrid = [\s\S]*?\n};/)[0]; const f = new Function(src.replace('window.rkMenuGrid =', 'return')).call();
    const o = {cols: 4, dx: .9, dy: .42, bw: .84, bh: .36, top: 2.62, pad: .1, head: .4};
    for (let n = 1; n <= 24; n++) { const g = f(n, o), F = g.frame, t = F.y + F.h / 2, b = F.y - F.h / 2;
      if (g.at.some(a => Math.abs(a.x) + a.w / 2 > F.w / 2 + 1e-6 || a.y + a.h / 2 > t - o.head + 1e-6 || a.y - a.h / 2 < b - 1e-6)) return false; } return true; } catch { return false; } })()],
  ['צליל: מודול מרכזי עם ערוצים, מגביל, מאזין שזז עם הראש ובדיקת צליל', html.includes('AUDIO: {bus: {voice: 1, music: 0.8, fx: 0.9, ui: 0.6}') && html.includes('createDynamicsCompressor()') && html.includes("registerComponent('rk-listener'") && html.includes('RKX.hear(this.el.camera)') && html.includes("['🔊 בדיקת צליל',()=>RKX.test()]")],
  ['צליל: אין צליל שנוצר מחוץ ל-RKX (חוץ משורה rk-audio-ok)', (() => { const a = html.indexOf('const RKX = {'), b = html.indexOf('window.RKX = RKX;'); if (a < 0 || b < a) return false;
    const out = (html.slice(0, a) + html.slice(b)).split('\n').filter(l => /createOscillator|createBufferSource|new Audio\(|new \(window\.AudioContext|new AudioContext|RKX\.master|\.connect\(voice\.master\)/.test(l) && !l.includes('rk-audio-ok'));
    const bee = readFileSync(new URL('../games/bee787/game.mjs', import.meta.url), 'utf8').split('\n').filter(l => /connect\(voice\.master\)|new AudioContext|new Audio\(/.test(l) && !l.includes('rk-audio-ok'));
    if (out.length || bee.length) console.log('   צליל מחוץ למודול:', [...out, ...bee].map(l => l.trim().slice(0, 90)));
    return !out.length && !bee.length; })()],
  ['צליל: חפצים נשמעים מהמקום שלהם (פסנתר, סל, רדיו, תפיסה)', html.includes("out.connect(RKX.dest('fx', this.keyPos(k)))") && html.includes("RKX.fx('win', this.c.clone())") && html.includes("document.querySelector('[rk-radio]')?.object3D || null, {voice})") && html.includes("RKX.fx('select', this.el)")],
  ['מיתוג "VR כיף · מבית רובוכיף" (RK_BRAND) בלובי, בתפריטים ובמסך הניהול', html.includes("const RK_BRAND = 'VR כיף · מבית רובוכיף';") && (html.match(/RK_BRAND/g) || []).length >= 8],
  ['שלט לובי לא מקבל את הלחיצה שציירה אותו (0.35 שניות)', html.includes('performance.now()-born>350')],
  ['עדכון גרסה מתוך ☰ ובדיקת גרסה בפתיחה', html.includes("'⬆ עדכון לגרסה '") && html.includes('window.rkCheckVersion = checkVersion')],
];
let bad = 0;
for (const [name, ok] of checks) { console.log((ok ? '✓ ' : '✗ ') + name); if (!ok) bad++; }
console.log(bad ? `\n${bad} בדיקות נכשלו. לתקן לפני דחיפה (docs/VR_WORLD_STANDARD.md).` : `\nכל ${checks.length} הבדיקות עברו.`);
process.exit(bad ? 1 : 0);
