# אפליקציית Quest 2 (Quest2Keff): כניסה לעולמות ב-VR

הפרויקט עצמו נמצא במחשב: `C:\Users\user\AndroidStudioProjects\Quest2Keff`.

באפליקציה האתר מוצג בתוך WebView, ובו אין מצב VR מלא. כדי שעולם ייכנס ל-VR, האפליקציה מעבירה אותו לדפדפן של Meta Quest:

1. להעתיק את `QuestBridge.kt` לתיקייה `app/src/main/java/il/co/robokeff/quest2/`.
2. ב-`MainActivity.kt`, מיד אחרי שה-WebView נוצר (ליד `javaScriptEnabled = true`), להוסיף שורה אחת:
   ```kotlin
   webView.addJavascriptInterface(QuestBridge(this), "RoboKeffNative")
   ```
3. ▶ Run ב-Android Studio.

מה קורה אחר כך: לוחצים על עולם ← הדפדפן של המשקפת נפתח לבד עם העולם ← לוחצים בכל מקום כדי להיכנס ל-VR. החלון של האפליקציה נשאר פתוח מאחור.
