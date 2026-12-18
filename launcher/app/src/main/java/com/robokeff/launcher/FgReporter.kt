package com.robokeff.launcher

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * מדווח ללוח הניהול באיזו אפליקציה המשקפת נמצאת עכשיו, גם כשהתלמיד יצא מ-VRKeff.
 * רץ ברקע (לא ב-WebView), כל 20 שניות, ושולח רק כשמשהו השתנה או פעם בדקה.
 * צריך פעם אחת: adb shell appops set com.robokeff.launcher GET_USAGE_STATS allow
 */
object FgReporter {
    private const val TAG = "RoboKeffFg"
    private var th: HandlerThread? = null
    private var h: Handler? = null
    @Volatile private var url = ""; @Volatile private var key = ""; @Volatile private var token = ""
    private var lastPkg = ""; private var lastSent = 0L

    fun start(ctx: Context, u: String, k: String, t: String) {
        if (u.isBlank() || k.isBlank() || t.isBlank()) return
        url = u.trimEnd('/'); key = k; token = t
        try { ctx.applicationContext.getSharedPreferences("rk_fg", Context.MODE_PRIVATE).edit()
            .putString("u", url).putString("k", key).putString("t", token).apply() } catch (_: Exception) {}
        KeepAliveService.start(ctx)
        if (th != null) return
        val app = ctx.applicationContext
        th = HandlerThread("rk-fg").also { it.start() }
        h = Handler(th!!.looper)
        startCastLoop(app)
        startPendingLoop(app)
        h!!.post(object : Runnable {
            override fun run() {
                try { tick(app) } catch (e: Exception) { Log.w(TAG, "tick", e) }
                h?.postDelayed(this, 20_000L)
            }
        })
    }

    /** אחרי ש-Android הפעיל מחדש את התהליך (בלי שהאתר נטען): ממשיכים לבדוק בקשות של המורה עם הפרטים השמורים */
    fun restore(ctx: Context) {
        if (th != null) return
        val p = ctx.applicationContext.getSharedPreferences("rk_fg", Context.MODE_PRIVATE)
        start(ctx, p.getString("u", "") ?: "", p.getString("k", "") ?: "", p.getString("t", "") ?: "")
    }

    /** האפליקציה האחרונה שעלתה למסך ב-10 הדקות האחרונות (null אם אין הרשאה) */
    fun foreground(ctx: Context): String? {
        val um = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return null
        val now = System.currentTimeMillis()
        val ev = um.queryEvents(now - 600_000L, now); val e = UsageEvents.Event(); var pkg: String? = null
        while (ev.hasNextEvent()) { ev.getNextEvent(e); if (e.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND) pkg = e.packageName }
        return pkg
    }

    /** דיווח ללוח הניהול שתלמיד ניסה לפתוח אפליקציה לא מאושרת */
    fun reportBlocked(ctx: Context, pkg: String) {
        if (url.isBlank()) return
        h?.post { try { send(ctx, pkg, "🚫 ניסה לפתוח: " + label(ctx, pkg)) } catch (e: Exception) { Log.w(TAG, "blocked", e) } }
    }

    private fun label(ctx: Context, pkg: String) = try { ctx.packageManager.getApplicationLabel(ctx.packageManager.getApplicationInfo(pkg, 0)).toString() } catch (e: Exception) { pkg }

    // ---------- שיתוף מסך (בדיקה) ----------
    private var castLoop = false
    @Volatile private var preAsked = false
    /** בודק כל 4 שניות אם מורה או מנהל רוצים לצפות, ואם כן מבקש אישור במשקפת */
    private fun startCastLoop(ctx: Context) {
        if (castLoop) return; castLoop = true
        h?.post(object : Runnable {
            override fun run() {
                try {
                    val now = System.currentTimeMillis()
                    // 18.12: אף אחד לא ענה תוך דקה: סוגרים את החלון לבד כדי שלא יסתיר את הלחצנים ב-VR
                    if (CastService.askingSince > 0 && now - CastService.askingSince > 60_000L) {
                        val wasPre = CastService.askingPre
                        CastService.askingSince = 0L; CastService.askingPre = false
                        CastPermissionActivity.current?.closeAsk()
                        if (!wasPre) castState("error", "אף אחד לא אישר במשקפת את שיתוף המסך תוך דקה. החלון נסגר לבד")
                    }
                    val wanted = if (token.isBlank()) false else castWanted()
                    if (CastService.running) {
                        // יש אישור מההפעלה: ממשיכים בלי לשאול שוב
                        if (CastService.paused && wanted) ctx.startService(Intent(ctx, CastService::class.java).setAction("resume"))
                    } else if (CastService.askingSince == 0L && token.isNotBlank() && (wanted || !preAsked)) {
                        // פעם אחת בכל הפעלה של VRKeff מבקשים אישור מראש, לפני שנכנסים ללובי
                        val pre = !wanted
                        preAsked = true
                        CastService.askingSince = now; CastService.askingPre = pre
                        if (!pre) castState("asked", null)
                        ctx.startActivity(Intent(ctx, CastPermissionActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("pre", pre))
                    } else if (CastService.askingSince > 0 && !CastService.askingPre && !wanted) {
                        // המורה סגר את הצפייה בזמן שהחלון עוד פתוח: סוגרים אותו
                        CastService.askingSince = 0L
                        CastPermissionActivity.current?.closeAsk()
                    }
                } catch (e: Exception) { Log.w(TAG, "cast loop", e) }
                h?.postDelayed(this, 4_000L)
            }
        })
    }

    // ---------- פקודות מהמורה כשהמשקפת במסך הבית ----------
    private var pendingLoop = false
    @Volatile private var lastWake = 0L
    /** כל 8 שניות: אם מורה שלח פקודה (פתיחת עולם, נעילה, הודעה) ו-VRKeff לא פתוח, פותחים את VRKeff שיבצע אותה.
     *  בדפדפן של Meta הדף של VRKeff כבר מבצע פקודות בעצמו, אז שם לא מעירים. אם השרת ישן (בלי vr_device_pending) פשוט לא קורה כלום. */
    private fun startPendingLoop(ctx: Context) {
        if (pendingLoop) return; pendingLoop = true
        h?.post(object : Runnable {
            override fun run() {
                try {
                    val now = System.currentTimeMillis()
                    if (now - lastWake > 45_000L && rpc("vr_device_pending", JSONObject().put("p_token", token))?.trim() == "true") {
                        val fg = foreground(ctx)
                        if (fg != ctx.packageName && fg != "com.oculus.browser") {
                            lastWake = now
                            Log.i(TAG, "pending command, waking VRKeff (fg=$fg)")
                            val i = Intent(ctx, MainActivity::class.java)
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
                                .putExtra("rk_pending", true)
                            android.os.Handler(android.os.Looper.getMainLooper()).post {
                                try { ctx.startActivity(i) } catch (e: Exception) { Log.w(TAG, "wake failed", e) }
                            }
                        }
                    }
                } catch (e: Exception) { Log.w(TAG, "pending loop", e) }
                h?.postDelayed(this, 8_000L)
            }
        })
    }

    private fun rpc(name: String, body: JSONObject): String? {
        if (url.isBlank()) return null
        val c = URL("$url/rest/v1/rpc/$name").openConnection() as HttpURLConnection
        return try {
            c.requestMethod = "POST"; c.doOutput = true; c.connectTimeout = 8_000; c.readTimeout = 8_000
            c.setRequestProperty("apikey", key); c.setRequestProperty("Authorization", "Bearer $key"); c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toString().toByteArray()) }
            if (c.responseCode in 200..299) c.inputStream.bufferedReader().use { it.readText() } else { Log.w(TAG, "$name ${c.responseCode}"); null }
        } catch (e: Exception) { Log.w(TAG, "$name failed", e); null } finally { c.disconnect() }
    }

    /** האם המשקפת ביקשה מהאתר חלון הגדרות (גבולות ואזור עבודה). נבדק רק כשההגדרות פתוחות, עם זיכרון של 15 שניות */
    @Volatile private var settingsCheckedAt = 0L
    @Volatile private var settingsAnswer = false
    fun settingsAllowed(): Boolean {
        if (token.isBlank()) return false
        val now = System.currentTimeMillis()
        if (now - settingsCheckedAt < 15_000L) return settingsAnswer
        settingsAnswer = rpc("vr_settings_ok", JSONObject().put("p_token", token))?.trim() == "true"
        settingsCheckedAt = now
        return settingsAnswer
    }

    /** האם דף VRKeff גלוי בדפדפן בשניות האחרונות. null = אין חיבור או שאין פונקציה בשרת (אז לא חוסמים). זיכרון של 5 שניות */
    @Volatile private var aliveCheckedAt = 0L
    @Volatile private var aliveAnswer: Boolean? = null
    fun webAlive(): Boolean? {
        if (token.isBlank()) return null
        val now = System.currentTimeMillis()
        if (now - aliveCheckedAt < 5_000L) return aliveAnswer
        aliveAnswer = rpc("vr_web_alive_ok", JSONObject().put("p_token", token))?.trim()?.let { it == "true" }
        aliveCheckedAt = now
        return aliveAnswer
    }

    private fun castWanted(): Boolean = rpc("vr_cast_wanted", JSONObject().put("p_token", token))?.trim() == "true"

    /** null = השליחה נכשלה; false = הצופה סגר את הצפייה */
    fun castFrame(b64: String, w: Int, hgt: Int, black: Boolean): Boolean? =
        rpc("vr_cast_frame", JSONObject().put("p_token", token).put("p_frame", b64).put("p_w", w).put("p_h", hgt).put("p_black", black))?.trim()?.let { it == "true" }

    fun castState(state: String, err: String?) {
        Thread { rpc("vr_cast_state", JSONObject().put("p_token", token).put("p_state", state).put("p_error", err ?: JSONObject.NULL)) }.start()
    }

    private fun tick(ctx: Context) {
        val pkg = foreground(ctx) ?: return
        val now = System.currentTimeMillis()
        if (pkg == lastPkg && now - lastSent < 60_000L) return
        if (send(ctx, pkg, label(ctx, pkg))) { lastPkg = pkg; lastSent = now }
    }

    private fun send(ctx: Context, pkg: String, label: String): Boolean {
        val body = JSONObject().put("p_token", token).put("p_pkg", pkg).put("p_label", label).toString()
        val c = URL("$url/rest/v1/rpc/vr_device_fg").openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"; c.doOutput = true; c.connectTimeout = 10_000; c.readTimeout = 10_000
            c.setRequestProperty("apikey", key); c.setRequestProperty("Authorization", "Bearer $key"); c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toByteArray()) }
            val ok = c.responseCode in 200..299
            if (!ok) Log.w(TAG, "rpc ${c.responseCode}")
            return ok
        } finally { c.disconnect() }
    }
}
