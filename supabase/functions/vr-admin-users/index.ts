// ניהול משתמשים (רק למנהל-על): רשימה, יצירה, עריכה, החלפת קוד, השבתה ומחיקה.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });
const ROLES = ["super_admin", "school_admin", "pending"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  try {
    // מי קורא?
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: who } = await admin.auth.getUser(jwt);
    const me = who?.user?.id;
    if (!me) return json({ error: "החיבור ללוח הניהול נותק. צריך להיכנס שוב עם הקוד ולנסות שוב.", code: "auth" }, 401);
    const { data: myProf } = await admin.from("vr_profiles").select("role, active").eq("user_id", me).maybeSingle();
    if (myProf?.role !== "super_admin" || !myProf.active) return json({ error: "רק מנהל-על יכול לנהל משתמשים" }, 403);

    const body = await req.json();
    const action = body.action;

    if (action === "list") {
      const { data, error } = await admin.from("vr_profiles")
        .select("user_id, email, full_name, role, school_id, active, created_at, pin_hash").order("created_at");
      if (error) throw error;
      // משתמשים של אפליקציות אחרות באותו פרויקט (בלי קוד ובלי תפקיד) לא מוצגים
      const users = data.filter((p) => p.pin_hash || p.role !== "pending")
        .map(({ pin_hash, ...p }) => ({ ...p, has_pin: !!pin_hash }));
      return json({ users });
    }

    const clean = (p: Record<string, unknown>) => {
      const out: Record<string, unknown> = {};
      if (typeof p.full_name === "string") out.full_name = p.full_name.trim().slice(0, 80);
      if (typeof p.role === "string") { if (!ROLES.includes(p.role)) throw new Error("תפקיד לא תקין"); out.role = p.role; }
      if ("school_id" in p) out.school_id = p.school_id || null;
      if (typeof p.active === "boolean") out.active = p.active;
      return out;
    };

    if (action === "create") {
      const pin = String(body.pin || "");
      if (!/^\d{4}$/.test(pin)) return json({ error: "הקוד חייב להיות 4 ספרות" }, 400);
      if (!body.full_name) return json({ error: "חסר שם" }, 400);
      const { data: taken } = await admin.rpc("vr_pin_lookup", { p_pin: pin });
      if (taken) return json({ error: "הקוד כבר בשימוש אצל משתמש אחר" }, 409);
      const email = `pin-${crypto.randomUUID()}@users.robokeff.local`; // כתובת פנימית, לא נשלח אליה מייל
      const { data: created, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
      if (error) throw error;
      const id = created.user.id;
      await admin.from("vr_profiles").upsert({ user_id: id, email, ...clean(body) });
      const { error: pinErr } = await admin.rpc("vr_set_pin", { p_user: id, p_pin: pin });
      if (pinErr) { await admin.auth.admin.deleteUser(id); throw pinErr; }
      return json({ ok: true, user_id: id });
    }

    if (action === "update") {
      const id = String(body.user_id || "");
      const patch = clean(body);
      if (id === me && ((patch.role && patch.role !== "super_admin") || patch.active === false))
        return json({ error: "אי אפשר להוריד הרשאות או להשבית את המשתמש שלך עצמך" }, 400);
      if (Object.keys(patch).length) {
        const { error } = await admin.from("vr_profiles").update(patch).eq("user_id", id);
        if (error) throw error;
      }
      if (body.pin) {
        const { error } = await admin.rpc("vr_set_pin", { p_user: id, p_pin: String(body.pin) });
        if (error) throw error;
      }
      return json({ ok: true });
    }

    if (action === "delete") {
      const id = String(body.user_id || "");
      if (id === me) return json({ error: "אי אפשר למחוק את המשתמש שלך עצמך" }, 400);
      const { data: p } = await admin.from("vr_profiles").select("email").eq("user_id", id).maybeSingle();
      if (p?.email?.endsWith("@users.robokeff.local")) {
        const { error } = await admin.auth.admin.deleteUser(id); // משתמש שנוצר כאן — נמחק לגמרי
        if (error) throw error;
      } else {
        // חשבון שמשמש גם אפליקציות אחרות — רק מסירים ממנו את הגישה למערכת הזאת
        await admin.from("vr_profiles").update({ role: "pending", school_id: null, pin_hash: null }).eq("user_id", id);
      }
      return json({ ok: true });
    }

    return json({ error: "פעולה לא מוכרת" }, 400);
  } catch (e) {
    const m = String((e as Error).message || e);
    return json({ error: m }, /בשימוש|4 ספרות/.test(m) ? 409 : 500);
  }
});
