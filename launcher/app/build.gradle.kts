plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.robokeff.launcher"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.robokeff.launcher"
        minSdk = 29          // Meta Quest 1 = Android 10
        targetSdk = 29
        versionCode = 1
        versionName = "0.1.0-test"
    }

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
