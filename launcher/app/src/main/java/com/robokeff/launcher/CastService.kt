package com.robokeff.launcher

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.util.Base64
import android.util.DisplayMetrics
import android.util.Log
import android.view.WindowManager
import java.io.ByteArrayOutputStream

/**
 * שיתוף מסך לבקרה החיה (בדיקה): מצלם את מה שהמשקפת מציגה ושולח תמונה בערך 3 פעמים בשנייה.
 * מתחיל רק אחרי שמישהו במשקפת אישר את חלון "להתחיל לשתף את המסך?" של Android,
 * ונעצר כשהמורה או המנהל סוגרים את הצפייה, אחרי 20 דקות, או כשהמשקפת מפסיקה את השיתוף.
 */
class CastService : Service() {
    companion object {
        private const val TAG = "RoboKeffCast"
        @Volatile var running = false
        @Volatile var askingSince = 0L
        private const val MAX_MS = 20 * 60_000L
        private const val WIDTH = 960
    }

    private var proj: MediaProjection? = null
    private var vd: VirtualDisplay? = null
    private var reader: ImageReader? = null
    private var th: HandlerThread? = null
    private var h: Handler? = null
    private var startedAt = 0L
    private var fails = 0
    private var stopping = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == "stop") { stopAll("stopped", null); return START_NOT_STICKY }
        startForeground(7, notification())
        askingSince = 0L
        val code = intent?.getIntExtra("code", 0) ?: 0
        @Suppress("DEPRECATION") val data: Intent? = intent?.getParcelableExtra("data")
        if (data == null) { stopAll("error", "לא התקבל אישור לשיתוף המסך"); return START_NOT_STICKY }
        try {
            val mpm = getSystemService(MediaProjectionManager::class.java)
            val p = mpm.getMediaProjection(code, data) ?: throw IllegalStateException("המשקפת לא נתנה גישה למסך")
            proj = p
            p.registerCallback(object : MediaProjection.Callback() {
                override fun onStop() { stopAll("stopped", null) }
            }, Handler(Looper.getMainLooper()))
            val real = DisplayMetrics()
            @Suppress("DEPRECATION") (getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay.getRealMetrics(real)
            val sw = real.widthPixels.coerceAtLeast(1); val sh = real.heightPixels.coerceAtLeast(1)
            val w = minOf(WIDTH, sw) / 2 * 2
            val hh = (sh.toLong() * w / sw).toInt() / 2 * 2
            val r = ImageReader.newInstance(w, hh, PixelFormat.RGBA_8888, 2)
            reader = r
            vd = p.createVirtualDisplay("vrkeff-cast", w, hh, real.densityDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, r.surface, null, null)
            running = true; startedAt = System.currentTimeMillis()
            Log.i(TAG, "cast started ${w}x$hh (screen ${sw}x$sh)")
            th = HandlerThread("rk-cast").also { it.start() }
            h = Handler(th!!.looper)
            h!!.postDelayed(object : Runnable {
                override fun run() {
                    if (stopping) return
                    val next = try { frame() } catch (e: Exception) { Log.w(TAG, "frame", e); fails++; 1000L }
                    if (fails >= 15) { stopAll("error", "השליחה לאתר נכשלה שוב ושוב. בדקו את האינטרנט במשקפת"); return }
                    if (System.currentTimeMillis() - startedAt > MAX_MS) { stopAll("stopped", "הצפייה נעצרה אחרי 20 דקות. אפשר להתחיל שוב"); return }
                    if (next > 0) h?.postDelayed(this, next)
                }
            }, 600L)
        } catch (e: Exception) {
            Log.e(TAG, "start failed", e)
            stopAll("error", "לא הצלחתי להתחיל לצלם את המסך: ${e.message ?: e.javaClass.simpleName}")
        }
        return START_NOT_STICKY
    }

    /** תמונה אחת: מצלם, מקטין, שולח. מחזיר בעוד כמה מילישניות לצלם שוב (0 = לעצור) */
    private fun frame(): Long {
        val img = reader?.acquireLatestImage() ?: return 300L
        val bmp: Bitmap
        try {
            val plane = img.planes[0]
            val rowPx = plane.rowStride / plane.pixelStride
            val full = Bitmap.createBitmap(rowPx, img.height, Bitmap.Config.ARGB_8888)
            full.copyPixelsFromBuffer(plane.buffer)
            bmp = if (rowPx != img.width) Bitmap.createBitmap(full, 0, 0, img.width, img.height) else full
        } finally { img.close() }
        // כמעט שחור לגמרי? (אז כנראה Quest לא נותן לצלם את התוכן הזה)
        var maxLum = 0
        val sx = maxOf(1, bmp.width / 24); val sy = maxOf(1, bmp.height / 24)
        var y = sy / 2
        while (y < bmp.height) { var x = sx / 2
            while (x < bmp.width) { val c = bmp.getPixel(x, y)
                val l = ((c shr 16 and 255) + (c shr 8 and 255) + (c and 255)) / 3
                if (l > maxLum) maxLum = l; x += sx }
            y += sy }
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, 55, out)
        val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        val keep = FgReporter.castFrame(b64, bmp.width, bmp.height, maxLum < 14)
        if (keep == null) { fails++; return 1000L }
        fails = 0
        if (!keep) { stopAll("stopped", null); return 0L }
        return 330L
    }

    private fun stopAll(state: String, err: String?) {
        if (stopping) return
        stopping = true; running = false; askingSince = 0L
        Log.i(TAG, "cast stop: $state ${err ?: ""}")
        try { vd?.release() } catch (_: Exception) {}
        try { reader?.close() } catch (_: Exception) {}
        try { proj?.stop() } catch (_: Exception) {}
        th?.quitSafely()
        FgReporter.castState(state, err)
        try { stopForeground(true) } catch (_: Exception) {}
        stopSelf()
    }

    override fun onDestroy() { if (!stopping) stopAll("stopped", null); super.onDestroy() }

    private fun notification(): Notification {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("cast", "שיתוף מסך", NotificationManager.IMPORTANCE_LOW))
        return Notification.Builder(this, "cast")
            .setContentTitle("VRKeff: המסך משותף עם המורה")
            .setSmallIcon(android.R.drawable.presence_video_online)
            .setOngoing(true).build()
    }
}
