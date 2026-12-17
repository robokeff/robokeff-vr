package com.robokeff.launcher

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.util.Log
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * עדכון עצמי מ-GitHub, בלי כבל:
 * 1. בודק ב-API של GitHub מה הגרסה האחרונה (שם השחרור "RoboKeff Launcher 1.N" → versionCode 100+N)
 * 2. אם יש חדשה יותר: מוריד את ה-APK (דרך ה-API, כדי לא לקבל עותק ישן מהמטמון)
 * 3. מתקין עם PackageInstaller. Device Owner: בשקט. אחרת: חלון "התקן" אחד במשקפת.
 * צריך פעם אחת: adb shell appops set com.robokeff.launcher REQUEST_INSTALL_PACKAGES allow
 */
object Updater {
    private const val API = "https://api.github.com/repos/robokeff/robokeff-vr/releases/tags/launcher-latest"
    @Volatile private var busy = false
    var onStatus: ((String) -> Unit)? = null

    private fun currentCode(ctx: Context): Long = try {
        val pi = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
        if (android.os.Build.VERSION.SDK_INT >= 28) pi.longVersionCode else pi.versionCode.toLong()
    } catch (e: Exception) { 0 }

    private fun get(url: String, accept: String): HttpURLConnection =
        (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15000; readTimeout = 60000
            setRequestProperty("Accept", accept)
            setRequestProperty("User-Agent", "RoboKeffLauncher")
            instanceFollowRedirects = true
        }

    @Synchronized
    fun check(act: Activity, manual: Boolean = false) {
        if (busy) { if (manual) say("בדיקת עדכון כבר מתבצעת"); return }
        busy = true
        if (manual) say("בודק עדכון לאפליקציה…")
        thread(name = "updater") {
            try {
                val c = get(API, "application/vnd.github+json")
                if (c.responseCode != 200) { if (manual) say("לא הצלחתי לבדוק עדכונים (${c.responseCode})"); return@thread }
                val rel = JSONObject(c.inputStream.bufferedReader().readText())
                val n = Regex("""1\.(\d+)""").find(rel.optString("name"))?.groupValues?.get(1)?.toLongOrNull() ?: error("פרטי הגרסה חסרים")
                val latest = 100 + n
                val cur = currentCode(act)
                Log.i(TAG, "Update check: current=$cur latest=$latest")
                if (latest <= cur) { if (manual) say("יש לכם את הגרסה האחרונה"); return@thread }
                if (!manual) {
                    say("גרסה 1.$n זמינה · לחצו כאן לעדכון")
                    return@thread
                }
                val assets = rel.optJSONArray("assets") ?: error("פרטי הגרסה חסרים")
                var apiUrl: String? = null
                for (i in 0 until assets.length()) {
                    val a = assets.getJSONObject(i)
                    if (a.optString("name").endsWith(".apk")) apiUrl = a.optString("url")
                }
                if (apiUrl == null) error("קובץ ההתקנה חסר")
                say("⬇ מוריד עדכון לגרסה 1.$n...")
                val f = File(act.cacheDir, "update.apk")
                get(apiUrl, "application/octet-stream").inputStream.use { inp -> f.outputStream().use { inp.copyTo(it) } }
                val info = act.packageManager.getPackageArchiveInfo(f.absolutePath, 0)
                require(info != null && info.packageName == act.packageName && info.longVersionCode == latest)
                say("📦 מתקין את גרסה 1.$n...")
                install(act, f)
            } catch (e: Exception) {
                Log.e(TAG, "Update failed", e)
                if (manual) say("עדכון האפליקציה נכשל. בדקו חיבור ונסו שוב")
            } finally { busy = false }
        }
    }

    private fun say(s: String) { onStatus?.invoke(s) }

    private fun install(ctx: Context, apk: File) {
        val pi = ctx.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
            .apply { setAppPackageName(ctx.packageName) }
        val id = pi.createSession(params)
        pi.openSession(id).use { s ->
            s.openWrite("app", 0, apk.length()).use { out -> apk.inputStream().use { it.copyTo(out) }; s.fsync(out) }
            val intent = Intent(ctx, InstallReceiver::class.java)
            val pending = PendingIntent.getBroadcast(ctx, id, intent, PendingIntent.FLAG_UPDATE_CURRENT or 0x02000000 /* MUTABLE */)
            s.commit(pending.intentSender)
        }
    }
}

/** מקבל את תוצאת ההתקנה. כשצריך אישור (בלי Device Owner) - פותח את חלון "התקן" של המערכת */
class InstallReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, -999)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                try { ctx.startActivity(confirm) } catch (e: Exception) { Log.e(TAG, "confirm failed", e) }
            }
            PackageInstaller.STATUS_SUCCESS -> Log.i(TAG, "Update installed")
            else -> {
                Updater.onStatus?.invoke("ההתקנה בוטלה או נכשלה. בדקו הרשאת התקנה")
                Log.w(TAG, "Install status: ${intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}")
            }
        }
    }
}
