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
 * מתחיל רק אחרי שמישהו במשקפת אישר את חלון "להתחיל לשתף את המסך?" של Android.
 * 18.12 (ברוך: "הילדים לא מצליחים לשתף פתאום", החלון קפץ באמצע ה-VR): האישור נשאר לכל ההפעלה של VRKeff.
 * כשהמורה סוגר את הצפייה (או אחרי 20 דקות צפייה) השיתוף רק מושהה: לא מצלמים ולא שולחים כלום,
 * ובצפייה הבאה ממשיכים בלי לשאול שוב. האישור עצמו מתבקש פעם אחת כשפותחים את VRKeff, לפני הלובי.
 */
class CastService : Service() {
    companion object {
        private const val TAG = "RoboKeffCast"
        @Volatile var running = false
        @Volatile var paused = false
        @Volatile var askingSince = 0L
        @Volatile var askingPre = false
        private const val MAX_MS = 20 * 60_000L
        private const val WIDTH = 1024
        private const val HEIGHT = 576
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
        if (intent?.action == "resume") { if (proj != null && !stopping) h?.post { resume() }; return START_NOT_STICKY }
        if (proj != null) return START_NOT_STICKY // כבר יש אישור פעיל, לא יוצרים שני שיתופים
        startForeground(7, notification())
        askingSince = 0L
        val pre = intent?.getBooleanExtra("pre", false) ?: false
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
            // 18.12: המסך "האמיתי" של המשקפת מדווח כחלון אנכי קטן (500x800), ואז מה שרואים ב-VR נדחס/נחתך לתוכו.
            // מצלמים תמיד לתמונה רוחבית 16:9 בגודל קבוע (כמו השיתוף של Meta), כדי לראות את כל השדה.
            val w = WIDTH
            val hh = HEIGHT
            val r = ImageReader.newInstance(w, hh, PixelFormat.RGBA_8888, 2)
            reader = r
            vd = p.createVirtualDisplay("vrkeff-cast", w, hh, real.densityDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, r.surface, null, null)
            running = true; startedAt = System.currentTimeMillis()
            Log.i(TAG, "cast started ${w}x$hh (screen ${sw}x$sh) pre=$pre")
            th = HandlerThread("rk-cast").also { it.start() }
            h = Handler(th!!.looper)
            // אישור מראש (בפתיחת VRKeff): מחזיקים את האישור אבל לא מצלמים עד שמורה מבקש לצפות
            if (pre) h!!.post { pause(null, null) } else h!!.postDelayed(loop, 600L)
        } catch (e: Exception) {
            Log.e(TAG, "start failed", e)
            stopAll("error", "לא הצלחתי להתחיל לצלם את המסך: ${e.message ?: e.javaClass.simpleName}")
        }
        return START_NOT_STICKY
    }

    private val loop: Runnable = object : Runnable {
        override fun run() {
            if (stopping || paused) return
            val next = try { frame() } catch (e: Exception) { Log.w(TAG, "frame", e); fails++; 1000L }
            if (fails >= 15) { pause("error", "השליחה לאתר נכשלה שוב ושוב. בדקו את האינטרנט במשקפת"); return }
            if (System.currentTimeMillis() - startedAt > MAX_MS) { pause("stopped", "הצפייה נעצרה אחרי 20 דקות. אפשר להתחיל שוב"); return }
            if (next > 0) h?.postDelayed(this, next) else if (!paused) pause("stopped", null)
        }
    }

    /** השהיה: מנתקים את המסך הווירטואלי מהצילום (לא מצלמים ולא שולחים), אבל שומרים את האישור לצפייה הבאה */
    private fun pause(state: String?, err: String?) {
        paused = true
        h?.removeCallbacks(loop)
        try { vd?.setSurface(null) } catch (_: Exception) {}
        Log.i(TAG, "cast paused ${state ?: ""} ${err ?: ""}")
        if (state != null) FgReporter.castState(state, err)
    }

    /** המורה ביקש שוב לצפות: ממשיכים מיד, בלי חלון אישור במשקפת */
    private fun resume() {
        if (!paused || stopping) return
        try { vd?.setSurface(reader?.surface) } catch (e: Exception) { stopAll("error", "לא הצלחתי לחזור לצלם: ${e.message ?: ""}"); return }
        paused = false; fails = 0; startedAt = System.currentTimeMillis()
        Log.i(TAG, "cast resumed")
        h?.postDelayed(loop, 300L)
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
        bmp.compress(Bitmap.CompressFormat.JPEG, 60, out)
        val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        val keep = FgReporter.castFrame(b64, bmp.width, bmp.height, maxLum < 14)
        if (keep == null) { fails++; return 1000L }
        fails = 0
        if (!keep) return 0L // המורה סגר את הצפייה: הלולאה משהה
        return 330L
    }

    private fun stopAll(state: String, err: String?) {
        if (stopping) return
        stopping = true; running = false; paused = false; askingSince = 0L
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
