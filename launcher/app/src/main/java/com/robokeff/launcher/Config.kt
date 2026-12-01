package com.robokeff.launcher

/**
 * הגדרות האפליקציה. משנים כאן ובונים מחדש.
 */
object Config {

    /** הכתובת שנפתחת במסך הראשי */
    const val START_URL = "https://robokeff.github.io/robokeff-vr/?mode=device"

    /**
     * אתרים שמותר לגלוש אליהם בתוך המסך הראשי.
     * רשימה ריקה = מותר לגלוש לכל מקום.
     */
    val ALLOWED_HOSTS = listOf(
        "robokeff.co.il",
        "robokeff.github.io",
    )

    /** אפליקציות מאושרות: שם להצגה + package name. רק הן מורשות לרוץ בזמן הנעילה. */
    val APPROVED_APPS = listOf(
        ApprovedApp("דפדפן Meta Quest", "com.oculus.browser"),
        ApprovedApp("Aikeff", "com.robokeff.aikeff"),
    )

    /**
     * כתובת API שאליה נשלחת רשימת האפליקציות המותקנות (POST, JSON).
     * ריק = רק הדפסה ללוג (adb logcat -s RoboKeffLauncher).
     */
    const val INVENTORY_API_URL = ""

    /** קוד השחרור הסודי (4 ספרות). שנו לפני שמתקינים אצל ילדים! */
    const val UNLOCK_PIN = "1234"

    /** כמה זמן צריך ללחוץ על הפינה הסודית (שמאל-למעלה) כדי לפתוח את חלון הקוד */
    const val SECRET_LONG_PRESS_MS = 3000L
}

data class ApprovedApp(val label: String, val packageName: String)
