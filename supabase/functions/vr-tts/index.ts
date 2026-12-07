// Hebrew narration for VRKeff worlds — the same voice service as ImmersiveKeff (Gemini TTS, same 6 voices).
// Each sentence is generated once and cached in Storage (bucket "vr-tts"), then replayed instantly.
// Secret: GEMINI_API_KEY (the same Gemini key used in ImmersiveKeff). Optional fallback: GOOGLE_TTS_KEY (Cloud TTS, Chirp 3 HD).
import { createClient } from "jsr:@supabase/supabase-js@2";

const VOICES = new Set(["Kore", "Leda", "Aoede", "Puck", "Charon", "Fenrir"]);
const MODEL = "gemini-3.1-flash-tts-preview";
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
// Gemini returns raw 16-bit mono PCM; wrap it as WAV.
function pcmToWav(pcm: Uint8Array, rate: number) {
  const out = new Uint8Array(44 + pcm.length), v = new DataView(out.buffer);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, pcm.length, true); out.set(pcm, 44);
  return out;
}
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function gemini(key: string, text: string, voice: string, tries = 2): Promise<{ bytes: Uint8Array; type: string }> {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${Deno.env.get("GEMINI_TTS_MODEL") || MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: "Read aloud in Hebrew, in a warm, clear and lively voice for children in a classroom. Read exactly this text:\n" + text }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
    }),
  });
  if ((r.status === 429 || r.status >= 500) && tries > 1) { await new Promise((ok) => setTimeout(ok, 2500)); return gemini(key, text, voice, tries - 1); }
  if (!r.ok) throw new Error(`gemini ${r.status}: ${(await r.text()).slice(0, 600)}`);
  const data = await r.json();
  const part = (data.candidates?.[0]?.content?.parts || []).find((p: any) => p.inlineData?.data || p.inline_data?.data);
  const inline = part?.inlineData || part?.inline_data;
  if (!inline) throw new Error("gemini: no audio " + JSON.stringify(data).slice(0, 300));
  const rate = Number(/rate=(\d+)/.exec(inline.mimeType || inline.mime_type || "")?.[1]) || 24000;
  return { bytes: pcmToWav(b64(inline.data), rate), type: "audio/wav" };
}
async function cloud(key: string, text: string, voice: string) {
  const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${key}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input: { text }, voice: { languageCode: "he-IL", name: `he-IL-Chirp3-HD-${voice}` }, audioConfig: { audioEncoding: "MP3", speakingRate: 0.95 } }),
  });
  if (!r.ok) throw new Error(`cloud ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return { bytes: b64((await r.json()).audioContent), type: "audio/mpeg" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body: { text?: string; voice?: string };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const text = String(body.text || "").replace(/[*|]/g, " ").replace(/\s+/g, " ").trim();
  if (!text || text.length > 320) return json({ error: "bad_text" }, 400);
  const voice = VOICES.has(String(body.voice)) ? String(body.voice) : "Kore";
  const gKey = Deno.env.get("GEMINI_API_KEY"), cKey = Deno.env.get("GOOGLE_TTS_KEY");
  if (!gKey && !cKey) return json({ error: "no_key" }, 503);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const h = await sha(voice + "|" + text);
  for (const ext of ["wav", "mp3"]) {
    const url = sb.storage.from("vr-tts").getPublicUrl(`${voice}/${h}.${ext}`).data.publicUrl;
    const head = await fetch(url, { method: "HEAD" }).catch(() => null);
    if (head?.ok) return json({ url, cached: true });
  }
  let audio: { bytes: Uint8Array; type: string } | null = null, err = "";
  if (gKey) { try { audio = await gemini(gKey, text, voice); } catch (e) { err = String(e); } }
  if (!audio && cKey) { try { audio = await cloud(cKey, text, voice); } catch (e) { err += " | " + String(e); } }
  if (!audio) { try { await sb.from("vr_error_log").insert({ source: "vr-tts", kind: "tts", message: ("tts: " + err).slice(0, 300), detail: JSON.stringify({ voice, text: text.slice(0, 200), err: err.slice(0, 1500) }) }); } catch { /* ignore */ }
    return json({ error: "tts_failed", detail: err.slice(0, 400) }, 502); }
  const path = `${voice}/${h}.${audio.type === "audio/wav" ? "wav" : "mp3"}`;
  const up = await sb.storage.from("vr-tts").upload(path, audio.bytes, { contentType: audio.type, upsert: true });
  if (up.error) return json({ error: "store_failed", detail: up.error.message }, 500);
  return json({ url: sb.storage.from("vr-tts").getPublicUrl(path).data.publicUrl, cached: false });
});
