package com.robokeff.launcher

import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * פותח את ההגדרות של Meta Quest (שם נמצאים גבולות ואזור עבודה).
 * לפי התיעוד של Meta: אפליקציית המערכת com.oculus.vrshell עם intent_data=systemux://settings.
 * ההגדרות פתוחות 10 דקות גם כשנעילת האפליקציות פועלת, ואז הנעילה חוזרת.
 */
object MetaSettings {
    private const val SHELL = "com.oculus.vrshell"

    fun open(ctx: Context, minutes: Int = 10): Boolean {
        Guard.allowSettings(minutes)
        // במצב Device Owner עם נעילה: מאשרים זמנית את מסך המערכת ואת ההגדרות
        (listOf(SHELL) + Guard.SETTINGS).forEach { Kiosk.allowPackage(ctx, it) }
        val pm = ctx.packageManager
        val shell = pm.getLaunchIntentForPackage(SHELL)?.apply {
            putExtra("intent_data", "systemux://settings")
            putExtra("uri", "")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val fallback = Guard.SETTINGS.firstNotNullOfOrNull { pm.getLaunchIntentForPackage(it) }
            ?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        for (i in listOfNotNull(shell, fallback)) {
            try { ctx.startActivity(i); Log.i(TAG, "Meta settings opened via ${i.`package` ?: i.component}"); return true }
            catch (e: Exception) { Log.w(TAG, "open settings failed: ${i.`package`}", e) }
        }
        return false
    }
}
