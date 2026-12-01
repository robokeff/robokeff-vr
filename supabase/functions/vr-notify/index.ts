// שולח למנהל הודעת וואטסאפ (דרך Green API) על בקשות הצטרפות חדשות.
// צריך להגדיר ב-Supabase → Edge Functions → Secrets:
//   GREEN_API_ID, GREEN_API_TOKEN, ADMIN_WHATSAPP (למשל 9725XXXXXXXX)
// כל בקשה נשלחת פעם אחת בלבד (notified_at), כך שקריאות חוזרות לא שולחות הודעות כפולות.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const id = Deno.env.get("GREEN_API_ID"), token = Deno.env.get("GREEN_API_TOKEN"), to = Deno.env.get("ADMIN_WHATSAPP");
  if (!id || !token || !to) return json({ sent: 0, configured: false });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { data: rows, error } = await admin.from("vr_join_requests")
    .select("id, full_name, role_title, school_name, city, phone, email, headsets")
    .eq("status", "pending").is("notified_at", null).gte("created_at", since).limit(5);
  if (error) return json({ error: error.message }, 500);
  let sent = 0;
  for (const r of rows ?? []) {
    // מסמנים קודם, כדי שקריאה מקבילה לא תשלח שוב
    const { data: claimed } = await admin.from("vr_join_requests").update({ notified_at: new Date().toISOString() })
      .eq("id", r.id).is("notified_at", null).select("id");
    if (!claimed?.length) continue;
    const msg = `📥 בקשת הצטרפות חדשה ל-RoboKeff VR\n👤 ${r.full_name}${r.role_title ? " (" + r.role_title + ")" : ""}\n🏫 ${r.school_name}${r.city ? ", " + r.city : ""}` +
      `${r.phone ? "\n📞 " + r.phone : ""}${r.email ? "\n✉ " + r.email : ""}${r.headsets ? "\n🥽 " + r.headsets + " משקפות" : ""}\nלאישור: לוח הניהול ← בקשות הצטרפות`;
    const res = await fetch(`https://api.green-api.com/waInstance${id}/sendMessage/${token}`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chatId: `${to.replace(/\D/g, "")}@c.us`, message: msg }),
    });
    if (res.ok) sent++;
  }
  return json({ sent, configured: true });
});
