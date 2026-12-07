// VRKeff world creator: builds (or improves) a full Hebrew VR learning world with Gemini.
// Input: {topic, grade, subject, style, items, quiz, notes} to create, or {world, instruction} to improve an existing world.
// Secret: GEMINI_API_KEY. Requires a signed-in staff member (verify_jwt).
const MODEL = "gemini-2.5-flash";
const STYLES = ["space", "body", "lab", "workshop", "ocean", "desert", "jungle", "arctic", "volcano", "forest", "ancient", "story"];
const SHAPES = ["sphere", "box", "cone", "cylinder", "torus", "tetra", "octa", "dodeca", "icosa"];
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const str = (v: unknown, n: number) => String(v ?? "").replace(/[*|<>`]/g, "").replace(/\s+/g, " ").trim().slice(0, n);

const FORMAT = `Return ONLY JSON in this exact shape:
{"title": string (max 40 chars), "subtitle": string (instruction to the child, max 60),
 "icon": one emoji, "style": one of ${JSON.stringify(STYLES)},
 "lines": [4 short dramatic opening lines for a cinematic intro, max 45 chars each],
 "welcome": string (narrator welcome, 1-2 sentences, tells the kids what to do),
 "badge": string (badge the class wins at the end, plural, 2-3 words, e.g. "חוקרי החלל"),
 "items": [{"name": string, "icon": one emoji, "shape": one of ${JSON.stringify(SHAPES)}, "color": "#rrggbb", "facts": [2-3 short facts, max 60 chars each], "fun": string (one surprising fun fact, max 70)}],
 "quiz": [{"q": string (question whose answer is exactly one of the items), "answer": index of the correct item (0-based)}]}`;
const RULES = `All text in correct, natural Israeli Hebrew suited to the grade, addressed to the class in plural (אתם). Gender-neutral wording, no slashes like "חוקר/ת".
Facts must be scientifically accurate and match the Israeli Ministry of Education curriculum for the grade. No violence or scary content.`;

function clean(w: any, nItems = 0) {
  const items = (Array.isArray(w?.items) ? w.items : []).slice(0, 10).map((it: any, i: number) => ({
    id: "i" + (i + 1), name: str(it?.name, 30), icon: str(it?.icon, 4) || "⭐",
    shape: SHAPES.includes(it?.shape) ? it.shape : SHAPES[i % SHAPES.length],
    color: /^#[0-9a-f]{6}$/i.test(it?.color) ? it.color : ["#ff7a1a", "#4da3ff", "#2fd27a", "#ffc53d", "#ff5a8a", "#c77dff"][i % 6],
    facts: (Array.isArray(it?.facts) ? it.facts : []).map((f: unknown) => str(f, 90)).filter(Boolean).slice(0, 3),
    fun: str(it?.fun, 110) })).filter((it: any) => it.name);
  const quiz = (Array.isArray(w?.quiz) ? w.quiz : []).map((q: any) => ({ q: str(q?.q, 110), answer: Number.isInteger(q?.answer) ? q.answer : -1 }))
    .filter((q: any) => q.q && q.answer >= 0 && q.answer < items.length).slice(0, 12)
    .map((q: any) => ({ q: q.q, answer: items[q.answer].id }));
  return { title: str(w?.title, 50), subtitle: str(w?.subtitle, 80), icon: str(w?.icon, 4) || "✨",
    style: STYLES.includes(w?.style) ? w.style : "lab",
    lines: (Array.isArray(w?.lines) ? w.lines : []).map((l: unknown) => str(l, 60)).filter(Boolean).slice(0, 5),
    welcome: str(w?.welcome, 220), badge: str(w?.badge, 30) || "אלופי העולם", items, quiz };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const key = Deno.env.get("GEMINI_API_KEY"); if (!key) return json({ error: "no_key" }, 503);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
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
${FORMAT}`;
  } else {
    const topic = str(b.topic, 300); if (!topic) return json({ error: "no_topic" }, 400);
    const n = Math.min(8, Math.max(3, Number(b.items) || 6)), nq = Math.min(10, Math.max(3, Number(b.quiz) || 6));
    prompt = `You are an expert Israeli teacher and VR game designer. Design an exciting interactive VR learning world.
Topic: ${topic}. Grade: ${str(b.grade, 20) || "ה"}. Subject: ${str(b.subject, 40) || "general"}. ${STYLES.includes(b.style) ? `Use style "${b.style}".` : "Pick the best style."}
Exactly ${n} items (stations the kids click in the 3D world, each a key concept of the topic) and exactly ${nq} quiz questions.
Teacher notes: ${str(b.notes, 400) || "none"}
${RULES}
${FORMAT}`;
  }
  let r: Response | null = null;
  for (let i = 0; i < 2; i++) {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${Deno.env.get("GEMINI_WORLD_MODEL") || MODEL}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.8 } }) });
    if (r.status !== 429 && r.status < 500) break; await new Promise((ok) => setTimeout(ok, 2500));
  }
  if (!r!.ok) return json({ error: "ai_failed", status: r!.status, detail: (await r!.text()).slice(0, 300) }, 502);
  const data = await r!.json();
  const text = (data.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
  let w: any; try { w = JSON.parse(text.replace(/^```json|```$/g, "")); } catch { return json({ error: "bad_ai_json", detail: text.slice(0, 200) }, 502); }
  const world = clean(w);
  if (!world.items.length) return json({ error: "empty_world" }, 502);
  return json({ world });
});
