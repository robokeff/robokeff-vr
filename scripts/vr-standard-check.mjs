// בדיקת תקן VRKeff (docs/VR_WORLD_STANDARD.md). מריצים לפני כל דחיפה: node scripts/vr-standard-check.mjs
// כל בדיקה כאן היא דרישה שברוך ביקש במפורש. בדיקה שנכשלת = לא דוחפים.
import {readFileSync} from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const wf = readFileSync(new URL('../.github/workflows/bump-version.yml', import.meta.url), 'utf8');
const checks = [
  ['מספר גרסה פשוט (APP_NUM/VER_TXT)', /const APP_NUM = \d+; const VER_TXT =/.test(html)],
  ['הבוט מעלה את APP_NUM וכותב n ל-version.json', /APP_NUM/.test(wf) && /"n":%s/.test(wf)],
  ['שלט הלובי מציג גרסה פשוטה', html.includes("sign('VRKeff  ·  גרסה '+VER_TXT")],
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
  ['רדיו מרחוק וכפתור רדיו בתפריט', html.includes("sign('📻 רדיו'")],
  ['לוגו מעוגל על מעמד עגול', html.includes('theta-length="41"')],
  ['הגנה מלחיצה בטעות בכניסה (1.8 שניות, הידעת בלי נגיעה)', html.includes('performance.now()-(window.__rkEnterAt||0)<1800') && html.includes("hit.classList.add('clickable','rk-nopoke')")],
];
let bad = 0;
for (const [name, ok] of checks) { console.log((ok ? '✓ ' : '✗ ') + name); if (!ok) bad++; }
console.log(bad ? `\n${bad} בדיקות נכשלו. לתקן לפני דחיפה (docs/VR_WORLD_STANDARD.md).` : `\nכל ${checks.length} הבדיקות עברו.`);
process.exit(bad ? 1 : 0);
