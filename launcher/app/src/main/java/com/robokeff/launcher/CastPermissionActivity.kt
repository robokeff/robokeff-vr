package com.robokeff.launcher

import android.app.Activity
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Bundle
import android.util.Log

/**
 * מציג את חלון האישור של Android לשיתוף המסך, ומעביר את התשובה לשירות השיתוף.
 * 18.12: pre=true כשמבקשים פעם אחת בפתיחת VRKeff (לפני הלובי). אם אף אחד לא עונה, FgReporter סוגר את החלון לבד (closeAsk).
 */
class CastPermissionActivity : Activity() {
    companion object {
        @Volatile var current: CastPermissionActivity? = null
    }
    private var pre = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        pre = intent?.getBooleanExtra("pre", false) ?: false
        current = this
        try {
            val mpm = getSystemService(MediaProjectionManager::class.java)
            @Suppress("DEPRECATION") startActivityForResult(mpm.createScreenCaptureIntent(), 1)
        } catch (e: Exception) {
            Log.e("RoboKeffCast", "consent failed", e)
            CastService.askingSince = 0L; CastService.askingPre = false
            if (!pre) FgReporter.castState("error", "המשקפת לא פתחה את חלון האישור לשיתוף מסך: ${e.message ?: ""}")
            finish()
        }
    }

    /** סוגר את חלון האישור של Android אם עדיין פתוח (אף אחד לא ענה, או שהמורה כבר סגר את הצפייה) */
    fun closeAsk() {
        runOnUiThread {
            try { finishActivity(1) } catch (_: Exception) {}
            try { finish() } catch (_: Exception) {}
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(requestCode, resultCode, data)
        CastService.askingPre = false
        if (resultCode == RESULT_OK && data != null) {
            startForegroundService(Intent(this, CastService::class.java).putExtra("code", resultCode).putExtra("data", data).putExtra("pre", pre))
        } else {
            CastService.askingSince = 0L
            if (!pre) FgReporter.castState("denied", "במשקפת לחצו \"ביטול\" בחלון שיתוף המסך")
        }
        finish()
    }

    override fun onDestroy() { if (current === this) current = null; super.onDestroy() }
}
