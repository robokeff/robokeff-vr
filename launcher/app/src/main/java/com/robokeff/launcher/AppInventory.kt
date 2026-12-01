package com.robokeff.launcher

import android.content.Context
import android.content.pm.ApplicationInfo
import android.os.Build
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/** קורא את כל האפליקציות המותקנות ושולח אותן לשרת (או מדפיס ללוג) */
object AppInventory {

    data class InstalledApp(val label: String, val packageName: String, val system: Boolean)

    fun collect(ctx: Context): List<InstalledApp> {
        val pm = ctx.packageManager
        return pm.getInstalledApplications(0).map {
            InstalledApp(
                label = it.loadLabel(pm).toString(),
                packageName = it.packageName,
                system = (it.flags and ApplicationInfo.FLAG_SYSTEM) != 0,
            )
        }.sortedWith(compareBy({ it.system }, { it.label.lowercase() }))
    }

    fun toJson(ctx: Context, apps: List<InstalledApp>): JSONObject = JSONObject().apply {
        put("device_model", Build.MODEL)
        put("device_manufacturer", Build.MANUFACTURER)
        put("android_version", Build.VERSION.RELEASE)
        put("is_device_owner", Kiosk.isDeviceOwner(ctx))
        put("apps", JSONArray().apply {
            apps.forEach {
                put(JSONObject().put("label", it.label).put("package", it.packageName).put("system", it.system))
            }
        })
    }

    /** רץ ברקע: מדפיס ללוג, ואם הוגדרה כתובת API — שולח POST */
    fun report(ctx: Context) = thread(name = "inventory") {
        try {
            val apps = collect(ctx)
            Log.i(TAG, "Installed apps: ${apps.size}")
            apps.forEach { Log.i(TAG, "APP | ${it.packageName} | ${it.label}${if (it.system) " | system" else ""}") }

            val url = Config.INVENTORY_API_URL
            if (url.isBlank()) return@thread
            val body = toJson(ctx, apps).toString().toByteArray(Charsets.UTF_8)
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                connectTimeout = 10_000
                readTimeout = 15_000
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
            conn.outputStream.use { it.write(body) }
            Log.i(TAG, "Inventory POST -> HTTP ${conn.responseCode}")
            conn.disconnect()
        } catch (e: Exception) {
            Log.e(TAG, "Inventory report failed", e)
        }
    }
}
