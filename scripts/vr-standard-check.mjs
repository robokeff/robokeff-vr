import { readdirSync as rkReaddir } from 'node:fs';
// בדיקת תקן VRKeff (docs/VR_WORLD_STANDARD.md). מריצים לפני כל דחיפה: node scripts/vr-standard-check.mjs
// כל בדיקה כאן היא דרישה שברוך ביקש במפורש. בדיקה שנכשלת = לא דוחפים.
import {readFileSync, existsSync} from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const wf = readFileSync(new URL('../.github/workflows/bump-version.yml', import.meta.url), 'utf8');
const checks = [
  ['בחירת כיתה לקול בכניסה ללובי (robokeff-voice-age), עם החלפה ב-☰', html.includes("localStorage.getItem('robokeff-voice-age')") && html.includes("sign('באיזו כיתה אתם?|כדי שהקול יתאים לכם'") && html.includes("()=>{state.agePick=1}") && html.includes('voice=this.vv(),style=this.ss()')],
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
  ['טאבלט וטלפון בלי VR: העולם פתוח במסך עם פס עזרה קטן, בלי חלון "אין VR" שמכסה (ברוך 18.12)', html.includes('function flatOrNotice(c)') && !/return noVRNotice\(c\);\n\s+const go =/.test(html) && html.includes('if (!vrOk) return flatOrNotice(c);')],
  ['יומן קריסות: WebGL שאבד, רינדור שנעצר, דגם שלא נטען, וטאבלט כמו טלפון (ברוך 18.12)', html.includes('function rkGuards()') && html.includes("'webglcontextlost'") && html.includes('הרינדור נעצר') && html.includes("'model-error'") && html.includes('rkTabletAsPhone(); rkGuards();') && html.includes('async deleteErrors(ids)')],
  ['פסנתר: גלריית שירים עם קליד מודגש (ברוך 18.12)', html.includes('mkSongs(w)') && html.includes("try { this.hit(i); } catch {}") && html.includes('base(i){')],
  ['מעמד כדורים ליד המשתמש', (html.match(/rk-grab="home:6;ball:true"/g) || []).length >= 6],
  ['בתקן יש בדיקת מומחה לפני בנייה', readFileSync(new URL('../docs/VR_WORLD_STANDARD.md', import.meta.url), 'utf8').includes('## 0. בדיקת מומחה לפני בנייה')],
  ['ערכי אחיזה מרוכזים, צביטה 6.5 ס"מ, אגרוף והשהיה בשחרור', html.includes('window.RK_GRAB = {pinch: 0.065') && html.includes('this.tipGap(h) < RK_GRAB.letGo') && html.includes('this.curl(h) < RK_GRAB.fistClose')],
  ['פסנתר אמיתי: תווים על הקלידים, צליל נמשך כל עוד לוחצים', html.includes("noteOn(i){") && html.includes("'דו#'")],
  ['שלט גרסה חדשה יוצא מ-VR לפני טעינה', html.includes("s.end().catch(fin)")],
  ['רדיו מרחוק וכפתור רדיו בתפריט', html.includes("sign(window.__rkRadioOn?'⏹ עצירת הרדיו':'📻 רדיו'")],
  ['לוגו מעוגל על מעמד עגול (לוגו VR כיף ביחס ריבועי)', html.includes('theta-length="34.6"') && html.includes('theta-length="37.9"')],
  ['הגנה מלחיצה בטעות בכניסה (1.8 שניות, הידעת בלי נגיעה)', html.includes('performance.now()-(window.__rkEnterAt||0)<1800') && html.includes("hit.classList.add('clickable','rk-nopoke')")],
  ['גבול חדר: bounded-floor עם העברת הידיים, וחזרה ל-local-floor', html.includes("requestReferenceSpace('bounded-floor')") && html.includes("xr.setReferenceSpace(null)") && html.includes('window.__rkRefSpace = got')],
  ['העברה מיד ליד (rkGrabNear עם holder)', html.includes('window.rkGrabNear = (p, max, holder)') && html.includes('if (!this.holder) this.parent = o.parent;')],
  ['חפץ לא נבלע בכף היד (rkKeepOutOfPalm)', html.includes('window.rkKeepOutOfPalm = ')],
  ['מטקה מגיעה ליד גם מרחוק', html.includes('if (c.data.bat) { holder.updateMatrixWorld(true);')],
  ['זריקה: מהירות שיא של היד ב-0.2 שניות האחרונות (כדור ×1.35)', html.includes('window.rkThrowVel(this.hist, performance.now())') && html.includes('v.multiplyScalar(1.35); rkHoopAssist') && html.includes('performance.now() - this.hist[0].t > 260')],
  ['זריקה: יד שמאטה לפני השחרור עדיין זורקת חזק (סימולציה)', (() => { try { const src = html.match(/window\.rkThrowVel = [\s\S]*?return v\.divideScalar\(n\); \};/)[0];
      class V { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } add(o) { this.x += o.x; this.y += o.y; this.z += o.z; return this; }
        subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; } divideScalar(k) { this.x /= k; this.y /= k; this.z /= k; return this; } lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; } length() { return Math.sqrt(this.lengthSq()); } }
      const w = {}; new Function('window', 'THREE', src)(w, {Vector3: V});
      // תנועה של 4 מ/ש קדימה, ואז 80 מ"ש של האטה עד עצירה (פתיחת האצבעות). מצופה: לפחות 3 מ/ש
      const h = []; let z = 0, t = 0; for (let i = 0; i < 18; i++) { const sp = i < 12 ? 4 : 4 * (1 - (i - 11) / 6); z -= sp * 0.0139; t += 13.9; h.push({p: new V(0, 1, z), t}); }
      return w.rkThrowVel(h, t).length() >= 3; } catch (e) { return false; } })()],
  ['אחיזה: כדור בכף היד, קטן בין האצבעות, מסנן One Euro נגד רעד', html.includes('window.rkHoldPose = ') && html.includes("anchor: 'palm', target: palm.clone().addScaledVector(palmN, r * 0.92 + 0.012)") && html.includes('const cut = 1.4 + 9 * h.spd')],
  ['תפיסה מרחוק: חרוט סביב הקרן, קרן מהיד עצמה, כפתור מוסתר לא חוסם', html.includes('tol = Math.min(sp.radius, 0.2) + 0.04 + 0.105 * t') && html.includes('window.rkObjRay(h.ray.object3D)') && html.includes('window.rkUiHit = rc =>') && html.includes("window.rkRayGrab?.(rc?.raycaster?.ray, window.rkUiHit(rc)?.distance ?? Infinity)")],
  ['שתי ידיים: תפריט כף היד לא חוסם תפיסה ביד שמאל כשיש חפץ באצבעות', html.includes("this.palmFacing && !window.rkGrabNear?.(this.pinchWorld(h, this.v[0]), RK_GRAB.pinch, h.proxy)") && !html.includes("!(h.side === 'left' && this.palmFacing) && this.curl(h)")],
  ['שחרור מהיר בזריקה (יד מהירה לא מחכה להשהיה)', html.includes("(h.spd || 0) < 0.7 && this.tipGap(h) < RK_GRAB.letGo")],
  ['עדכון גרסה בלי מסך שחור: יוצאים מ-VR, שלט מעדכן, כניסה חוזרת', html.includes("'*⬆ מעדכן לגרסה '") && html.includes("s.end().catch(fin)") && html.includes("sessionStorage.setItem('rk_reenter'") && html.includes("dispatchEvent(new Event('rk-granted'))")],
  ['אותיות ABC תלת־ממדיות נפרדות (במקום קובייה)', html.includes("registerComponent('rk-letter3d'") && (html.match(/rk-grab="home:25;stay:true" rk-letter3d/g) || []).length === 3],
  ['סל מאחור מימין, לא מסתיר שלטים, עם הידעת על קשת הזריקה', html.includes('rk-hoop position="2.55 0 -2.05" rotation="0 -51 0"') && html.includes('מסלול פרבולי')],
  ['מיתוג: כותרת סגולה גדולה "VR כיף", בלי כיתובים קטנים', (html.match(/value:\*VR כיף; width:[^;]+; height:[^;]+; size:1[0-9]{2}; bg:#6d28d9/g) || []).length >= 4 && !html.includes('*VR כיף|עולמות למידה חדשנית')],
  ['לוגו רובוכיף 2026 על הרצפה באמצע הלובי (בלי טלפון)', html.includes("registerComponent('rk-floorlogo'") && html.includes('<a-entity rk-floorlogo') && existsSync(new URL('../assets/floor-logo.png', import.meta.url))],
  ['פסנתר: אצבע אחת = קליד אחד, לחיצה כלפי מטה', html.includes('keyAt(p){') && html.includes('if (!this.arm.get(id) || y > k.top - 0.004') && html.includes('const W = 0.078')],
  ['פסנתר: שמות תווים גדולים בפס מעל הקלידים', html.includes('position="${x} 0.075 -0.1135" rotation="-12 0 0"') && html.includes("this.hov.has(i) ? (k.black ? '#6d28d9' : '#fde68a')")],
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
  ['קוד לא נבלע בתוך הערה // (const/let/await/return אחרי הערה באותה שורה), והרדיו קורא את כל המשפטים', (() => {
    const hits = html.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => { const m = l.match(/(?<![:'"\\/`])\/\/(?!\/)(.*)$/); return m && !/https?:/.test(l) && /\b(const|let|var|await|return)\b[^;]*;/.test(m[1]); });
    if (hits.length) console.log('   קוד בתוך הערה:', hits.map(([n, l]) => n + ': ' + l.trim().slice(0, 90)));
    return !hits.length && html.includes('const my = RKX.sayId; await p; //'); })()],
  ['הלובי בספריית העולמות ותצוגת טאבלט (lib/): כרטיס לובי קבוע, ?view=lobby טוען את כל הספרייה, שורות מקצועות נשברות, דף פתיחה בלי חיתוך', (() => {
    const f = new URL('../lib/index.html', import.meta.url); if (!existsSync(f)) return false; const lib = readFileSync(f, 'utf8');
    return lib.includes('?view=lobby&lib=1') && lib.includes('lobbyCard() + list.map') && lib.includes('lobbyCard() + \'<div class="msg"')
      && /\.chips\{[^}]*flex-wrap:wrap/.test(lib) && lib.includes('max-height:640px') && lib.includes('max-width:620px')
      && html.includes("const TV_LOBBY=TV_LIB&&TV_ID==='lobby'") && html.includes('async loadLibrary()') && html.includes('align-items:safe center'); })()],
  ['ספריית עולמות לטאבלטים (lib/): פותחת בתצוגת המורה עם lib=1, טוענת מהמסד ומציגה מצב AR', (() => {
    const f = new URL('../lib/index.html', import.meta.url); if (!existsSync(f)) return false; const lib = readFileSync(f, 'utf8');
    return lib.includes('&lib=1') && lib.includes('school_id=is.null') && html.includes("TV_LIB=PARAMS.get('lib')==='1'") && html.includes('async loadWorld(id)') && html.includes("isSessionSupported('immersive-ar')"); })()],
  ['מידע על חפץ: במבט ממושך (1.5 שניות, עד 2.2 מ׳) או בהחזקה קרובה ושקטה (עד 45 ס"מ), עם כיבוי ב-☰', html.includes("AFRAME.registerComponent('rk-infoeye'") && html.includes('window.rkInfoFor = function(el)') && html.includes('d < 0.45 && a < 0.35 && sp < 0.35') && html.includes('(held ? 700 : 1500)') && html.includes("localStorage.setItem('rk_info'") && html.includes("sc.querySelector('[rk-infoeye]')")],
  ['כוכבים מוכרים: מצביעים ביד או בבקר ומקבלים שם ועובדה, גם בעולמות חלל', (html.match(/^\s+\['[^']+', '[^']+\|[^']+', '#[0-9a-f]{6}', -?\d+, \d+, [\d.]+\]/gm) || []).length >= 8 && html.includes('window.rkPointRays = function()') && html.includes('t - this.hovT > 450') && html.includes("w.style === 'space' ? '<a-entity rk-starfield></a-entity>'") && !html.includes('Array.from({length: 140}')],
  ['רדיו מרחוק: לחיץ בהצבעה וצביטה, וגם ב-☰', html.includes("registerComponent('rk-radio', {init(){ this.el.classList.add('clickable')") && html.includes("window.__rkRadioOn?'⏹ עצירת הרדיו':'📻 רדיו'")],
  ['אין עולמות חוזרים: בדיקת האיכות של העורך מזהירה על אותה תבנית וסגנון, תבנית עמוסה, ואותה פעילות באותו מקצוע', html.includes('תבנית "${WLAYOUTS[L].name}" וסגנון זהים לעולם') && html.includes('(cnt[L] || 0) >= min + 3') && html.includes('כבר קיימת בעולם "${same.title}" באותו מקצוע') && Object.keys({arc:1,orbit:1,path:1,islands:1,gallery:1,bubbles:1,hub:1,stage:1,market:1,portals:1,spiral:1,timeline:1,map:1}).every(k => html.includes(`  ${k}:`))],
  ['ספריית הבלוקים: לכל בלוק יש קובץ אייקון, והקובץ מקושר מ-AGENTS.md ומהתקן', (() => { try { const cat = readFileSync(new URL('../docs/VR_BLOCKS_CATALOG.md', import.meta.url), 'utf8'), ids = [...cat.matchAll(/\*\*מזהה:\*\* `([a-z0-9-]+)`/g)].map(m => m[1]), icons = new Set(rkReaddir(new URL('../docs/blocks-icons/', import.meta.url)));
    return ids.length >= 40 && ids.every(i => icons.has(i + '.svg')) && readFileSync(new URL('../AGENTS.md', import.meta.url), 'utf8').includes('VR_BLOCKS_CATALOG.md') && readFileSync(new URL('../docs/VR_WORLD_STANDARD.md', import.meta.url), 'utf8').includes('VR_BLOCKS_CATALOG.md'); } catch { return false; } })()],
  ['צימוד נשאר בהחלפת רשת: config.js במטמון, משקפת מצומדת לא עוברת למצב הדגמה, ורק השרת האמיתי מנתק', (() => { const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
    return sw.includes("'./config.js'") && !sw.includes("|| url.pathname.endsWith('config.js') ||") && html.includes("if (DEMO && !previewMode && !AUTO_PAIR && LS.get('rk_dev_token'))") && html.includes("/unpaired/.test(e.message) && !api.demo") && !/unpaired\/\.test\(e\.message\)\) \{ TS\.del/.test(html); })()],
  ['שליחת תוכן כגלריה: תמונה לכל עולם, הלובי ראשון ותמיד מוצג, החלפת תמונה מהכרטיס, והלובי סוגר קודם את העולם הפתוח', html.includes('<div class="pick gal">${lobbyCard()}${ok.map(c => sendCard(c))') && html.includes('data-cid="__campus" data-always="1"') && html.includes("if (b.dataset.always) { b.style.display = ''; return; }") && html.includes("api.send(ids, 'home', {lobby: true})") && html.includes("if (c.payload?.lobby) { if (campus && window.rkCampusHome) window.rkCampusHome(); else if (campus?.home) campus.home(); else { goHome(); startCampus(); } }") && html.includes('id="cdup"') && html.includes('api.saveCover(')],
  ['צפייה במסך המשקפת: מסך מלא אמיתי (Fullscreen API ונפילה לכל הדף), כל בורר מסך מלא בכלל נפרד, רקע מטושטש לתמונה, וקריינות מסונכרנת מהמשקפת', html.includes('const req = stage.requestFullscreen || stage.webkitRequestFullscreen;') && html.includes("stage.classList.add('cast-max')") && html.includes('.cast-stage:fullscreen{') && html.includes('.cast-stage:-webkit-full-screen{') && !html.includes('.cast-stage:fullscreen,.cast-stage:-webkit-full-screen') && html.includes('img.src = bgImg.src =') && html.includes('הקריינות של המשקפת מושמעת גם כאן') && html.includes("window.rkCastSay?.(buf.rkUrl)") && html.includes("sb.rpc('vr_cast_say'") && html.includes('say_url, say_at')],
  ['פעילות לכל עמדה (activities): הכפתור הירוק מתחלף לפעילות של העמדה, נבנית פעילות אחת בכל רגע, והבודק מוודא תבניות שונות', html.includes("const stAct = (cfg.activities || [])") && html.includes("el.querySelectorAll('.rk-act, .rk-act-extra').forEach(x => x.remove())") && readFileSync(new URL('../tools/world-expert.mjs', import.meta.url), 'utf8').includes('Array.isArray(W.activities)')],
  ['לובי: לוגו VR כיף והסלוגן על כל העמדות, לוגו רובוכיף רק באמצע (על הרצפה), וקוביות רגילות לצד האותיות', (() => { const a = html.indexOf('function lobbyEnv(){'), b = html.indexOf('rk-floorlogo position="0 .004 0"'); if (a < 0 || b < a) return false; const L = html.slice(a, b);
    return !L.includes('robokeff-logo-2026.png') && (L.match(/class="rk-slogan"/g) || []).length >= 5 && L.includes('למידה חווייתית חדשנית בעידן ה־AI') && (L.match(/src:assets\/icon-512\.png|src="assets\/icon-512\.png"/g) || []).length >= 5 && L.includes('rk-letter3d="t:A;') && (L.match(/width="\.07" height="\.07" depth="\.07"/g) || []).length >= 4; })()],
  ['תבנית אולם תצוגה: לוח פתיחה עם לוגו רובוכיף, ובכל עמדה תמונה אמיתית, לוח מידע (מה עושים, מושגים, מה מתפתח) ודגם ללחיצה', html.includes("showroom:{name: 'אולם תצוגה") && html.includes("case 'showroom':") && html.includes("if (L === 'showroom') return WSHOW.intro(w, S);") && html.includes('*🎯 מה הילדים עושים בשיעור') && html.includes('${WSHOW.lines(it)}') && html.includes('assets/robokeff-logo-2026.png" position="1.3') && existsSync(new URL('../assets/robokeff-room/metalab.jpg', import.meta.url))],
  ['חלון התחלת שיעור מציג תמונה לכל שיעור, כמו הגלריה של שליחת תוכן', html.includes('function pickThumb(c, ic)') && html.includes('${pickThumb(contentById(l.steps[0])')],
  ['סדנת הבנייה (builtin:clics-builder): רשומה בכל המקומות, נפתחת בבחירת כיתה, ידיים בצבע עור, ושומרת דגמים עם מגבלה והודעות שגיאה', (() => {
    const at = html.indexOf('async function buildClicsBuilder('), body = at < 0 ? '' : html.slice(at, html.indexOf('async function buildGeometryLab(', at));
    return body.includes("btn('grade:kids'") && body.includes("btn('grade:teen'") && body.includes('modelColor: #f2c9a0') && body.includes('CLX_MAX_SAVED')
      && (html.match(/builtin:clics-builder/g) || []).length >= 8 && html.includes("u === 'builtin:clics-builder'") && html.includes("key==='builtin:clics-builder')await buildClicsBuilder(el,session)"); })()],
];
let bad = 0;
for (const [name, ok] of checks) { console.log((ok ? '✓ ' : '✗ ') + name); if (!ok) bad++; }
console.log(bad ? `\n${bad} בדיקות נכשלו. לתקן לפני דחיפה (docs/VR_WORLD_STANDARD.md).` : `\nכל ${checks.length} הבדיקות עברו.`);
process.exit(bad ? 1 : 0);
