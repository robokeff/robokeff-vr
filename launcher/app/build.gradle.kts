plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// מספר הגרסה עולה אוטומטית בכל בנייה ב-GitHub (מספר ההרצה), וזמן הבנייה נשמר באפליקציה
val runNo = (System.getenv("GITHUB_RUN_NUMBER") ?: "0").toInt()
val buildTime = System.currentTimeMillis()

android {
    namespace = "com.robokeff.launcher"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.robokeff.launcher"
        minSdk = 29          // Meta Quest 1 = Android 10
        targetSdk = 29
        versionCode = 100 + runNo
        versionName = "1.$runNo"
        buildConfigField("long", "BUILD_TIME", "${buildTime}L")
    }

    buildFeatures { buildConfig = true }
    buildTypes {
        release { isMinifyEnabled = false }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}
