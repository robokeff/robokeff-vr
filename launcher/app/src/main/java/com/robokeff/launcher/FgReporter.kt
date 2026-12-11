package com.robokeff.launcher

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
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
        if (th != null) return
        val app = ctx.applicationContext
        th = HandlerThread("rk-fg").also { it.start() }
        h = Handler(th!!.looper)
        h!!.post(object : Runnable {
            override fun run() {
                try { tick(app) } catch (e: Exception) { Log.w(TAG, "tick", e) }
                h?.postDelayed(this, 20_000L)
            }
        })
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
