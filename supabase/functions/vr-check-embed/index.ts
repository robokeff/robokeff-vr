// בודק אם אתר מרשה להציג אותו בתוך מסגרת (iframe)
// לפי הכותרות X-Frame-Options ו-Content-Security-Policy: frame-ancestors
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

function isPrivateHost(h: string) {
  return h === "localhost" || /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h.endsWith(".internal") || h === "[::1]";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { url } = await req.json();
    const u = new URL(String(url));
    if (!/^https?:$/.test(u.protocol) || isPrivateHost(u.hostname)) return json({ error: "כתובת לא נתמכת" }, 400);

    const r = await fetch(u, {
      redirect: "follow",
      headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/35.0 Chrome/126.0 Safari/537.36" },
      signal: AbortSignal.timeout(8000),
    });
    try { await r.body?.cancel(); } catch { /* ignore */ }

    const xfo = (r.headers.get("x-frame-options") || "").toLowerCase().trim();
    const csp = (r.headers.get("content-security-policy") || "").toLowerCase();
    let embeddable = true, reason = "";

    if (xfo.includes("deny") || xfo.includes("sameorigin")) { embeddable = false; reason = `X-Frame-Options: ${xfo}`; }

    const fa = csp.split(";").map((s) => s.trim()).find((s) => s.startsWith("frame-ancestors"));
    if (fa) {
      const tokens = fa.split(/\s+/).slice(1);
      const open = tokens.includes("*") || tokens.includes("https:") || tokens.some((t) => t.includes("github.io"));
      if (!open) { embeddable = false; reason = reason || fa; }
      else if (xfo) { embeddable = true; reason = ""; } // frame-ancestors גובר על X-Frame-Options בדפדפנים מודרניים
    }
    return json({ embeddable, reason, status: r.status, final_url: r.url });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 400);
  }
});
