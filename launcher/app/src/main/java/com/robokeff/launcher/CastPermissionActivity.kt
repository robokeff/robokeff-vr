package com.robokeff.launcher

import android.app.Activity
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Bundle
import android.util.Log

/** מציג את חלון האישור של Android לשיתוף המסך, ומעביר את התשובה לשירות השיתוף */
class CastPermissionActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        try {
            val mpm = getSystemService(MediaProjectionManager::class.java)
            @Suppress("DEPRECATION") startActivityForResult(mpm.createScreenCaptureIntent(), 1)
        } catch (e: Exception) {
            Log.e("RoboKeffCast", "consent failed", e)
            CastService.askingSince = 0L
            FgReporter.castState("error", "המשקפת לא פתחה את חלון האישור לשיתוף מסך: ${e.message ?: ""}")
            finish()
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(requestCode, resultCode, data)
        if (resultCode == RESULT_OK && data != null) {
            startForegroundService(Intent(this, CastService::class.java).putExtra("code", resultCode).putExtra("data", data))
        } else {
            CastService.askingSince = 0L
            FgReporter.castState("denied", "במשקפת לחצו \"ביטול\" בחלון שיתוף המסך")
        }
        finish()
    }
}
