// Hebrew narration for VRKeff worlds — the same voice service as ImmersiveKeff (Gemini TTS, same 6 voices).
// Each sentence is generated once and cached in Storage (bucket "vr-tts"), then replayed instantly.
// Secret: GEMINI_API_KEY. Fallback: GOOGLE_TTS_KEY (Cloud TTS, Chirp 3 HD), or the same Gemini key if Cloud TTS is enabled on its project.
// Quota: a per-minute limit (429 with retryDelay) is waited out and retried once; a daily limit moves to the next voice model (each has its own daily quota).
// Batch: {texts:[...]} generates several sentences one after the other, spaced to stay under the per-minute limit (for pre-recording).
// Style: {style:"teen"} reads in a natural, mature tone for older kids (grades 5-9) instead of the young-children tone.
//   The style is part of the cache key ("voice|teen|text"); without a style the key stays "voice|text" (existing recordings unchanged).
import { createClient } from "jsr:@supabase/supabase-js@2";

const VOICES = new Set(["Kore", "Leda", "Aoede", "Puck", "Charon", "Fenrir"]);
const STYLES: Record<string, string> = {
  "": "Read aloud in Hebrew, in a warm, clear and lively voice for children in a classroom. Read exactly this text:\n",
  teen: "Read aloud in Hebrew, in a natural, calm and confident voice, like a young instructor talking to teenagers aged 11 to 15. Conversational and respectful, at a normal pace, not like a story for small children and without exaggerated excitement. Read exactly this text:\n",
};
// כמה מודלים של קול, לכל אחד מכסה יומית נפרדת: כשאחד נגמר עוברים לבא בתור (אותם קולות בדיוק)
const MODELS = [...new Set([Deno.env.get("GEMINI_TTS_MODEL") || "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts"])];
const modelQuotaUntil: Record<string, number> = {};
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let cloudBroken = false;

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
function pcmToWav(pcm: Uint8Array, rate: number) {
  const out = new Uint8Array(44 + pcm.length), v = new DataView(out.buffer);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, pcm.length, true); out.set(pcm, 44);
  return out;
}
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function gemini(key: string, text: string, voice: string, tries = 2, model = MODELS[0], style = ""): Promise<{ bytes: Uint8Array; type: string }> {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: (STYLES[style] ?? STYLES[""]) + text }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
    }),
  });
  if (r.status === 429) {
    const t = await r.text();
    const daily = /PerDay|per day|daily/i.test(t);
    const delay = Math.min(30, Number(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(t)?.[1]) || (daily ? 0 : 20));
    if (!daily && tries > 1 && delay <= 30) { await sleep(delay * 1000 + 500); return gemini(key, text, voice, tries - 1, model, style); }
    if (/quota/i.test(t)) modelQuotaUntil[model] = Date.now() + (daily ? 3 * 3600_000 : 60_000);
    const qid = /"quotaId":\s*"([^"]+)"/.exec(t)?.[1] || "";
    throw new Error(`gemini 429 quota ${daily ? "daily" : "minute"} ${model} ${qid}`);
  }
  if (r.status >= 500 && tries > 1) { await sleep(2500); return gemini(key, text, voice, tries - 1, model, style); }
  if (!r.ok) throw new Error(`gemini ${model} ${r.status}: ${(await r.text()).slice(0, 600)}`);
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
  if (!r.ok) { const t = (await r.text()).slice(0, 300); if (r.status === 403 || r.status === 400 || r.status === 401) cloudBroken = true; throw new Error(`cloud ${r.status}: ${t}`); }
  return { bytes: b64((await r.json()).audioContent), type: "audio/mpeg" };
}

async function one(sb: any, rawText: string, voice: string, gKey?: string, cKey?: string, style = "") {
  const text = String(rawText || "").replace(/[*|]/g, " ").replace(/\s+/g, " ").trim();
  if (!text || text.length > 320) return { error: "bad_text", status: 400 };
  const h = await sha(voice + "|" + (style ? style + "|" : "") + text);
  for (const ext of ["wav", "mp3"]) {
    const url = sb.storage.from("vr-tts").getPublicUrl(`${voice}/${h}.${ext}`).data.publicUrl;
    const head = await fetch(url, { method: "HEAD" }).catch(() => null);
    if (head?.ok) return { url, cached: true };
  }
  let audio: { bytes: Uint8Array; type: string } | null = null, err = "";
  if (gKey) for (const m of MODELS) { if (Date.now() < (modelQuotaUntil[m] || 0)) { err += ` ${m} quota (skipped)`; continue; }
    try { audio = await gemini(gKey, text, voice, 2, m, style); break; } catch (e) { err += " | " + String(e); if (!/quota/.test(String(e))) break; } }
  if (!audio && cKey && !cloudBroken) { try { audio = await cloud(cKey, text, voice); } catch (e) { err += " | " + String(e); } }
  if (!audio) {
    if (!/^( \S+ quota \(skipped\))+$/.test(err) || Math.random() < 0.05) { try { await sb.from("vr_error_log").insert({ source: "vr-tts", kind: "tts", message: ("tts: " + err).slice(0, 300), detail: JSON.stringify({ voice, style, text: text.slice(0, 200), err: err.slice(0, 1500) }) }); } catch { /* ignore */ } }
    return { error: /quota/.test(err) ? "quota" : "tts_failed", detail: err.slice(0, 400), status: 502 };
  }
  const path = `${voice}/${h}.${audio.type === "audio/wav" ? "wav" : "mp3"}`;
  const up = await sb.storage.from("vr-tts").upload(path, audio.bytes, { contentType: audio.type, upsert: true });
  if (up.error) return { error: "store_failed", detail: up.error.message, status: 500 };
  return { url: sb.storage.from("vr-tts").getPublicUrl(path).data.publicUrl, cached: false };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body: { text?: string; voice?: string; texts?: string[]; gap?: number; style?: string };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const voice = VOICES.has(String(body.voice)) ? String(body.voice) : "Kore";
  const style = body.style && STYLES[String(body.style)] && body.style !== "" ? String(body.style) : "";
  const gKey = Deno.env.get("GEMINI_API_KEY"), cKey = Deno.env.get("GOOGLE_TTS_KEY") || gKey;
  if (!gKey && !cKey) return json({ error: "no_key" }, 503);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (Array.isArray(body.texts)) {
    const out: unknown[] = []; const gap = Math.max(3000, Math.min(15000, Number(body.gap) || 7000)), t0 = Date.now();
    for (const t of body.texts.slice(0, 40)) {
      if (Date.now() - t0 > 120_000) { out.push({ text: t, error: "time" }); continue; }
      const r: any = await one(sb, t, voice, gKey, cKey, style); out.push({ text: String(t).slice(0, 40), ...r });
      if (r.error === "quota" && MODELS.every((m) => Date.now() < (modelQuotaUntil[m] || 0))) break;
      if (!r.cached) await sleep(gap);
    }
    return json({ results: out });
  }
  const r: any = await one(sb, String(body.text || ""), voice, gKey, cKey, style);
  return json(r, r.error ? (r.status || 502) : 200);
});
