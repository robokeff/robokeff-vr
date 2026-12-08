// VRKeff world creator: builds (or improves) a full Hebrew VR learning world with Gemini.
// Input: {topic, grade, subject, style, items, quiz, notes} to create, or {world, instruction} to improve an existing world.
// Or {image: {name, topic, style}} to draw one picture for a station (stored in the public bucket "vr-world").
// Secret: GEMINI_API_KEY. Requires a signed-in staff member (verify_jwt).
import { createClient } from "jsr:@supabase/supabase-js@2";
// Models are tried in order; a model that is not available to this key (404) falls through to the next one.
const MODELS_TEXT = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash"];
const MODELS_IMAGE = ["gemini-3.1-flash-image", "gemini-3.1-flash-lite-image", "gemini-2.5-flash-image"];
async function gem(key: string, models: string[], envName: string, body: unknown) {
  const list = [...new Set([Deno.env.get(envName), ...models].filter(Boolean) as string[])];
  let r: Response | null = null;
  for (const m of list) {
    for (let i = 0; i < 2; i++) {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body) });
      if (r.status !== 429 && r.status < 500) break; await new Promise((ok) => setTimeout(ok, 2500));
    }
    const res = r!; if (res.ok || (res.status !== 404 && res.status !== 400)) return res;
    const t = await res.clone().text(); if (res.status === 400 && !/not (found|supported)|no longer available|unknown model/i.test(t)) return res;
  }
  return r!;
}
const STYLES = ["space", "body", "lab", "workshop", "ocean", "desert", "jungle", "arctic", "volcano", "forest", "ancient", "story",
  "chemlab", "robolab", "library", "planetarium", "greenhouse", "music", "spacestation", "artstudio"];
// Indoor rooms: pick one when the topic is studied in such a place (chemistry -> chemlab, coding/robots -> robolab, history/Bible/literature -> library,
// astronomy -> planetarium, plants/biology -> greenhouse, music -> music, physics/space science -> spacestation, art -> artstudio).
const STYLE_HELP = "outdoor: space, body (inside the human body), lab, workshop, ocean, desert, jungle, arctic, volcano, forest, ancient, story (fairy tale); indoor rooms: chemlab (chemistry lab), robolab (robotics & coding lab), library (old library: history, Bible, literature, language), planetarium (star dome: astronomy), greenhouse (plants, biology), music (music hall), spacestation (space station: physics, space science), artstudio (art studio)";
// 3D models the VR app can draw (see WMODELS in index.html). "name" or "name:#rrggbb" or "fraction:k/n".
// Fallback catalog (key only); the app normally sends the full catalog with Hebrew names.
const MODELS: Record<string, string> = Object.fromEntries("tree olive palm wheat barley grapes fruit pomegranate fig flower mountain snowpeak sea saltsea coast dunes crater volcano cloud sun drop planet house city temple theater castle medal shield scroll book clock robot heart fraction cat dog lion elephant horse cow fish bird butterfly rocket moon earth star telescope brain lungs tooth eye bone hand atom magnet bulb flask microscope battery gear seedling leaf mushroom cactus snowflake rainbow lightning windturbine solarpanel factory globe compass map river island lighthouse bridge pyramid tent well wall ship crown menorah column drum guitar piano note palette ball soccer trophy car bus train plane bicycle rabbit turtle frog penguin bee ant ladybug snail whale dolphin snake owl chicken camel giraffe fox letter number solid ruler scale coins pencil computer".split(" ").map((k) => [k, k]));
const LAYOUTS = ["arc", "orbit", "path", "islands", "gallery", "bubbles", "hub", "stage", "market", "portals", "spiral", "timeline"];
// The app sends its current model catalog ({key: Hebrew name}), so new models need no redeploy here.
let CAT: Record<string, string> = MODELS;
const okModel = (m: unknown) => { const [n, ...r] = String(m ?? "").split(":"), a = r.join(":"); if (!CAT[n]) return "";
  if (n === "fraction") return /^\d{1,2}\/\d{1,2}$/.test(a) ? `fraction:${a}` : "fraction:1/2";
  if (n === "letter" || n === "number") return `${n}:${a.replace(/[;"'<>|*:]/g, "").slice(0, 3) || (n === "letter" ? "א" : "1")}`;
  if (n === "solid") return /^(cube|sphere|cone|cylinder|pyramid|prism)$/.test(a) ? `solid:${a}` : "solid:cube"; return /^#[0-9a-f]{6}$/i.test(a) ? `${n}:${a}` : n; };
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
// Every failure goes to the error log (vr_error_log), so it can be followed remotely.
async function logErr(message: string, detail: unknown) {
  try { await createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!).from("vr_error_log")
    .insert({ source: "vr-world-ai", kind: "ai", message: message.slice(0, 500), detail: (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 4000) }); } catch { /* ignore */ }
}
// Gemini error → a clear Hebrew message for the teacher
function why(status: number, body: string) {
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(body)) return "המכסה של Gemini נגמרה או שיש עומס. נסו שוב בעוד דקה, או בדקו את החיוב בחשבון Google AI Studio";
  if (status === 400 && /API key|API_KEY/i.test(body)) return "מפתח ה-Gemini לא תקין";
  if (status === 403 || /PERMISSION_DENIED/i.test(body)) return "למפתח ה-Gemini אין הרשאה למודל הזה";
  if (status === 404) return "המודל לא נמצא בחשבון ה-Gemini";
  return "שירות ה-AI החזיר שגיאה " + status;
}
const str = (v: unknown, n: number) => String(v ?? "").replace(/[*|<>`]/g, "").replace(/\s+/g, " ").trim().slice(0, n);

const FORMAT = () => `Return ONLY JSON in this exact shape:
{"title": string (max 40 chars), "subtitle": string (instruction to the child, max 60),
 "icon": one emoji, "style": one of ${JSON.stringify(STYLES)} (${STYLE_HELP}),
 "layout": one of ${JSON.stringify(LAYOUTS)} (arc=exhibition pedestals, orbit=stations floating around the kids, path=numbered trail for sequences/timelines, islands=floating islands, gallery=museum room (max 6 stations), bubbles=floating bubbles, hub=mind map, stage=rotating stage, market=market stalls, portals=magic gates, spiral=rising spiral steps for growing levels/stages, timeline=straight numbered time line for history or ordered processes),
 "lines": [4 short dramatic opening lines for a cinematic intro, max 45 chars each],
 "welcome": string (narrator welcome, 1-2 sentences, tells the kids what to do),
 "badge": string (badge the class wins at the end, plural, 2-3 words, e.g. "חוקרי החלל"),
 "items": [{"name": string, "icon": one emoji that depicts the item itself, "model": the 3D model that looks like the item itself, chosen from ${JSON.stringify(CAT)} (optionally "name:#rrggbb" for color, "fraction:k/n" for fractions), or "" if none of them truly depicts it (then the emoji and an AI picture are shown big), "color": "#rrggbb", "facts": [2-3 short facts, max 60 chars each], "fun": string (one surprising fun fact, max 70), "task": {"q": a short mission question the kids answer right after this station, checking UNDERSTANDING of what was taught here (not just its name; max 80 chars), "options": [the correct answer first, then 2 plausible wrong answers; max 40 chars each]}}],
 "quiz": [{"q": string (question whose answer is exactly one of the items), "answer": index of the correct item (0-based)}]}`;
const RULES = `Every station must SHOW the real thing it teaches (the animal, plant, place, building, object), never an abstract geometric shape.
All text in correct, natural Israeli Hebrew suited to the grade, addressed to the class in plural (אתם). Gender-neutral wording, no slashes like "חוקר/ת".
Facts must be scientifically accurate and match the Israeli Ministry of Education curriculum for the grade. No violence or scary content.`;

function cleanTask(t: any) {
  if (!t?.q || !Array.isArray(t.options)) return undefined;
  const o = t.options.map((x: unknown) => str(x, 50)).filter(Boolean).slice(0, 3); if (o.length < 2) return undefined;
  const a = Number.isInteger(t.answer) && t.answer > 0 && t.answer < o.length ? t.answer : 0; if (a) o.unshift(...o.splice(a, 1));
  return { q: str(t.q, 110), options: o, answer: 0 };
}
function clean(w: any, nItems = 0) {
  const items = (Array.isArray(w?.items) ? w.items : []).slice(0, 10).map((it: any, i: number) => ({
    id: "i" + (i + 1), name: str(it?.name, 30), icon: str(it?.icon, 4) || "⭐",
    model: okModel(it?.model),
    color: /^#[0-9a-f]{6}$/i.test(it?.color) ? it.color : ["#ff7a1a", "#4da3ff", "#2fd27a", "#ffc53d", "#ff5a8a", "#c77dff"][i % 6],
    facts: (Array.isArray(it?.facts) ? it.facts : []).map((f: unknown) => str(f, 90)).filter(Boolean).slice(0, 3),
    fun: str(it?.fun, 110), task: cleanTask(it?.task), img: /^https:\/\/[a-z0-9.-]+\.supabase\.co\/storage\/v1\/object\/public\/vr-world\//.test(it?.img || "") ? it.img : "" })).filter((it: any) => it.name);
  const quiz = (Array.isArray(w?.quiz) ? w.quiz : []).map((q: any) => ({ q: str(q?.q, 110), answer: Number.isInteger(q?.answer) ? q.answer : -1 }))
    .filter((q: any) => q.q && q.answer >= 0 && q.answer < items.length).slice(0, 12)
    .map((q: any) => ({ q: q.q, answer: items[q.answer].id }));
  return { title: str(w?.title, 50), subtitle: str(w?.subtitle, 80), icon: str(w?.icon, 4) || "✨",
    style: STYLES.includes(w?.style) ? w.style : "lab", layout: LAYOUTS.includes(w?.layout) ? w.layout : "",
    lines: (Array.isArray(w?.lines) ? w.lines : []).map((l: unknown) => str(l, 60)).filter(Boolean).slice(0, 5),
    welcome: str(w?.welcome, 220), badge: str(w?.badge, 30) || "אלופי העולם", items, quiz,
    grades: (Array.isArray(w?.grades) ? w.grades : []).map((g: unknown) => str(g, 4)).filter(Boolean).slice(0, 9),
    subjects: (Array.isArray(w?.subjects) ? w.subjects : []).map((g: unknown) => str(g, 30)).filter(Boolean).slice(0, 8) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const key = Deno.env.get("GEMINI_API_KEY"); if (!key) { await logErr("no GEMINI_API_KEY secret", ""); return json({ error: "no_key", message: "חסר מפתח Gemini בהגדרות השרת" }, 503); }
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  if (b.image) return drawImage(key, b.image);
  CAT = { ...MODELS };
  if (b.models && typeof b.models === "object") for (const [k, v] of Object.entries(b.models).slice(0, 300)) if (/^[a-z0-9]{2,20}$/.test(k) && typeof v === "string") CAT[k] = str(v, 40);
  const VARIETY = Array.isArray(b.usedLayouts) && b.usedLayouts.length ? `Variety: other worlds already use these layouts (count = how often): ${JSON.stringify(b.usedLayouts.filter((x: unknown) => LAYOUTS.includes(x as string)).slice(0, 60).reduce((m: Record<string, number>, x: string) => (m[x] = (m[x] || 0) + 1, m), {}))}. Prefer a layout that fits the topic and is used less, so each world feels different.` : "";
  if (b.plan === true) return planWorld(key, b, VARIETY);
  let prompt: string;
  if (b.world && b.instruction) {
    // improve / extend an existing world, keeping item order so the quiz answers stay valid
    const w = clean(b.world);
    const asIdx = { ...w, quiz: w.quiz.map((q: any) => ({ q: q.q, answer: w.items.findIndex((i: any) => i.id === q.answer) })) };
    prompt = `You are an expert Israeli teacher and VR game designer. Improve this VR learning world according to the teacher's request.
Keep everything the request does not ask to change. Keep existing items in the same order (you may append new ones).
Teacher's request (Hebrew): ${str(b.instruction, 500)}
Current world: ${JSON.stringify(asIdx)}
${RULES}
${FORMAT()}`;
  } else {
    const topic = str(b.topic, 300); if (!topic) return json({ error: "no_topic" }, 400);
    const n = Math.min(8, Math.max(3, Number(b.items) || 6)), nq = Math.min(10, Math.max(3, Number(b.quiz) || 6));
    prompt = `You are an expert Israeli teacher and VR game designer. Design an exciting interactive VR learning world.
Topic: ${topic}. Grades: ${(Array.isArray(b.grades) ? b.grades : [b.grade]).map((g: unknown) => str(g, 4)).filter(Boolean).join(", ") || "ה"} (write so all these grades understand; if several, aim at the middle and keep it simple). Subjects: ${(Array.isArray(b.subjects) ? b.subjects : [b.subject]).map((g: unknown) => str(g, 30)).filter(Boolean).join(", ") || "general"} (connect the subjects when there are several). ${STYLES.includes(b.style) ? `Use style "${b.style}".` : "Pick the best style."}
Exactly ${n} items (stations the kids click in the 3D world, each a key concept of the topic) and exactly ${nq} quiz questions.
Teacher notes: ${str(b.notes, 400) || "none"}
${VARIETY}
${b.plan && typeof b.plan === "object" ? `The teacher already chose these settings. Follow them exactly:${b.plan.title ? ` title "${str(b.plan.title, 50)}",` : ""}${b.plan.icon ? ` icon ${str(b.plan.icon, 4)},` : ""}${STYLES.includes(b.plan.style) ? ` style "${b.plan.style}",` : ""}${LAYOUTS.includes(b.plan.layout) ? ` layout "${b.plan.layout}",` : ""}${Array.isArray(b.plan.items) && b.plan.items.length ? ` and EXACTLY these stations in this order (keep each name; write facts for each): ${JSON.stringify(b.plan.items.slice(0, 10).map((i: any) => ({ name: str(i?.name, 30), icon: str(i?.icon, 4), model: CAT[String(i?.model || "").split(":")[0]] ? i.model : "" })))}` : ""}.` : ""}
${RULES}
${FORMAT()}`;
  }
  const r = await gem(key, MODELS_TEXT, "GEMINI_WORLD_MODEL", { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.8 } });
  if (!r.ok) { const body = (await r.text()).slice(0, 2000); const msg = why(r.status, body); await logErr("world: " + msg, { status: r.status, body, topic: b.topic, instruction: b.instruction }); return json({ error: "ai_failed", message: msg, status: r.status }, 502); }
  const data = await r.json();
  const text = (data.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
  let w: any; try { w = JSON.parse(text.replace(/^```json|```$/g, "")); } catch { await logErr("world: AI returned invalid JSON", { text: text.slice(0, 1500), finish: data.candidates?.[0]?.finishReason }); return json({ error: "bad_ai_json", message: "ה-AI החזיר תשובה לא תקינה. נסו שוב" }, 502); }
  const world: any = clean(w);
  if (!world.items.length) { await logErr("world: empty world", { text: text.slice(0, 1500) }); return json({ error: "empty_world", message: "ה-AI לא החזיר תחנות. נסו לנסח את הנושא אחרת" }, 502); }
  if (b.plan && typeof b.plan === "object" && !b.world) { const P = b.plan;
    if (STYLES.includes(P.style)) world.style = P.style; if (LAYOUTS.includes(P.layout)) world.layout = P.layout;
    if (P.title) world.title = str(P.title, 50); if (P.icon) world.icon = str(P.icon, 4);
    (Array.isArray(P.items) ? P.items : []).forEach((pi: any, i: number) => { const it = world.items[i]; if (!it || !pi?.name) return;
      it.name = str(pi.name, 30); if (pi.icon) it.icon = str(pi.icon, 4); if (pi.model && okModel(pi.model)) it.model = okModel(pi.model); }); }
  if (b.world) { const old = clean(b.world); world.items.forEach((it: any, i: number) => { if (old.items[i] && old.items[i].name === it.name) it.img = old.items[i].img; });
    world.grades = old.grades; world.subjects = old.subjects; if (old.layout) world.layout = old.layout; }
  else { world.grades = (Array.isArray(b.grades) ? b.grades : []).map((g: unknown) => str(g, 4)).filter(Boolean); world.subjects = (Array.isArray(b.subjects) ? b.subjects : []).map((g: unknown) => str(g, 30)).filter(Boolean); }
  return json({ world });
});

// Step 2 of the editor: suggest all settings for a topic; the teacher edits them and then creates the world.
async function planWorld(key: string, b: any, variety: string) {
  const topic = str(b.topic, 300); if (!topic) return json({ error: "no_topic" }, 400);
  const subj = (Array.isArray(b.subjectList) ? b.subjectList : []).map((x: unknown) => str(x, 30)).filter(Boolean).slice(0, 20);
  const prompt = `You are an expert Israeli teacher and VR game designer. A teacher wants a VR learning world about: "${topic}".
Grades already marked: ${(Array.isArray(b.grades) ? b.grades : []).map((g: unknown) => str(g, 4)).join(", ") || "none"}. Subjects marked: ${(Array.isArray(b.subjects) ? b.subjects : []).map((g: unknown) => str(g, 30)).join(", ") || "none"}.
Teacher notes: ${str(b.notes, 300) || "none"}
${variety}
Suggest the best settings. Return ONLY JSON:
{"title": Hebrew title (max 40), "icon": one emoji, "style": one of ${JSON.stringify(STYLES)} (${STYLE_HELP}; prefer an indoor room when the topic is learned in such a place), "layout": one of ${JSON.stringify(LAYOUTS)} (arc=exhibition pedestals, orbit=stations floating around the kids, path=numbered trail, islands=floating islands, gallery=museum room (max 6), bubbles=floating bubbles, hub=mind map of one idea, stage=rotating stage, market=market stalls, portals=magic gates, spiral=rising spiral steps for levels/stages, timeline=numbered time line for history or ordered processes),
 "grades": recommended grades from ["א","ב","ג","ד","ה","ו","ז","ח"] (1-3, keep the marked ones if they fit), "subjects": 1-2 from ${JSON.stringify(subj)},
 "items": [5-7 stations, each a key concept that can be SHOWN as a real thing: {"name": Hebrew (max 30), "icon": one emoji of the thing itself, "model": a 3D model key from ${JSON.stringify(CAT)} that truly looks like the thing, or ""}],
 "quiz": 6 or 8 or 10, "level": "easy" | "normal" | "hard" (by the grades), "notes": short Hebrew focus for the content (max 120 chars)}
${RULES}`;
  const r = await gem(key, MODELS_TEXT, "GEMINI_WORLD_MODEL", { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.8 } });
  if (!r.ok) { const body = (await r.text()).slice(0, 2000); const msg = why(r.status, body); await logErr("plan: " + msg, { status: r.status, body, topic }); return json({ error: "ai_failed", message: msg, status: r.status }, 502); }
  const data = await r.json(); const text = (data.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
  let w: any; try { w = JSON.parse(text.replace(/^```json|```$/g, "")); } catch { await logErr("plan: invalid JSON", { text: text.slice(0, 1500) }); return json({ error: "bad_ai_json", message: "ה-AI החזיר תשובה לא תקינה. נסו שוב" }, 502); }
  const plan = { title: str(w?.title, 50), icon: str(w?.icon, 4), style: STYLES.includes(w?.style) ? w.style : "", layout: LAYOUTS.includes(w?.layout) ? w.layout : "",
    grades: (Array.isArray(w?.grades) ? w.grades : []).map((g: unknown) => str(g, 2)).filter((g: string) => "אבגדהוזח".includes(g) && g).slice(0, 8),
    subjects: (Array.isArray(w?.subjects) ? w.subjects : []).map((g: unknown) => str(g, 30)).filter((g: string) => subj.includes(g)).slice(0, 3),
    items: (Array.isArray(w?.items) ? w.items : []).slice(0, 8).map((i: any) => ({ name: str(i?.name, 30), icon: str(i?.icon, 4) || "⭐", model: okModel(i?.model).split(":")[0] })).filter((i: any) => i.name),
    quiz: [6, 8, 10].includes(Number(w?.quiz)) ? Number(w.quiz) : 8, level: ["easy", "normal", "hard"].includes(w?.level) ? w.level : "normal", notes: str(w?.notes, 160) };
  return json({ plan });
}

// One illustration per station: bright, friendly, no text, stored once in Storage.
async function drawImage(key: string, im: any) {
  const name = str(im?.name, 60), topic = str(im?.topic, 120), style = str(im?.style, 20);
  if (!name) return json({ error: "no_name" }, 400);
  const prompt = `Bright, friendly 3D-style educational illustration for children aged 6-14, for a VR learning world${style ? ` with a ${style} theme` : ""}.
Subject: "${name}"${topic ? ` (topic: ${topic})` : ""}. Accurate and clear, centered single subject, soft lighting, simple dark background, no text, no letters, no watermark.`;
  const r = await gem(key, MODELS_IMAGE, "GEMINI_IMAGE_MODEL", { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"] } });
  if (!r.ok) { const body = (await r.text()).slice(0, 2000); const msg = why(r.status, body); await logErr("image: " + msg, { status: r.status, body, name }); return json({ error: "image_failed", message: msg }, 502); }
  const data = await r.json();
  const part = (data.candidates?.[0]?.content?.parts || []).find((p: any) => p.inlineData?.data || p.inline_data?.data);
  const inline = part?.inlineData || part?.inline_data; if (!inline) { await logErr("image: no image returned", { name, finish: data.candidates?.[0]?.finishReason, text: JSON.stringify(data).slice(0, 800) }); return json({ error: "no_image", message: "לא התקבלה תמונה" }, 502); }
  const type = inline.mimeType || inline.mime_type || "image/png", ext = type.includes("jpeg") ? "jpg" : type.includes("webp") ? "webp" : "png";
  const bytes = Uint8Array.from(atob(inline.data), (c) => c.charCodeAt(0));
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const path = `img/${crypto.randomUUID()}.${ext}`;
  const up = await sb.storage.from("vr-world").upload(path, bytes, { contentType: type, upsert: false });
  if (up.error) { await logErr("image: storage failed", up.error.message); return json({ error: "store_failed", message: "שמירת התמונה נכשלה" }, 500); }
  return json({ url: sb.storage.from("vr-world").getPublicUrl(path).data.publicUrl });
}
