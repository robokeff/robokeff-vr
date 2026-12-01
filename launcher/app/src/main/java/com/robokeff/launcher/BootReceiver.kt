package com.robokeff.launcher

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * מפעיל את האפליקציה כשהמשקפת נדלקת.
 * הערה: באנדרואיד 10 אפליקציה רגילה לא יכולה לפתוח מסך מהרקע.
 * Device Owner פטור מההגבלה הזאת, ולכן ההפעלה האוטומטית אמינה רק במצב Device Owner.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Log.i(TAG, "Boot event: ${intent.action}")
        Kiosk.applyPolicies(context)
        val start = Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        try {
            context.startActivity(start)
        } catch (e: Exception) {
            Log.e(TAG, "Could not start MainActivity on boot", e)
        }
    }
}
