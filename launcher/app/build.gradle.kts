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
        manifestPlaceholders["testBuild"] = (project.findProperty("testBuild") == "true").toString()
        versionCode = 100 + runNo
        versionName = "1.$runNo"
        buildConfigField("long", "BUILD_TIME", "${buildTime}L")
    }

    buildFeatures { buildConfig = true }

    // מפתח חתימה קבוע (מסודות GitHub), כדי שכל גרסה תתעדכן מעל הקודמת.
    // בלי הסודות (בנייה מקומית) נשארת חתימת ה-debug הרגילה.
    val ksFile = System.getenv("LAUNCHER_KEYSTORE_FILE")
    val ksPass = System.getenv("LAUNCHER_KEYSTORE_PASS")
    signingConfigs {
        if (!ksFile.isNullOrBlank() && !ksPass.isNullOrBlank()) create("robokeff") {
            storeFile = file(ksFile); storePassword = ksPass
            keyAlias = "robokeff"; keyPassword = ksPass
        }
    }
    buildTypes {
        release { isMinifyEnabled = false }
        getByName("debug") { signingConfigs.findByName("robokeff")?.let { signingConfig = it } }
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
