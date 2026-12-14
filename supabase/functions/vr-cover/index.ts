// תמונת שער לתוכן. שני מצבים, רק מנהל-על:
//  1. {content_id, ai: true, hint?}  — תמונת AI שמתאימה לשיעור (כותרת, מקצוע, כיתות, תחנות), ביחס 16:9, בלי טקסט בתוך התמונה.
//     התמונות נשמרות לפי תוכן הבקשה (covers/ai/<hash>), כך שאותו שיעור לא מצויר פעמיים ולא מחויב פעמיים.
//     לפני ציור בודקים גם בספרייה המשותפת (ai_assets, kind=cover, לפי שם השיעור), וכל תמונה חדשה נרשמת שם לשימוש חוזר.
//  2. {content_id, image}            — JPEG מוכן (צילום מהעולם או העלאה ידנית).
// שומרים ב-Storage (vr-world/covers/...) ומעדכנים את vr_content.thumbnail.
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "content-type": "application/json" } });
const MODELS_IMAGE = ["gemini-3.1-flash-image", "gemini-3.1-flash-lite-image", "gemini-2.5-flash-image"];
const str = (v: unknown, n: number) => String(v ?? "").replace(/[*|<>`]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
// מפתח הספרייה המשותפת: "cover|" + שם השיעור בלי סימני פיסוק (כמו שאר המערכות)
const coverKey = (t: unknown) => "cover|" + String(t ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
// מנסים כמה מודלים: מודל שלא קיים (404/400) מדלגים עליו, עומס (429/5xx) מנסים שוב פעם אחת
async function gem(key: string, body: any) {
  const list = [...new Set([Deno.env.get("GEMINI_IMAGE_MODEL"), ...MODELS_IMAGE].filter(Boolean) as string[])];
  let r: Response | null = null, last = "";
  for (const m of list) {
    for (let i = 0; i < 2; i++) {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body) });
      if (r.status !== 429 && r.status < 500) break; await new Promise((ok) => setTimeout(ok, 2500));
    }
    if (r!.ok) return r!;
    last = await r!.clone().text();
    // imageConfig לא נתמך במודל ישן: מנסים אותו מודל בלי יחס תמונה
    if (r!.status === 400 && /imageConfig|aspect/i.test(last) && body.generationConfig?.imageConfig) {
      const b2 = { ...body, generationConfig: { responseModalities: ["IMAGE"] } };
      const r2 = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(b2) });
      if (r2.ok) return r2; r = r2; last = await r2.clone().text();
    }
    if (!(r!.status === 404 || (r!.status === 400 && /not (found|supported)|no longer available|unknown model/i.test(last)) || r!.status === 429)) return r!;
  }
  return r!;
}
function lessonPrompt(c: any, hint: string) {
  const w = c.world || {};
  const items = (w.items || []).map((it: any) => str(it.name, 40)).filter(Boolean).slice(0, 8);
  const grades = (w.grades || []).join(", ");
  const subject = str((w.subjects || [])[0] || c.category, 40);
  const isCode = w.layout === "code";
  return `Cover image for a school VR lesson in Israel, shown as a card in a lesson menu. Wide 16:9 landscape composition.
Lesson title (Hebrew): "${str(c.title, 80)}".${str(w.subtitle || c.description, 140) ? ` About: "${str(w.subtitle || c.description, 140)}".` : ""}
Subject: ${subject || "general"}.${grades ? ` School grades (Hebrew letters): ${grades}.` : ""}
${items.length ? `Key things the lesson shows (Hebrew names): ${items.join("; ")}. Show several of them together in one inviting scene.` : ""}
${isCode ? "Show a friendly robot on a grid board with arrows, loops and coding blocks." : ""}
${hint ? `Extra direction: ${str(hint, 200)}.` : ""}
Style: rich, colorful, high-quality 3D illustration, cinematic lighting and depth, an immersive world the viewer wants to step into, accurate content, suitable for students aged 8-15 and their teachers.
Leave calm space at the bottom for a title overlay. Absolutely no text, no letters, no numbers, no logos, no watermark.`;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  try {
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: who } = await admin.auth.getUser(jwt);
    if (!who?.user) return json({ error: "החיבור ללוח הניהול נותק. צריך להיכנס שוב עם הקוד ולנסות שוב.", code: "auth" }, 401);
    const { data: prof } = await admin.from("vr_profiles").select("role, active").eq("user_id", who.user.id).maybeSingle();
    if (prof?.role !== "super_admin" || !prof.active) return json({ error: "יצירת תמונות שער פתוחה רק למנהל-על. משתמש אחר לא יכול ליצור או להחליף תמונות." }, 403);
    const { content_id, image, ai, hint, fresh } = await req.json();
    if (!/^[0-9a-f-]{36}$/i.test(String(content_id))) return json({ error: "מזהה לא תקין" }, 400);

    if (ai) {
      const key = Deno.env.get("GEMINI_API_KEY"); if (!key) return json({ error: "חסר מפתח Gemini בשרת (GEMINI_API_KEY)" }, 503);
      const { data: c, error: ce } = await admin.from("vr_content").select("id, title, description, category, url, world").eq("id", content_id).single();
      if (ce || !c) return json({ error: "התוכן לא נמצא" }, 404);
      const key0 = coverKey(c.title);
      // ספרייה משותפת לכל המערכות: אם כבר יש תמונת שער לשיעור בשם הזה, משתמשים בה בלי לשלם (חוץ מ"צור תמונה חדשה")
      if (!fresh && !str(hint, 200) && key0.length > 6) {
        const { data: lib } = await admin.from("ai_assets").select("id, url, uses").eq("kind", "cover").eq("key", key0).maybeSingle();
        if (lib?.url) {
          await admin.from("vr_content").update({ thumbnail: lib.url }).eq("id", content_id);
          await admin.from("ai_assets").update({ uses: (lib.uses || 0) + 1, last_used: new Date().toISOString() }).eq("id", lib.id);
          return json({ ok: true, url: lib.url, cached: true });
        }
      }
      const prompt = lessonPrompt(c, str(hint, 200));
      const h = await sha(prompt + (fresh ? "|" + Date.now() : ""));
      // ספרייה משותפת: אם כבר ציירנו בדיוק את זה, משתמשים שוב בלי לשלם
      for (const ext of ["jpg", "png", "webp"]) {
        const url = admin.storage.from("vr-world").getPublicUrl(`covers/ai/${h}.${ext}`).data.publicUrl;
        const head = await fetch(url, { method: "HEAD" }).catch(() => null);
        if (head?.ok) { await admin.from("vr_content").update({ thumbnail: url }).eq("id", content_id); return json({ ok: true, url, cached: true }); }
      }
      const r = await gem(key, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "16:9" } } });
      if (!r.ok) {
        const t = (await r.text()).slice(0, 600);
        try { await admin.from("vr_error_log").insert({ source: "vr-cover", kind: "ai", message: `cover ai failed ${r.status}`.slice(0, 300), detail: JSON.stringify({ content_id, t }) }); } catch { /* ignore */ }
        return json({ error: r.status === 429 ? "נגמרה המכסה של יצירת התמונות ב-Gemini. נסו שוב מאוחר יותר (או בדקו בלשונית ההתראות)" : `יצירת התמונה נכשלה (${r.status})` }, 502);
      }
      const data = await r.json();
      const part = (data.candidates?.[0]?.content?.parts || []).find((p: any) => p.inlineData?.data || p.inline_data?.data);
      const inline = part?.inlineData || part?.inline_data;
      if (!inline) return json({ error: "המודל לא החזיר תמונה (" + (data.candidates?.[0]?.finishReason || "בלי סיבה") + "). נסו שוב, אפשר עם הנחיה אחרת" }, 502);
      const type = inline.mimeType || inline.mime_type || "image/png", ext = type.includes("jpeg") ? "jpg" : type.includes("webp") ? "webp" : "png";
      const bytes = new Uint8Array(await (await fetch(`data:${type};base64,${inline.data}`)).arrayBuffer());
      const path = `covers/ai/${h}.${ext}`;
      const up = await admin.storage.from("vr-world").upload(path, bytes, { contentType: type, upsert: true, cacheControl: "31536000" });
      if (up.error) throw up.error;
      const url = admin.storage.from("vr-world").getPublicUrl(path).data.publicUrl;
      const { error } = await admin.from("vr_content").update({ thumbnail: url }).eq("id", content_id);
      if (error) throw error;
      // רושמים בספרייה המשותפת (ציור חדש מחליף את הקודם לאותו שם)
      try { await admin.from("ai_assets").upsert({ kind: "cover", key: key0, subject: key0.slice(6), style: str(c.world?.style, 40) || null, url, project: "vrkeff", model: "gemini-image", last_used: new Date().toISOString() }, { onConflict: "kind,key" }); } catch { /* ignore */ }
      return json({ ok: true, url });
    }

    const m = /^data:image\/jpeg;base64,(.+)$/.exec(String(image || ""));
    if (!m) return json({ error: "צריך תמונת JPEG" }, 400);
    const bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
    if (bytes.length > 900_000) return json({ error: "התמונה גדולה מדי" }, 413);
    const path = `covers/${content_id}.jpg`;
    const up = await admin.storage.from("vr-world").upload(path, bytes, { contentType: "image/jpeg", upsert: true, cacheControl: "3600" });
    if (up.error) throw up.error;
    const url = admin.storage.from("vr-world").getPublicUrl(path).data.publicUrl + "?v=" + Date.now();
    const { error } = await admin.from("vr_content").update({ thumbnail: url }).eq("id", content_id);
    if (error) throw error;
    return json({ ok: true, url });
  } catch (e) { return json({ error: String((e as Error).message || e) }, 500); }
});
