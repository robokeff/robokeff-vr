// כניסה ללוח הניהול עם קוד בן 4 ספרות.
// הגנה מניחוש: 5 ניסיונות שגויים מאותה כתובת IP → חסימה ל-15 דקות.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

const MAX_FAILS = 5, WINDOW_MIN = 15;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const anon = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
  try {
    const { pin } = await req.json();
    if (!/^\d{4}$/.test(String(pin))) return json({ error: "יש להקליד 4 ספרות" }, 400);

    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
    const since = new Date(Date.now() - WINDOW_MIN * 60_000).toISOString();
    const { count } = await admin.from("vr_login_attempts").select("id", { count: "exact", head: true })
      .eq("ip", ip).eq("ok", false).gte("created_at", since);
    if ((count ?? 0) >= MAX_FAILS) return json({ error: `יותר מדי ניסיונות שגויים. נסה שוב בעוד ${WINDOW_MIN} דקות.` }, 429);

    const { data: userId, error: lookErr } = await admin.rpc("vr_pin_lookup", { p_pin: String(pin) });
    if (lookErr) throw lookErr;
    if (!userId) {
      await admin.from("vr_login_attempts").insert({ ip, ok: false });
      const left = MAX_FAILS - (count ?? 0) - 1;
      return json({ error: left > 0 ? `קוד שגוי. נשארו ${left} ניסיונות.` : `קוד שגוי. הכניסה נחסמה ל-${WINDOW_MIN} דקות.` }, 401);
    }

    // יצירת התחברות למשתמש בלי סיסמה ובלי שליחת מייל
    const { data: u, error: uErr } = await admin.auth.admin.getUserById(userId);
    if (uErr || !u?.user?.email) throw uErr || new Error("משתמש לא נמצא");
    const { data: link, error: lErr } = await admin.auth.admin.generateLink({ type: "magiclink", email: u.user.email });
    if (lErr) throw lErr;
    const { data: ses, error: sErr } = await anon.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
    if (sErr || !ses.session) throw sErr || new Error("יצירת התחברות נכשלה");

    await admin.from("vr_login_attempts").insert({ ip, ok: true });
    return json({ access_token: ses.session.access_token, refresh_token: ses.session.refresh_token });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
