// כניסה ללוח הניהול עם קוד בן 4 ספרות.
// אין נעילה אחרי ניסיונות שגויים (לבקשת מנהל המערכת).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || req.headers.get("apikey") || "";
  const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { pin } = await req.json();
    if (!/^\d{4}$/.test(String(pin))) return json({ error: "יש להקליד 4 ספרות" }, 400);

    const { data: userId, error: lookErr } = await admin.rpc("vr_pin_lookup", { p_pin: String(pin) });
    if (lookErr) throw lookErr;
    if (!userId) return json({ error: "קוד שגוי. נסה שוב." }, 401);

    // יצירת התחברות: לכל משתמש קוד יש חשבון פנימי משלו (@users.robokeff.local), שלא משמש שום מערכת אחרת.
    // נכנסים בקישור כניסה פנימי (לא נשלח במייל), כך שכניסה במכשיר אחד לא מנתקת את המכשירים האחרים.
    // אם זה נכשל, חוזרים לשיטה הישנה (סיסמה אקראית חד-פעמית), שמנתקת חיבורים אחרים של אותו משתמש.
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
    try {
      const { data: link, error: lErr } = await admin.auth.admin.generateLink({ type: "magiclink", email });
      const th = link?.properties?.hashed_token;
      if (lErr || !th) throw lErr || new Error("no token");
      const { data: v, error: vErr } = await anon.auth.verifyOtp({ token_hash: th, type: "magiclink" });
      if (vErr || !v.session) throw vErr || new Error("no session");
      return json({ access_token: v.session.access_token, refresh_token: v.session.refresh_token, via: "link" });
    } catch (e) { console.warn("pin-login link failed, using password", (e as Error)?.message || e); }
    const pw = crypto.randomUUID() + crypto.randomUUID();
    const { error: pwErr } = await admin.auth.admin.updateUserById(uid, { password: pw });
    if (pwErr) throw pwErr;
    const { data: ses, error: sErr } = await anon.auth.signInWithPassword({ email, password: pw });
    if (sErr || !ses.session) throw sErr || new Error("יצירת התחברות נכשלה");

    return json({ access_token: ses.session.access_token, refresh_token: ses.session.refresh_token, via: "password" });
  } catch (e) {
    console.error("pin-login failed", (e as Error)?.message || e);
    return json({ error: "שגיאה בכניסה: " + String((e as Error).message || e) }, 500);
  }
});
