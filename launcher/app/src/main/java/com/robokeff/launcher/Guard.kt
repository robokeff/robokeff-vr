package com.robokeff.launcher

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.util.Log
import android.widget.Toast

/**
 * שומר האפליקציות: כשהמנהל מפעיל "נעילת אפליקציות" למשקפת, כל אפליקציה שלא אושרה
 * נסגרת תוך 2-3 שניות והתלמיד חוזר למסך התכנים של VRKeff. עובד בלי מנוי של Meta.
 * צריך פעם אחת (בנוסף ל-GET_USAGE_STATS): adb shell appops set com.robokeff.launcher SYSTEM_ALERT_WINDOW allow
 */
object Guard {
    private const val P = "rk_guard"
    /** רכיבי מערכת שאסור לחסום (מסך הבית של Meta, גבולות, מקלדת, מסך נעילה) */
    private val SYSTEM = setOf(
        "com.oculus.vrshell", "com.oculus.systemux", "com.oculus.systemui", "com.android.systemui",
        "com.oculus.guardian", "com.oculus.os.vrlockscreen", "com.oculus.vrguardianservice",
        "com.oculus.os.voidactivity", "com.android.packageinstaller", "com.google.android.packageinstaller",
        "com.oculus.browser", // התכנים של VRKeff נפתחים בדפדפן
        "com.oculus.metacam", "com.oculus.castingservice", "com.oculus.sharing" // צילום מסך, הקלטה ושיתוף מסך (Casting)
    )
    /** כלים של Meta לשיתוף מסך, צילום והקלטה: לא חוסמים, כדי ש-Casting למחשב או לטלפון לא ייסגר */
    private val CAPTURE_WORDS = listOf("cast", "cam", "capture", "mirror", "shar", "record", "screen", "stream")
    private fun isMetaCapture(pkg: String) =
        (pkg.startsWith("com.oculus.") || pkg.startsWith("com.meta.") || pkg.startsWith("com.facebook.")) &&
            CAPTURE_WORDS.any { pkg.contains(it) }
    /** מסך ההגדרות של Meta (גבולות, אזור עבודה, Wi-Fi). פתוח רק בחלון שביקשו מ-VRKeff, כדי שתלמידים לא ישנו הגדרות סתם */
    val SETTINGS = setOf("com.oculus.panelapp.settings", "com.android.settings")
    @Volatile private var settingsUntil = 0L
    /** פותח את ההגדרות לכמה דקות (כפתור "הגדרת גבולות ואזור עבודה") */
    fun allowSettings(minutes: Int) { settingsUntil = System.currentTimeMillis() + minutes * 60_000L }
    private var th: HandlerThread? = null
    private var h: Handler? = null
    @Volatile var pausedUntil = 0L
    private var lastKick = 0L

    // ---------- שומר הדפדפן (18.12.2026, בקשת ברוך: "ילד יכול להיכנס לתוכן אחר") ----------
    // הדפדפן של Meta פתוח בשביל העולמות של VRKeff. כשנעילת האפליקציות פועלת, דף VRKeff שבדפדפן
    // מדווח לשרת כל כמה שניות שהוא גלוי (vr_web_alive). אם הדפדפן מקדימה ואין דיווח כזה,
    // התלמיד באתר אחר או בלשונית אחרת, ו-VRKeff חוזר לקדמה.
    const val BROWSER = "com.oculus.browser"
    @Volatile private var browserGraceUntil = 0L
    private var staleSince = 0L
    /** VRKeff פתח עכשיו עולם בדפדפן: נותנים לדף זמן להיטען ולדווח */
    fun browserGrace(seconds: Int = 45) { browserGraceUntil = System.currentTimeMillis() + seconds * 1000L; staleSince = 0L }
    fun setWebGuard(ctx: Context, on: Boolean) { ctx.getSharedPreferences(P, 0).edit().putBoolean("web", on).apply() }
    private fun webGuardOn(ctx: Context) = ctx.getSharedPreferences(P, 0).getBoolean("web", false)
    /** קוד המורה של המשקפת (מהשרת). פותח את תפריט המנהל במקום הקוד הקבוע שבקוד */
    fun setPin(ctx: Context, pin: String) { if (pin.matches(Regex("[0-9]{4,8}"))) ctx.getSharedPreferences(P, 0).edit().putString("pin", pin).apply() }
    fun pin(ctx: Context): String = ctx.getSharedPreferences(P, 0).getString("pin", null) ?: Config.UNLOCK_PIN

    fun set(ctx: Context, on: Boolean, pkgs: Collection<String>) {
        ctx.getSharedPreferences(P, 0).edit().putBoolean("on", on).putStringSet("pkgs", pkgs.toSet()).apply()
        if (on) start(ctx)
    }

    fun isOn(ctx: Context) = ctx.getSharedPreferences(P, 0).getBoolean("on", false)

    /** שחרור זמני עם קוד המנהל (למשל כדי להיכנס להגדרות) */
    fun pause(minutes: Int) { pausedUntil = System.currentTimeMillis() + minutes * 60_000L }

    fun start(ctx: Context) {
        if (th != null || !isOn(ctx)) return
        val app = ctx.applicationContext
        th = HandlerThread("rk-guard").also { it.start() }
        h = Handler(th!!.looper)
        h!!.post(object : Runnable {
            override fun run() {
                try { tick(app) } catch (e: Exception) { Log.w(TAG, "guard", e) }
                h?.postDelayed(this, 2_000L)
            }
        })
    }

    private fun tick(ctx: Context) {
        val sp = ctx.getSharedPreferences(P, 0)
        if (!sp.getBoolean("on", false) || System.currentTimeMillis() < pausedUntil) return
        val pkg = FgReporter.foreground(ctx) ?: return
        if (pkg == BROWSER) { checkBrowser(ctx); return } else staleSince = 0L
        if (pkg == ctx.packageName || pkg in SYSTEM || isMetaCapture(pkg)) return
        if (pkg in (sp.getStringSet("pkgs", emptySet()) ?: emptySet())) return
        if (pkg in SETTINGS) {
            if (System.currentTimeMillis() < settingsUntil) return
            // ביקשו את חלון ההגדרות מהלובי בדפדפן (האתר שמר את זה בשרת)
            if (FgReporter.settingsAllowed()) { settingsUntil = System.currentTimeMillis() + 60_000L; return }
        }
        // רק אפליקציות שמשתמש יכול לפתוח (שירותי מערכת בלי אייקון לא נחסמים)
        if (ctx.packageManager.getLaunchIntentForPackage(pkg) == null) return
        val now = System.currentTimeMillis()
        if (now - lastKick < 1_500L) return
        lastKick = now
        Log.i(TAG, "Guard: blocked $pkg")
        val i = Intent(ctx, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            .putExtra("rk_blocked", pkg)
        Handler(Looper.getMainLooper()).post {
            try {
                ctx.startActivity(i)
                Toast.makeText(ctx, "🚫 האפליקציה הזו לא מאושרת בכיתה", Toast.LENGTH_LONG).show()
            } catch (e: Exception) { Log.e(TAG, "guard kick failed", e) }
        }
        FgReporter.reportBlocked(ctx, pkg)
    }

    /** הדפדפן מקדימה: מותר רק כשדף VRKeff גלוי בו. שגיאת רשת אף פעם לא מוציאה את התלמיד */
    private fun checkBrowser(ctx: Context) {
        if (!webGuardOn(ctx)) return
        val now = System.currentTimeMillis()
        if (now < browserGraceUntil) return
        val ok = FgReporter.webAlive() ?: run { staleSince = 0L; return }
        if (ok) { staleSince = 0L; return }
        if (staleSince == 0L) { staleSince = now; return }
        if (now - staleSince < 8_000L || now - lastKick < 10_000L) return
        lastKick = now; staleSince = 0L
        Log.i(TAG, "Guard: browser without VRKeff page")
        val i = Intent(ctx, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            .putExtra("rk_blocked", BROWSER)
        Handler(Looper.getMainLooper()).post {
            try {
                ctx.startActivity(i)
                Toast.makeText(ctx, "🌐 הדפדפן פתוח בכיתה רק לתכנים של VR כיף", Toast.LENGTH_LONG).show()
            } catch (e: Exception) { Log.e(TAG, "browser kick failed", e) }
        }
        FgReporter.reportBlocked(ctx, BROWSER)
    }
}
