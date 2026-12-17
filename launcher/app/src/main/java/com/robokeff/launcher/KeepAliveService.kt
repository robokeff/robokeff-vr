package com.robokeff.launcher

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import android.util.Log

/**
 * שומר את VRKeff "ער" כשהמשקפת בדפדפן של Meta או במסך הבית.
 * בלי זה Android מקפיא את התהליך ברקע, ובקשות של המורה (צפייה במשקפת) מחכות עד שפותחים את האפליקציה.
 * שירות קדמי קטן עם הודעה שקטה, בלי צילום ובלי שימוש בסוללה מעבר לבדיקה של FgReporter כל כמה שניות.
 */
class KeepAliveService : Service() {
    companion object {
        private const val TAG = "RoboKeffAlive"
        fun start(ctx: Context) {
            try { ctx.applicationContext.startForegroundService(Intent(ctx.applicationContext, KeepAliveService::class.java)) }
            catch (e: Exception) { Log.w(TAG, "start failed", e) }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        try { startForeground(8, notification()) } catch (e: Exception) { Log.w(TAG, "startForeground", e); stopSelf(); return START_NOT_STICKY }
        try { FgReporter.restore(this) } catch (e: Exception) { Log.w(TAG, "restore", e) }
        return START_STICKY
    }

    private fun notification(): Notification {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("alive", "VRKeff מחובר", NotificationManager.IMPORTANCE_MIN))
        return Notification.Builder(this, "alive")
            .setContentTitle("VRKeff מחובר למורה")
            .setSmallIcon(android.R.drawable.stat_notify_sync_noanim)
            .setOngoing(true).build()
    }
}
