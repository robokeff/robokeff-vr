package com.robokeff.launcher

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.util.Log

const val TAG = "RoboKeffLauncher"

/** מקבל אירועי Device Admin. אין צורך בלוגיקה מיוחדת כאן. */
class AdminReceiver : DeviceAdminReceiver() {
    override fun onEnabled(context: Context, intent: Intent) {
        Log.i(TAG, "Device admin enabled")
    }
}

/**
 * כל מה שקשור ל-Device Owner ול-Lock Task.
 * כל הפעולות כאן עובדות רק אם האפליקציה הוגדרה כ-Device Owner (דרך ADB).
 */
object Kiosk {

    fun admin(ctx: Context) = ComponentName(ctx, AdminReceiver::class.java)
    private fun dpm(ctx: Context) = ctx.getSystemService(DevicePolicyManager::class.java)

    fun isDeviceOwner(ctx: Context): Boolean =
        dpm(ctx).isDeviceOwnerApp(ctx.packageName)

    /** החבילות שמורשות לרוץ בזמן הנעילה: האפליקציה שלנו + האפליקציות המאושרות */
    fun lockTaskPackages(ctx: Context): Array<String> =
        (listOf(ctx.packageName) + Config.APPROVED_APPS.map { it.packageName }).distinct().toTypedArray()

    /** מפעיל את כל המדיניות: אפליקציות מורשות, מסך בית קבוע, בלי מסך נעילה ובלי שורת מצב */
    fun applyPolicies(ctx: Context) {
        if (!isDeviceOwner(ctx)) {
            Log.w(TAG, "Not device owner — kiosk policies skipped")
            return
        }
        val d = dpm(ctx)
        val a = admin(ctx)
        try {
            d.setLockTaskPackages(a, lockTaskPackages(ctx))
            // בלי כפתורי מערכת, בלי התראות, בלי מסך הבית של המערכת בזמן הנעילה
            d.setLockTaskFeatures(a, DevicePolicyManager.LOCK_TASK_FEATURE_NONE)

            // האפליקציה שלנו היא מסך הבית הקבוע
            val homeFilter = IntentFilter(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                addCategory(Intent.CATEGORY_DEFAULT)
            }
            d.addPersistentPreferredActivity(a, homeFilter, ComponentName(ctx, MainActivity::class.java))

            d.setKeyguardDisabled(a, true)
            d.setStatusBarDisabled(a, true)
            Log.i(TAG, "Kiosk policies applied: ${lockTaskPackages(ctx).joinToString()}")
        } catch (e: Exception) {
            Log.e(TAG, "applyPolicies failed", e)
        }
    }

    /** מוסיף אפליקציה לרשימת המורשות בזמן הנעילה (אפליקציה שאושרה כתוכן בלוח הניהול) */
    fun allowPackage(ctx: Context, pkg: String) {
        if (!isDeviceOwner(ctx)) return
        try {
            val d = dpm(ctx); val a = admin(ctx)
            val cur = d.getLockTaskPackages(a).toMutableSet()
            if (cur.add(pkg)) d.setLockTaskPackages(a, cur.toTypedArray())
        } catch (e: Exception) {
            Log.e(TAG, "allowPackage failed", e)
        }
    }

    /** מבטל את המדיניות (בלי להסיר את ה-Device Owner) */
    fun clearPolicies(ctx: Context) {
        if (!isDeviceOwner(ctx)) return
        val d = dpm(ctx)
        val a = admin(ctx)
        try {
            d.clearPackagePersistentPreferredActivities(a, ctx.packageName)
            d.setLockTaskPackages(a, arrayOf())
            d.setKeyguardDisabled(a, false)
            d.setStatusBarDisabled(a, false)
        } catch (e: Exception) {
            Log.e(TAG, "clearPolicies failed", e)
        }
    }

    /** ביטול מלא: מנקה מדיניות ומסיר את האפליקציה מתפקיד Device Owner */
    fun removeDeviceOwner(ctx: Context) {
        if (!isDeviceOwner(ctx)) return
        clearPolicies(ctx)
        try {
            @Suppress("DEPRECATION")
            dpm(ctx).clearDeviceOwnerApp(ctx.packageName)
            Log.i(TAG, "Device owner removed")
        } catch (e: Exception) {
            Log.e(TAG, "clearDeviceOwnerApp failed", e)
        }
    }
}
