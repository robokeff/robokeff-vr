// קריינות בעברית לעולמות התוכן: Google Cloud Text-to-Speech (קולות Chirp 3 HD, he-IL)
// כל משפט נוצר פעם אחת ונשמר ב-Storage (bucket "vr-tts"); בפעם הבאה מוחזר הקובץ השמור.
// סוד נדרש: GOOGLE_TTS_KEY (מפתח API של Google Cloud עם Text-to-Speech API מופעל)
import { createClient } from "jsr:@supabase/supabase-js@2";

const VOICES = new Set(["Zephyr", "Leda", "Kore", "Aoede", "Puck", "Charon", "Fenrir", "Orus"]);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body: { text?: string; voice?: string };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const text = String(body.text || "").replace(/[*|]/g, " ").replace(/\s+/g, " ").trim();
  if (!text || text.length > 320) return json({ error: "bad_text" }, 400);
  const voice = VOICES.has(String(body.voice)) ? String(body.voice) : "Kore";

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const path = `${voice}/${await sha(voice + "|" + text)}.mp3`;
  const url = sb.storage.from("vr-tts").getPublicUrl(path).data.publicUrl;

  const head = await fetch(url, { method: "HEAD" }).catch(() => null);
  if (head?.ok) return json({ url, cached: true });

  const key = Deno.env.get("GOOGLE_TTS_KEY");
  if (!key) return json({ error: "no_key" }, 503);
  const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${key}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: "he-IL", name: `he-IL-Chirp3-HD-${voice}` },
      audioConfig: { audioEncoding: "MP3", speakingRate: 0.95 },
    }),
  });
  if (!r.ok) return json({ error: "tts_failed", status: r.status, detail: (await r.text()).slice(0, 300) }, 502);
  const { audioContent } = await r.json();
  const bytes = Uint8Array.from(atob(audioContent), (c) => c.charCodeAt(0));
  const up = await sb.storage.from("vr-tts").upload(path, bytes, { contentType: "audio/mpeg", upsert: true });
  if (up.error) return json({ error: "store_failed", detail: up.error.message }, 500);
  return json({ url, cached: false });
});
