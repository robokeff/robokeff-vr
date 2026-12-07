// VRKeff: automatic AI pictures for world stations.
// Called by the database trigger vr_world_images (pg_net) whenever a world is saved with stations that have no picture.
// Auth: header x-rk-hook must match vr_hook_keys('world_images'), which only the service role can read.
// Station fields it uses: img (picture URL), noimg (the teacher removed the picture: never redraw),
// img_try (failed attempts, stops after 2), img_wait (drawing in progress, so a second save does not draw twice).
import { createClient } from "jsr:@supabase/supabase-js@2";
const MODELS_IMAGE = ["gemini-3.1-flash-image", "gemini-3.1-flash-lite-image", "gemini-2.5-flash-image"];
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const str = (v: unknown, n: number) => String(v ?? "").replace(/[*|<>`]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
async function logErr(message: string, detail: unknown) {
  try { await sb.from("vr_error_log").insert({ source: "vr-world-images", kind: "ai", message: message.slice(0, 500), detail: (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 4000) }); } catch { /* ignore */ }
}
async function gem(key: string, body: unknown) {
  const list = [...new Set([Deno.env.get("GEMINI_IMAGE_MODEL"), ...MODELS_IMAGE].filter(Boolean) as string[])];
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
async function draw(key: string, name: string, topic: string, style: string): Promise<string> {
  const prompt = `Bright, friendly 3D-style educational illustration for children aged 6-14, for a VR learning world${style ? ` with a ${style} theme` : ""}.
Subject: "${name}"${topic ? ` (topic: ${topic})` : ""}. Accurate and clear, centered single subject, soft lighting, simple dark background, no text, no letters, no watermark.`;
  const r = await gem(key, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"] } });
  if (!r.ok) throw new Error(`gemini ${r.status}: ${(await r.text()).slice(0, 600)}`);
  const data = await r.json();
  const part = (data.candidates?.[0]?.content?.parts || []).find((p: any) => p.inlineData?.data || p.inline_data?.data);
  const inline = part?.inlineData || part?.inline_data; if (!inline) throw new Error("no image: " + (data.candidates?.[0]?.finishReason || ""));
  const type = inline.mimeType || inline.mime_type || "image/png", ext = type.includes("jpeg") ? "jpg" : type.includes("webp") ? "webp" : "png";
  // decoding with fetch(data:) runs natively, so it does not eat the function's CPU time
  const bytes = new Uint8Array(await (await fetch(`data:${type};base64,${inline.data}`)).arrayBuffer());
  const path = `img/${crypto.randomUUID()}.${ext}`;
  const up = await sb.storage.from("vr-world").upload(path, bytes, { contentType: type, upsert: false });
  if (up.error) throw new Error("storage: " + up.error.message);
  return sb.storage.from("vr-world").getPublicUrl(path).data.publicUrl;
}
const pending = (it: any) => it?.name && !it.img && !it.noimg && (Number(it.img_try) || 0) < 2 && (Number(it.img_wait) || 0) < Date.now() - 5 * 60e3;
async function fill(key: string, id: string) {
  const { data: c } = await sb.from("vr_content").select("id, title, world").eq("id", id).eq("type", "world").single();
  const w = c?.world; if (!w?.items) return;
  // up to 2 pictures per run; saving the result fires the trigger again for the rest, so the world fills up round by round
  const todo = w.items.filter(pending).slice(0, 2); if (!todo.length) return;
  // mark "in progress" so a save during drawing does not start a second round
  const now = Date.now(); w.items.forEach((it: any) => { if (todo.includes(it)) it.img_wait = now; });
  await sb.from("vr_content").update({ world: w }).eq("id", id);
  const got: Record<string, string | null> = {};
  await Promise.all(todo.map(async (it: any) => {
    try { got[it.id] = await draw(key, str(it.name, 60), str(w.title || c!.title, 120), str(w.style, 20)); }
    catch (e) { got[it.id] = null; await logErr("auto image failed: " + str(it.name, 60), { content_id: id, error: String((e as Error).message || e) }); }
  }));
  // merge into the latest version (the teacher may have edited meanwhile)
  const { data: cur } = await sb.from("vr_content").select("world").eq("id", id).single(); const lw = cur?.world; if (!lw?.items) return;
  lw.items.forEach((it: any) => { if (!(it.id in got)) return; delete it.img_wait;
    if (got[it.id] && !it.img && !it.noimg) { it.img = got[it.id]; delete it.img_try; }
    else if (!got[it.id]) it.img_try = (Number(it.img_try) || 0) + 1; });
  await sb.from("vr_content").update({ world: lw }).eq("id", id);
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const b = await req.json().catch(() => ({}));
  const { data: k } = await sb.from("vr_hook_keys").select("value").eq("name", "world_images").single();
  if (!k?.value || req.headers.get("x-rk-hook") !== k.value) return json({ error: "forbidden" }, 403);
  const key = Deno.env.get("GEMINI_API_KEY"); if (!key) { await logErr("no GEMINI_API_KEY secret", ""); return json({ error: "no_key" }, 503); }
  const id = String(b.content_id || ""); if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: "bad_id" }, 400);
  // @ts-ignore EdgeRuntime exists in Supabase Edge Functions
  EdgeRuntime.waitUntil(fill(key, id).catch((e) => logErr("auto images crashed", String(e))));
  return json({ ok: true });
});
