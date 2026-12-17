# RoboKeff Launcher: אפליקציית ניסוי לנעילת Meta Quest 1

אפליקציית Kotlin לאנדרואיד 10 (API 29). המטרה היא לבדוק אם אפשר לנעול את המשקפת לתוכן שלנו.

## מה האפליקציה עושה
| דרישה | איך |
|---|---|
| עולה כשהמשקפת נדלקת | `BootReceiver` מאזין ל-`BOOT_COMPLETED` (אמין רק במצב Device Owner) |
| מסך הבית (HOME) | intent-filter של HOME, ובמצב Device Owner גם `addPersistentPreferredActivity` |
| Device Owner + נעילה | `AdminReceiver` ו-`startLockTask()`, עם `LOCK_TASK_FEATURE_NONE` (בלי כפתורי מערכת) |
| WebView | נפתח על `Config.START_URL`. גלישה רק לאתרים שב-`Config.ALLOWED_HOSTS` |
| אפליקציות מאושרות | כפתור "📱 אפליקציות". הרשימה ב-`Config.APPROVED_APPS`, וכל אפליקציה בה מורשית גם בזמן הנעילה |
| רשימת אפליקציות מותקנות | `QUERY_ALL_PACKAGES`. כל אפליקציה מודפסת ללוג, ואם מוגדר `Config.INVENTORY_API_URL` הרשימה נשלחת ב-POST כ-JSON |
| קוד סודי | לחיצה ארוכה של 3 שניות על **הפינה השמאלית העליונה**, ואז קוד בן 4 ספרות (`Config.UNLOCK_PIN`, ברירת מחדל 1234) |
| עברית | RTL, טקסט גדול, כפתורים גדולים |

**כל ההגדרות נמצאות בקובץ אחד:** `app/src/main/java/com/robokeff/launcher/Config.kt`. לפני שמתקינים אצל ילדים, **מחליפים את `UNLOCK_PIN`**.

## בנייה
כל שינוי בתיקייה `launcher/` ב-GitHub בונה APK אוטומטית (GitHub Actions). מורידים את הקובץ `RoboKeffLauncher.apk` מכאן:
https://github.com/robokeff/robokeff-vr/releases/tag/launcher-latest

---

## התקנה על המשקפת עם ADB

### 1. הכנה (פעם אחת)
1. **מצב מפתחים:** באפליקציית Meta Horizon בטלפון: Devices ← המשקפת ← Headset settings ← Developer Mode ← On. אם לא הוגדר עדיין, צריך ליצור "ארגון מפתחים" בחינם ב-developers.meta.com.
2. **ADB במחשב:** מתקינים את Android Platform Tools (מהאתר של Android Developers) ופותחים חלון פקודות בתיקייה שלהם.
3. מחברים את המשקפת בכבל USB, שמים אותה על הראש ומאשרים **Allow USB debugging** (מומלץ לסמן "Always allow").
4. בודקים שהמשקפת מזוהה:
   ```
   adb devices
   ```
   צריכה להופיע שורה שמסתיימת ב-`device`. אם מופיע `unauthorized`, מאשרים שוב בתוך המשקפת.

### 2. התקנת האפליקציה
הגרסה להפצה מאפשרת התקנה רגילה. הפקודה תומכת גם בגרסת ניסוי שנבנתה עם `-PtestBuild=true`. עדכונים מתחילים בלחיצה על מספר גרסת האפליקציה.
```
adb install -r -t RoboKeffLauncher.apk
```

### 3. הגדרה כ-Device Owner
```
adb shell dpm set-device-owner com.robokeff.launcher/.AdminReceiver
```
אם הצליח, מופיע `Success: Device owner set to package com.robokeff.launcher`.

**שגיאות נפוצות:**
- `Not allowed to set the device owner because there are already some accounts on the device`: יש חשבונות מחוברים במכשיר. לבדיקה מה מחובר:
  ```
  adb shell dumpsys account
  ```
  **זו השאלה המרכזית של הניסוי.** במשקפות Quest חשבון Meta עלול להיחשב כחשבון כזה, ואז אנדרואיד לא מאפשר Device Owner במכשיר שכבר הוגדר. אם זה קורה, הדרך המקובלת היא איפוס יצרן והגדרת ה-Device Owner לפני שמוסיפים חשבונות, אבל לא בדקתי שזה אפשרי ב-Quest 1, שדורש חשבון Meta בהגדרה הראשונית.
- `there are already several users on the device`: יש יותר ממשתמש אחד. לבדיקה:
  ```
  adb shell pm list users
  ```
- `Trying to set the device owner, but device owner is already set`: כבר מוגדר Device Owner אחר (למשל מ-ManageXR או ArborXR). צריך להסיר אותו קודם.

### 4. הפעלה ובדיקה
```
adb shell am start -n com.robokeff.launcher/.MainActivity
```
בפס העליון של האפליקציה רואים את המצב: "🔒 נעול", או "⚠ מצב בדיקה: לא Device Owner".

**לוג** (כולל רשימת האפליקציות המותקנות):
```
adb logcat -s RoboKeffLauncher
```

**מה לבדוק בניסוי:**
1. האם כפתור התפריט של הבקר (כפתור Meta / Oculus) מוציא מהאפליקציה? מערכת ה-VR של Quest עשויה לא לכבד את נעילת אנדרואיד הרגילה.
2. האם אחרי כיבוי והדלקה האפליקציה עולה לבד?
3. האם אפליקציה מאושרת נפתחת, והאם אפשר לחזור ממנה?
4. האם `adb logcat` מציג את רשימת האפליקציות?

---

## ביטול, אם משהו נתקע

**אפשרות 1, מתוך המשקפת (הכי פשוט):**
לחיצה ארוכה של 3 שניות על הפינה השמאלית העליונה, הקלדת הקוד, ואז **"🧹 ביטול מלא: הסר Device Owner"**. זה מבטל את הנעילה ואת מסך הבית הקבוע, ומציע להסיר את האפליקציה.

**אפשרות 2, עם ADB** (עובד גם כשהמשקפת נעולה):
```
adb shell am task lock stop
adb shell dpm remove-active-admin com.robokeff.launcher/.AdminReceiver
adb uninstall com.robokeff.launcher
```
הפקודה האמצעית מיועדת רק למנהל מכשיר שהוגדר בגרסת ניסוי עם testOnly. בגרסה להפצה משתמשים בביטול המלא דרך תפריט המנהל. לניסוי הדורש הסרה דרך ADB בנו מראש עם `gradle assembleDebug -PtestBuild=true`.

**אפשרות 3, מוצא אחרון: איפוס יצרן.**
מכבים את המשקפת, מדליקים כשמחזיקים **הפעלה + הנמכת עוצמה**, ובוחרים Factory Reset עם כפתורי העוצמה. **זה מוחק את כל התוכן מהמשקפת.**

## חתימה
כל גרסה נחתמת במפתח קבוע של RoboKeff (סודות GitHub: LAUNCHER_KEYSTORE_B64, LAUNCHER_KEYSTORE_PASS), כדי שעדכון יותקן מעל הגרסה הקודמת. את קובץ המפתח והסיסמה שומרים אצל המנהל בלבד.
