package updater

import android.app.Activity
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.WindowInsetsController
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import java.io.FileNotFoundException
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/** One screen: opens, checks for a new version, installs it on a tap. Does nothing while closed. */
class MainActivity : Activity() {
    private lateinit var text: TextView
    private lateinit var button: Button

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val pad = (24 * resources.displayMetrics.density).toInt()
        text = TextView(this).apply { textSize = 20f; setTextColor(INK); gravity = Gravity.CENTER; setPadding(0, 0, 0, pad) }
        button = Button(this).apply { textSize = 17f; isAllCaps = false; setTextColor(Color.WHITE); backgroundTintList = ColorStateList.valueOf(NAVY) }
        setContentView(LinearLayout(this).apply {
            setBackgroundColor(SKY); orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setPadding(pad, pad, pad, pad)
            addView(text); addView(button)
        })
        val light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        window.insetsController?.setSystemBarsAppearance(light, light)
        if (intent.action != RESULT) check()
    }

    private fun show(message: String, label: String? = null, tap: () -> Unit = {}) = runOnUiThread {
        text.text = message
        button.visibility = if (label == null) android.view.View.GONE else android.view.View.VISIBLE
        button.text = label
        button.setOnClickListener { tap() }
    }

    private fun check() {
        show("Checking for a new version")
        thread {
            try {
                val j = JSONObject(open("latest.json").inputStream.bufferedReader().use { it.readText() })
                val r = checkRelease(j.getLong("versionCode"), j.getString("versionName"), j.getString("apk"), j.getString("sha256"), j.getLong("size"))
                val have = installed()
                when {
                    have == null -> show("File Cleaner is not installed yet", "Install ${r.name}") { start(r) }
                    r.code > have -> show("Version ${r.name} is ready", "Update now") { start(r) }
                    else -> show("You have the latest version", "Open File Cleaner") {
                        packageManager.getLaunchIntentForPackage(APP)?.let(::startActivity)
                    }
                }
            } catch (e: FileNotFoundException) { show("No version has been released yet", "Try again") { check() }
            } catch (e: Exception) { show("Could not check. Is the internet on?", "Try again") { check() } }
        }
    }

    private fun installed(): Long? = try { packageManager.getPackageInfo(APP, 0).longVersionCode }
    catch (e: PackageManager.NameNotFoundException) { null }

    private fun start(r: Release) {
        if (!packageManager.canRequestPackageInstalls()) {
            show("Allow this app to install updates, then come back", "Continue") { start(r) }
            startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
            return
        }
        show("Downloading 0%")
        thread {
            val installer = packageManager.packageInstaller
            var id = -1
            try {
                id = installer.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                    setAppPackageName(APP) // Android refuses any other app here
                    setSize(r.size)
                    setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                })
                installer.openSession(id).use { s ->
                    s.openWrite("app", 0, r.size).use { out ->
                        open(r.apk).inputStream.use { copyChecked(it, out, r) { p -> show("Downloading $p%") } }
                        s.fsync(out)
                    }
                    show("Installing")
                    val back = PendingIntent.getActivity(this, id, Intent(this, MainActivity::class.java).setAction(RESULT),
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE)
                    s.commit(back.intentSender)
                }
            } catch (e: Exception) {
                if (id != -1) try { installer.abandonSession(id) } catch (_: Exception) {}
                show("The update did not finish. Your current version is unchanged.", "Try again") { check() }
            }
        }
    }

    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        if (i.action != RESULT) return check()
        when (i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION ->
                i.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)?.let(::startActivity)
            else -> check() // reads the version that is really installed now
        }
    }

    private fun open(file: String) = (URL("$BASE/$file").openConnection() as HttpURLConnection).apply {
        connectTimeout = 15_000; readTimeout = 30_000; useCaches = false
        if (responseCode == 404) throw FileNotFoundException(file)
        check(responseCode == 200) { "HTTP $responseCode" }
    }

    private companion object {
        const val APP = "com.badshah.filecleaner"
        val SKY = Color.parseColor("#CFE3F5"); val INK = Color.parseColor("#10244A"); val NAVY = Color.parseColor("#12306B")
        const val RESULT = "updater.RESULT"
        const val BASE = "https://github.com/atharva26mane/file-cleaner/releases/latest/download"
    }
}
