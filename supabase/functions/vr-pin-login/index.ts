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
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || req.headers.get("apikey") || "";
  const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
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

    // יצירת התחברות: לכל משתמש קוד יש חשבון פנימי משלו (@users.robokeff.local), שלא משמש שום מערכת אחרת.
    // בכל כניסה מקבל החשבון הפנימי סיסמה אקראית חד-פעמית, ומיד נכנסים איתה.
    let uid = userId as string;
    const { data: u, error: uErr } = await admin.auth.admin.getUserById(uid);
    if (uErr || !u?.user) throw uErr || new Error("משתמש לא נמצא");
    let email = u.user.email || "";
    if (!email.endsWith("@users.robokeff.local")) {
      // חשבון רגיל (למשל של אפליקציה אחרת באותו פרויקט): מעבירים את ההרשאות לחשבון פנימי חדש,
      // כדי לא לשנות את הסיסמה של החשבון המקורי
      const { data: prof } = await admin.from("vr_profiles").select("full_name, role, school_id, active, pin_hash").eq("user_id", uid).single();
      email = `pin-${crypto.randomUUID()}@users.robokeff.local`;
      const { data: created, error: cErr } = await admin.auth.admin.createUser({ email, email_confirm: true });
      if (cErr) throw cErr;
      const newId = created.user.id;
      const { error: upErr } = await admin.from("vr_profiles").upsert({ user_id: newId, email, full_name: prof?.full_name, role: prof?.role,
        school_id: prof?.school_id, active: prof?.active ?? true, pin_hash: prof?.pin_hash });
      if (upErr) throw upErr;
      await admin.from("vr_profiles").update({ pin_hash: null, role: "pending" }).eq("user_id", uid);
      uid = newId;
    }
    const pw = crypto.randomUUID() + crypto.randomUUID();
    const { error: pwErr } = await admin.auth.admin.updateUserById(uid, { password: pw });
    if (pwErr) throw pwErr;
    const { data: ses, error: sErr } = await anon.auth.signInWithPassword({ email, password: pw });
    if (sErr || !ses.session) throw sErr || new Error("יצירת התחברות נכשלה");

    await admin.from("vr_login_attempts").insert({ ip, ok: true });
    return json({ access_token: ses.session.access_token, refresh_token: ses.session.refresh_token });
  } catch (e) {
    console.error("pin-login failed", (e as Error)?.message || e);
    return json({ error: "שגיאה בכניסה: " + String((e as Error).message || e) }, 500);
  }
});
