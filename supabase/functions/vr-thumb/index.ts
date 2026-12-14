// תמונה ממוזערת לכרטיסים בספרייה ובמשקפת (480x270, JPEG קטן).
// תמונת השער המקורית נשארת כמו שהיא לתצוגה המלאה; כאן רק יוצרים עותק קטן ושומרים ב-vr_content.thumb_sm.
// נקרא אוטומטית מטריגר במסד (בכל פעם שתמונת השער משתנה), או ידנית: {content_id} לתוכן אחד, {all: true} לכולם.
// לא יוצר שום תמונה ב-AI: רק מקטין תמונה שכבר קיימת. אותה תמונה מקורית מוקטנת פעם אחת בלבד (thumbs/<hash>.jpg).
import { createClient } from "npm:@supabase/supabase-js@2";
import { decode } from "https://deno.land/x/imagescript@1.3.0/mod.ts";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "content-type": "application/json" } });
const W = 480, H = 270, Q = 72;
async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const base = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(base, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { content_id, all } = await req.json().catch(() => ({}));
  if (!all && !/^[0-9a-f-]{36}$/i.test(String(content_id))) return json({ error: "מזהה לא תקין" }, 400);
  let qy = admin.from("vr_content").select("id, thumbnail, thumb_src").not("thumbnail", "is", null);
  if (!all) qy = qy.eq("id", content_id);
  const { data: rows, error } = await qy;
  if (error) return json({ error: error.message }, 500);
  const todo = (rows || []).filter((r) => r.thumbnail && r.thumbnail !== r.thumb_src);
  // עם all מטפלים בתמונה אחת בכל קריאה (מגבלת זמן מעבד), ומחזירים כמה נשארו
  const out: unknown[] = [];
  for (const r of todo.slice(0, 1)) {
    const src = String(r.thumbnail);
    try {
      // רק תמונות מהאחסון שלנו. תמונה חיצונית: מסמנים ומשאירים את המקור (הכרטיס יציג אותה כמו קודם)
      if (!src.startsWith(base + "/storage/v1/object/public/")) {
        await admin.from("vr_content").update({ thumb_sm: null, thumb_src: src }).eq("id", r.id).eq("thumbnail", src);
        out.push({ id: r.id, skipped: "external" }); continue;
      }
      const path = `thumbs/${await sha(src)}.jpg`;
      const url = admin.storage.from("vr-world").getPublicUrl(path).data.publicUrl;
      const head = await fetch(url, { method: "HEAD" }).catch(() => null);
      if (!head?.ok) {
        const res = await fetch(src);
        if (!res.ok) throw new Error(`התמונה המקורית לא נטענה (${res.status})`);
        const img = await decode(new Uint8Array(await res.arrayBuffer()));
        if (!("cover" in img)) throw new Error("פורמט תמונה לא נתמך");
        const small = (img as any).cover(W, H);
        const bytes: Uint8Array = await small.encodeJPEG(Q);
        const up = await admin.storage.from("vr-world").upload(path, bytes, { contentType: "image/jpeg", upsert: true, cacheControl: "31536000" });
        if (up.error) throw up.error;
      }
      const { error: ue } = await admin.from("vr_content").update({ thumb_sm: url, thumb_src: src }).eq("id", r.id).eq("thumbnail", src);
      if (ue) throw ue;
      out.push({ id: r.id, url, reused: !!head?.ok });
    } catch (e) {
      const message = String((e as Error).message || e);
      try { await admin.from("vr_error_log").insert({ source: "vr-thumb", kind: "thumb", message: `thumb failed: ${message}`.slice(0, 300), detail: JSON.stringify({ id: r.id, src }) }); } catch { /* ignore */ }
      out.push({ id: r.id, error: message });
    }
  }
  return json({ ok: true, done: out, remaining: Math.max(0, todo.length - 1) });
});
