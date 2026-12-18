package com.robokeff.launcher

import android.app.Activity
import android.content.Intent
import android.util.Log
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject

/**
 * גשר בין אתר VRKeff (בתוך ה-WebView) לבין המשקפת: window.RoboKeffNative
 * - listApps(): האפליקציות שאפשר לפתוח (JSON: [{p: package, l: label}])
 * - isInstalled(pkg) / openApp(pkg): פתיחת אפליקציה שהמנהל אישר כתוכן לבית הספר
 * הגשר זמין רק לאתרים שב-Config.ALLOWED_HOSTS, כי ה-WebView לא מנווט לאתרים אחרים.
 */
class NativeBridge(private val act: Activity) {

    @JavascriptInterface
    fun version(): String = try {
        act.packageManager.getPackageInfo(act.packageName, 0).versionName ?: ""
    } catch (e: Exception) { "" }

    /** the site saw a new version: check for a newer app too */
    @JavascriptInterface
    fun checkUpdate() { Updater.check(act, manual = true) }

    /** when this app was last installed / updated (ms) – shown on the headset with the version */
    @JavascriptInterface
    fun updatedAt(): Long = try { act.packageManager.getPackageInfo(act.packageName, 0).lastUpdateTime } catch (e: Exception) { 0L }

    /** אפליקציות שיש להן מסך פתיחה (בלי שירותי מערכת וכו') */
    @JavascriptInterface
    fun listApps(): String {
        val pm = act.packageManager
        val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val arr = JSONArray()
        pm.queryIntentActivities(main, 0)
            .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
            .filter { it.first != act.packageName }
            .distinctBy { it.first }
            .sortedBy { it.second.lowercase() }
            .take(400)
            .forEach { (p, l) -> arr.put(JSONObject().put("p", p).put("l", l)) }
        return arr.toString()
    }

    /** פותח כתובת של VRKeff בדפדפן של Meta Quest (שתומך ב-WebXR, כניסה ל-VR מלא) */
    @JavascriptInterface
    fun openBrowser(url: String): Boolean {
        val u = android.net.Uri.parse(url)
        if (Config.ALLOWED_HOSTS.none { u.host == it || u.host?.endsWith(".$it") == true }) return false
        val browser = "com.oculus.browser"
        val i = Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            // אותה לשונית בכל פעם (לא נפתחות לשוניות וחלונות חדשים)
            .putExtra("com.android.browser.application_id", act.packageName)
        if (act.packageManager.getLaunchIntentForPackage(browser) != null) i.setPackage(browser)
        act.runOnUiThread {
            try {
                Kiosk.allowPackage(act, browser); Guard.browserGrace(); act.startActivity(i)
                // חלון אחד בלבד: החלון של התוכנה נסגר, והדפדפן ממשיך משם (גם רשימת התכנים וגם הפקודות מהמורה).
                // התוכנה עצמה ממשיכה לרוץ ברקע (דיווח אפליקציה ועדכונים), ונפתחת שוב בהדלקה הבאה.
                act.finishAndRemoveTask()
            } catch (e: Exception) { Log.e(TAG, "openBrowser failed", e) }
        }
        return true
    }

    /** פותח את ההגדרות של המשקפת (גבולות ואזור עבודה) ל-10 דקות, גם כשנעילת האפליקציות פועלת */
    @JavascriptInterface
    fun openHeadsetSettings(): Boolean {
        var ok = false
        val done = java.util.concurrent.CountDownLatch(1)
        act.runOnUiThread { try { ok = MetaSettings.open(act) } finally { done.countDown() } }
        try { done.await(3, java.util.concurrent.TimeUnit.SECONDS) } catch (e: Exception) {}
        return ok
    }

    /** פותח ישירות את הגדרת הגבולות של Meta (בלי לעבור בהגדרות הכלליות) ל-10 דקות */
    @JavascriptInterface
    fun openHeadsetBoundary(): Boolean {
        var ok = false
        val done = java.util.concurrent.CountDownLatch(1)
        act.runOnUiThread { try { ok = MetaSettings.openBoundary(act) } finally { done.countDown() } }
        try { done.await(3, java.util.concurrent.TimeUnit.SECONDS) } catch (e: Exception) {}
        return ok
    }

    /** מתחיל דיווח ברקע: באיזו אפליקציה המשקפת נמצאת (גם מחוץ ל-VRKeff) */
    @JavascriptInterface
    fun startReport(url: String, key: String, token: String): Boolean {
        FgReporter.start(act, url, key, token)
        return try { FgReporter.foreground(act) != null } catch (e: Exception) { false }
    }

    /** נעילת אפליקציות: on + רשימת החבילות המאושרות (JSON) */
    /** 18.12.2026: שומר הדפדפן וקוד המורה של המשקפת. דף ישן שלא קורא לזה = שום שינוי */
    @JavascriptInterface
    fun setWebGuard(on: Boolean, pin: String): Boolean {
        Guard.setWebGuard(act, on)
        if (pin.isNotBlank()) Guard.setPin(act, pin)
        return true
    }

    @JavascriptInterface
    fun setGuard(on: Boolean, pkgsJson: String): Boolean {
        val arr = try { org.json.JSONArray(pkgsJson) } catch (e: Exception) { org.json.JSONArray() }
        Guard.set(act, on, (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() })
        return true
    }

    @JavascriptInterface
    fun isInstalled(pkg: String): Boolean =
        act.packageManager.getLaunchIntentForPackage(pkg) != null

    @JavascriptInterface
    fun openApp(pkg: String): Boolean {
        val launch = act.packageManager.getLaunchIntentForPackage(pkg) ?: return false
        act.runOnUiThread {
            try {
                // במצב נעילה: האפליקציה צריכה להיות ברשימת המורשות כדי לרוץ
                Kiosk.allowPackage(act, pkg)
                act.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                Log.i(TAG, "Opened app $pkg")
            } catch (e: Exception) {
                Log.e(TAG, "openApp failed: $pkg", e)
            }
        }
        return true
    }
}
