package com.robokeff.launcher

import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityManager
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast

/**
 * המסך הראשי: WebView עם התוכן, פס עליון עם כפתור "אפליקציות",
 * ופינה סודית (שמאל-למעלה) ללחיצה ארוכה + קוד לשחרור הנעילה.
 */
class MainActivity : Activity() {

    private lateinit var web: WebView
    private lateinit var status: TextView
    private lateinit var versionLabel: TextView
    private val handler = Handler(Looper.getMainLooper())

    /** אחרי הקוד הסודי: לא נועלים מחדש עד הפעלה מחדש של האפליקציה */
    private var unlockedForTesting = false

    // ---------- צבעים וגדלים ----------
    private val bg = Color.parseColor("#0F1526")
    private val panel = Color.parseColor("#172038")
    private val brand = Color.parseColor("#FF7A1A")
    private val textColor = Color.parseColor("#EEF2FF")
    private val muted = Color.parseColor("#93A0C4")
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private val lobbyUrl = Config.START_URL + "&open=__campus"
    private fun isLobby(intent: Intent) = intent.component?.className == "$packageName.Lobby"

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (isLobby(intent)) web.loadUrl(lobbyUrl)
        else if (intent.getBooleanExtra("rk_pending", false))
            web.postDelayed({ web.evaluateJavascript("window.rkTick && window.rkTick()", null) }, 1_500L)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) // המסך לא נכבה בזמן שימוש
        Kiosk.applyPolicies(this)
        setContentView(buildUi())
        web.loadUrl(if (isLobby(intent)) lobbyUrl else Config.START_URL)
        AppInventory.report(this)
        Guard.start(this)
        // The installer runs only on an explicit request.
        Updater.onStatus = { msg -> runOnUiThread { versionLabel.text = versionText() + "\n" + msg } }
        Updater.check(this)
    }

    override fun onDestroy() {
        Updater.onStatus = null
        super.onDestroy()
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        enterLockTaskIfPossible()
        updateStatus()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    /** "חזור" מנווט אחורה בתוך האתר בלבד, ולא יוצא מהאפליקציה */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack()
    }

    // ---------- נעילה ----------
    private fun isInLockTask(): Boolean {
        val am = getSystemService(ActivityManager::class.java)
        return am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
    }

    private fun enterLockTaskIfPossible() {
        if (unlockedForTesting || isInLockTask()) return
        if (!Kiosk.isDeviceOwner(this)) return
        try {
            startLockTask()
            Log.i(TAG, "Lock task started")
        } catch (e: Exception) {
            Log.e(TAG, "startLockTask failed", e)
        }
    }

    /** "גרסה 1.12 · נבנתה 10.12 02:26 · הותקנה 10.12 02:31" (שעון ישראל) */
    private fun versionText(): String {
        val fmt = java.text.SimpleDateFormat("dd.MM.yyyy HH:mm", java.util.Locale.US)
            .apply { timeZone = java.util.TimeZone.getTimeZone("Asia/Jerusalem") }
        val installed = try { packageManager.getPackageInfo(packageName, 0).lastUpdateTime } catch (e: Exception) { 0L }
        val ver = try { packageManager.getPackageInfo(packageName, 0).versionName } catch (e: Exception) { "?" }
        return "גרסה $ver · נבנתה ${fmt.format(java.util.Date(BuildConfig.BUILD_TIME))}" +
            (if (installed > 0) " · הותקנה ${fmt.format(java.util.Date(installed))}" else "")
    }

    private fun updateStatus() {
        val owner = Kiosk.isDeviceOwner(this)
        status.text = when {
            !owner -> "⚠ מצב בדיקה: לא Device Owner (אין נעילה)"
            isInLockTask() -> "🔒 נעול"
            unlockedForTesting -> "🔓 משוחרר לבדיקה"
            else -> "Device Owner"
        }
    }

    @Suppress("DEPRECATION")
    private fun hideSystemBars() {
        window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            or View.SYSTEM_UI_FLAG_FULLSCREEN
            or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION)
    }

    // ---------- ממשק ----------
    private fun rounded(color: Int, radius: Int = 18) = GradientDrawable().apply {
        setColor(color); cornerRadius = dp(radius).toFloat()
    }

    private fun bigButton(label: String, primary: Boolean = false, onClick: () -> Unit) = Button(this).apply {
        text = label
        textSize = 22f
        isAllCaps = false
        setTextColor(if (primary) Color.parseColor("#1A0D00") else textColor)
        background = rounded(if (primary) brand else Color.parseColor("#22305A"))
        setPadding(dp(24), dp(14), dp(24), dp(14))
        setOnClickListener { onClick() }
    }

    @SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
    private fun buildUi(): View {
        val root = FrameLayout(this).apply {
            layoutDirection = View.LAYOUT_DIRECTION_RTL
            setBackgroundColor(bg)
        }

        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = View.LAYOUT_DIRECTION_RTL
        }

        // פס עליון
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(panel)
            setPadding(dp(20), dp(10), dp(20), dp(10))
        }
        val title = TextView(this).apply {
            text = "VRKeff"
            textSize = 26f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(brand)
        }
        status = TextView(this).apply {
            textSize = 18f
            setTextColor(muted)
            setPadding(dp(20), 0, dp(20), 0)
        }
        val spacer = View(this)
        bar.addView(title)
        bar.addView(status)
        versionLabel = TextView(this).apply {
            textSize = 15f
            setTextColor(muted)
            setPadding(dp(12), 0, dp(12), 0)
            text = versionText()
            // לחיצה על מספר הגרסה = בדיקת עדכון עכשיו
            setOnClickListener { Updater.check(this@MainActivity, manual = true) }
        }
        bar.addView(versionLabel)
        bar.addView(spacer, LinearLayout.LayoutParams(0, 1, 1f))
        bar.addView(bigButton("⌂ בית") { web.loadUrl(Config.START_URL) },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { marginStart = dp(12) })
        bar.addView(bigButton("📱 אפליקציות", primary = true) { showApprovedApps() },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { marginStart = dp(12) })

        // WebView
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            addJavascriptInterface(NativeBridge(this@MainActivity), "RoboKeffNative")
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.textZoom = 125 // טקסט גדול יותר לקריאה במשקפת
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val host = request.url.host ?: return true
                    if (isAllowedHost(host)) return false
                    Toast.makeText(this@MainActivity, "האתר הזה לא מאושר", Toast.LENGTH_SHORT).show()
                    return true
                }
                // אין אינטרנט / האתר לא נטען: הודעה בעברית עם "נסו שוב" במקום מסך שגיאה של אנדרואיד
                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                    if (!request.isForMainFrame) return
                    val html = "<html dir='rtl'><body style='background:#0b1020;color:#fff;font-family:sans-serif;text-align:center;padding-top:12vh'>" +
                        "<div style='font-size:70px'>📡</div><h1>אין חיבור לאינטרנט</h1>" +
                        "<p style='font-size:24px'>בודקים שה-Wi-Fi של המשקפת מחובר ולוחצים \"נסו שוב\".</p>" +
                        "<a href='" + Config.START_URL + "' style='display:inline-block;margin-top:20px;background:#ffc53d;color:#1a0d00;padding:18px 48px;border-radius:99px;font-size:28px;font-weight:700;text-decoration:none'>נסו שוב</a>" +
                        "</body></html>"
                    view.loadDataWithBaseURL(Config.START_URL, html, "text/html", "UTF-8", null)
                }
            }
        }

        column.addView(bar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        column.addView(web, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        root.addView(column)

        // פינה סודית: ריבוע שקוף בשמאל-למעלה. לחיצה ארוכה של 3 שניות פותחת את חלון הקוד.
        val secret = View(this)
        val openPin = Runnable { showPinDialog() }
        secret.setOnTouchListener { _, ev ->
            when (ev.actionMasked) {
                MotionEvent.ACTION_DOWN -> handler.postDelayed(openPin, Config.SECRET_LONG_PRESS_MS)
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> handler.removeCallbacks(openPin)
            }
            true
        }
        root.addView(secret, FrameLayout.LayoutParams(dp(110), dp(110), Gravity.TOP or Gravity.LEFT))

        return root
    }

    private fun isAllowedHost(host: String): Boolean {
        if (Config.ALLOWED_HOSTS.isEmpty()) return true
        return Config.ALLOWED_HOSTS.any { host == it || host.endsWith(".$it") }
    }

    // ---------- אפליקציות מאושרות ----------
    private fun launchIntentFor(pkg: String): Intent? {
        packageManager.getLaunchIntentForPackage(pkg)?.let { return it }
        // אפליקציות VR במשקפת מוגדרות לפעמים עם קטגוריה של Oculus במקום LAUNCHER
        val probe = Intent(Intent.ACTION_MAIN).addCategory("com.oculus.intent.category.VR").setPackage(pkg)
        val ri = packageManager.queryIntentActivities(probe, 0).firstOrNull() ?: return null
        return Intent(Intent.ACTION_MAIN).addCategory("com.oculus.intent.category.VR")
            .setClassName(ri.activityInfo.packageName, ri.activityInfo.name)
    }

    private fun showApprovedApps() {
        val list = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = View.LAYOUT_DIRECTION_RTL
            setPadding(dp(24), dp(16), dp(24), dp(16))
        }
        val dialog = AlertDialog.Builder(this)
            .setTitle("אפליקציות מאושרות")
            .setView(ScrollView(this).apply { addView(list) })
            .setNegativeButton("סגור", null)
            .create()

        fun shortcut(label: String, icon: Int, url: String) {
            val button = bigButton(label) { dialog.dismiss(); web.loadUrl(url) }
            button.setCompoundDrawablesRelativeWithIntrinsicBounds(icon, 0, 0, 0)
            list.addView(button)
        }
        shortcut("VRKeff", R.mipmap.vrkeff, Config.START_URL)
        shortcut("לובי העולמות", R.drawable.ic_lobby, lobbyUrl)
        for (app in Config.APPROVED_APPS) {
            val intent = launchIntentFor(app.packageName)
            val label = if (intent == null) "${app.label}  (לא מותקנת)" else app.label
            val btn = bigButton(label, primary = intent != null) {
                if (intent == null) return@bigButton
                dialog.dismiss()
                try {
                    startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                } catch (e: Exception) {
                    Log.e(TAG, "Launch failed: ${app.packageName}", e)
                    Toast.makeText(this, "לא הצלחתי לפתוח את ${app.label}", Toast.LENGTH_LONG).show()
                }
            }
            btn.isEnabled = intent != null
            list.addView(btn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(12) })

        }
        dialog.show()
    }

    // ---------- קוד סודי ----------
    private fun showPinDialog() {
        var entered = ""
        val dots = TextView(this).apply {
            textSize = 40f
            gravity = Gravity.CENTER
            setTextColor(brand)
            text = "○".repeat(Guard.pin(this@MainActivity).length)
        }
        // מקלדת מספרים: 1 2 3 משמאל לימין, כמו בטלפון
        val pad = GridLayout(this).apply {
            columnCount = 3
            layoutDirection = View.LAYOUT_DIRECTION_LTR
        }
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(16), dp(16), dp(16), dp(16))
            addView(dots)
            addView(pad)
        }
        val dialog = AlertDialog.Builder(this)
            .setTitle("קוד שחרור")
            .setView(box)
            .setNegativeButton("ביטול", null)
            .create()

        val need = Guard.pin(this).length
        fun redraw() { dots.text = "●".repeat(entered.length) + "○".repeat((need - entered.length).coerceAtLeast(0)) }

        listOf("1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫").forEach { key ->
            val b = Button(this).apply {
                text = key
                textSize = 28f
                isEnabled = key.isNotEmpty()
                background = rounded(Color.parseColor("#22305A"))
                setTextColor(textColor)
                setOnClickListener {
                    if (key == "⌫") entered = entered.dropLast(1) else if (entered.length < need) entered += key
                    redraw()
                    if (entered.length == need) {
                        if (entered == Guard.pin(this@MainActivity)) { dialog.dismiss(); showAdminMenu() }
                        else { entered = ""; redraw(); Toast.makeText(this@MainActivity, "קוד שגוי", Toast.LENGTH_SHORT).show() }
                    }
                }
            }
            pad.addView(b, GridLayout.LayoutParams().apply {
                width = dp(96); height = dp(80); setMargins(dp(6), dp(6), dp(6), dp(6))
            })
        }
        dialog.show()
    }

    private fun showAdminMenu() {
        val owner = Kiosk.isDeviceOwner(this)
        val items = mutableListOf(
            "🔓 שחרר נעילה (עד הפעלה מחדש)",
            "🧭 הגדרת גבולות ואזור עבודה",
            "⚙ פתח הגדרות המשקפת (Wi-Fi ועוד)",
            "🛠 הגדרות Android (מתקדם)",
            "📋 הדפס רשימת אפליקציות ללוג",
        )
        if (owner) items.add("🧹 ביטול מלא: הסר Device Owner")

        AlertDialog.Builder(this)
            .setTitle("תפריט מנהל")
            .setItems(items.toTypedArray()) { _, which ->
                when (which) {
                    0 -> unlock()
                    1 -> { unlock(); if (!MetaSettings.openBoundary(this, 30)) Toast.makeText(this, "לא הצלחתי לפתוח את הגבולות. לחצו על כפתור Meta בשלט הימני ← הגדרות מהירות ← גבולות", Toast.LENGTH_LONG).show() }
                    2 -> { unlock(); if (!MetaSettings.open(this, 30)) Toast.makeText(this, "לא הצלחתי לפתוח את ההגדרות. לחצו על כפתור Meta בשלט הימני", Toast.LENGTH_LONG).show() }
                    3 -> { unlock(); startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                    4 -> { AppInventory.report(this); Toast.makeText(this, "נשלח ללוג (adb logcat -s $TAG)", Toast.LENGTH_LONG).show() }
                    5 -> confirmRemoveOwner()
                }
            }
            .setNegativeButton("סגור", null)
            .show()
    }

    private fun unlock() {
        unlockedForTesting = true
        Guard.pause(30) // קוד המנהל משחרר גם את נעילת האפליקציות ל-30 דקות
        if (isInLockTask()) try { stopLockTask() } catch (e: Exception) { Log.e(TAG, "stopLockTask failed", e) }
        updateStatus()
        Toast.makeText(this, "הנעילה שוחררה עד שהאפליקציה תופעל מחדש", Toast.LENGTH_LONG).show()
    }

    private fun confirmRemoveOwner() {
        AlertDialog.Builder(this)
            .setTitle("ביטול מלא")
            .setMessage("האפליקציה תפסיק להיות Device Owner, הנעילה ומסך הבית הקבוע יבוטלו. כדי להפעיל שוב צריך את פקודת ה-ADB.")
            .setPositiveButton("כן, בטל") { _, _ ->
                unlock()
                Kiosk.removeDeviceOwner(this)
                updateStatus()
                // מציע להסיר את האפליקציה לגמרי
                startActivity(Intent(Intent.ACTION_DELETE, Uri.parse("package:$packageName")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            .setNegativeButton("לא", null)
            .show()
    }
}
