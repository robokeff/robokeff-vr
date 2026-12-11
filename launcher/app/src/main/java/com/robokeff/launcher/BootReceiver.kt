package com.robokeff.launcher

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.util.Log

/**
 * מפעיל את האפליקציה כשהמשקפת נדלקת.
 *
 * באנדרואיד 10 ומעלה אפליקציה רגילה לא יכולה לפתוח מסך מהרקע. יש שני פתרונות:
 * 1. Device Owner (אחרי איפוס): פטור מההגבלה.
 * 2. ההרשאה "תצוגה מעל אפליקציות אחרות" (SYSTEM_ALERT_WINDOW), שמאשרים פעם אחת ב-ADB:
 *    adb shell appops set com.robokeff.launcher SYSTEM_ALERT_WINDOW allow
 *
 * ב-Quest מסך הבית נטען כמה שניות אחרי ההדלקה ועלול להסתיר את האפליקציה,
 * ולכן פותחים אותה שוב אחרי השהיה קצרה.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Guard.start(context)
        Log.i(TAG, "Boot event: ${intent.action}")
        val app = context.applicationContext
        try { Kiosk.applyPolicies(app) } catch (e: Exception) { Log.w(TAG, "applyPolicies failed", e) }
        val pending = goAsync()
        val h = Handler(Looper.getMainLooper())
        // מיד, ואחרי 6 ו-15 שניות (אחרי שמסך הבית של Quest סיים להיטען)
        listOf(0L, 6000L, 15000L).forEachIndexed { i, delay ->
            h.postDelayed({
                start(app)
                if (i == 2) pending.finish()
            }, delay)
        }
    }

    private fun start(context: Context) {
        val start = Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
        try {
            context.startActivity(start)
            Log.i(TAG, "MainActivity started from boot")
        } catch (e: Exception) {
            Log.e(TAG, "Could not start MainActivity on boot", e)
        }
    }
}
