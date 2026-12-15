package il.co.robokeff.quest2

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.util.Log
import android.webkit.JavascriptInterface

/**
 * גשר בין אתר VRKeff לאפליקציה במשקפת (Quest2Keff / VRKeffQuest).
 *
 * בתוך WebView אין מצב VR מלא (WebXR). כשנכנסים לעולם, האתר קורא ל-RoboKeffNative.openBrowser(url),
 * והאפליקציה פותחת את העולם בדפדפן של Meta Quest, ושם לוחצים "כניסה ל-VR".
 * החלון של האפליקציה נשאר פתוח מאחור (ככה ביקשו), כדי לחזור אליו אחרי העולם.
 *
 * חיבור ב-MainActivity, מיד אחרי יצירת ה-WebView:
 *     webView.addJavascriptInterface(QuestBridge(this), "RoboKeffNative")
 */
class QuestBridge(private val act: Activity) {

    private val allowedHosts = listOf("robokeff.github.io", "robokeff.co.il")

    /** פותח כתובת של VRKeff בדפדפן של Meta Quest. מחזיר false אם הכתובת לא של VRKeff */
    @JavascriptInterface
    fun openBrowser(url: String): Boolean {
        val u = Uri.parse(url)
        val host = u.host ?: return false
        if (u.scheme != "https" || allowedHosts.none { host == it || host.endsWith(".$it") }) return false
        val i = Intent(Intent.ACTION_VIEW, u)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .setPackage("com.oculus.browser")
            // אותה לשונית בכל פעם, בלי לשוניות חדשות
            .putExtra("com.android.browser.application_id", act.packageName)
        act.runOnUiThread {
            try {
                act.startActivity(i)
            } catch (e: ActivityNotFoundException) {
                // אין דפדפן של Meta (למשל באמולטור): פותחים בדפדפן ברירת המחדל
                try { act.startActivity(i.setPackage(null)) } catch (e2: Exception) { Log.e("QuestBridge", "openBrowser failed", e2) }
            } catch (e: Exception) {
                Log.e("QuestBridge", "openBrowser failed", e)
            }
        }
        return true
    }

    /** גרסת האפליקציה, מוצגת בפינת המסך של הנגן */
    @JavascriptInterface
    fun version(): String = try {
        act.packageManager.getPackageInfo(act.packageName, 0).versionName ?: ""
    } catch (e: Exception) { "" }
}
