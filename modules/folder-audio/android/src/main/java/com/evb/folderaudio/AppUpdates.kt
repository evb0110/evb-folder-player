package com.evb.folderaudio

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.media3.common.util.UnstableApi
import org.json.JSONObject
import java.io.IOException
import java.lang.ref.WeakReference
import java.util.concurrent.Executors

/** All state transitions run on the main thread. Network and package inspection never do. */
@UnstableApi
internal object AppUpdates {
  private val worker = Executors.newSingleThreadExecutor()
  private val main = Handler(Looper.getMainLooper())
  private fun prefs(context: Context) = context.getSharedPreferences("app-updates", Context.MODE_PRIVATE)
  private var phase = "idle"
  private var message: String? = null
  private var offer: UpdatePackage? = null
  private var installed: String? = null
  private var started = false
  private var progress = 0
  private var transfer: UpdateFeed? = null
  private var cancelled = false

  private fun show(next: String, reason: String? = null) {
    phase = next
    message = reason
  }

  fun action(context: Context, activity: Activity?, action: String, expected: String): String {
    if (installed == null) installed = context.packageManager.getPackageInfo(context.packageName, 0).versionName
    val options = prefs(context)
    val current = offer
    val busy = phase in listOf("checking", "downloading", "verifying")
    when (action) {
      "status" -> Unit
      "startup" -> if (!started && !busy) {
        started = true
        checkRelease(context, automatic = true)
      }
      "enable", "disable" -> options.edit().putBoolean("automatic", action == "enable").apply()
      "cancel" -> cancel()
      "check" -> if (!busy) checkRelease(context, automatic = false)
      "skip", "download", "install" -> if (!busy && current != null && current.digest == expected) {
        when {
          action == "skip" -> {
            options.edit().putString("skip", current.version).remove("ready").apply()
            offer = null
            show("idle")
            worker.execute { UpdateFiles(context).clean(null) }
          }
          action == "download" && phase == "available" -> {
            progress = 0
            cancelled = false
            transfer = UpdateFeed()
            show("downloading")
            try {
              val intent = Intent(context, UpdateService::class.java)
              if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent)
            } catch (_: Exception) {
              transfer = null
              show("available", "Could not start the download. Return to the app and try again.")
            }
          }
          action == "install" && phase == "ready" && activity != null -> install(context, activity, current)
        }
      }
    }
    return JSONObject().put("installed", installed).put("phase", phase).put("message", message)
      .put("automatic", options.getBoolean("automatic", false)).put("progress", progress)
      .put("version", offer?.version).put("digest", offer?.digest).put("size", offer?.size).toString()
  }

  private fun checkRelease(context: Context, automatic: Boolean) {
    val options = prefs(context)
    val checkOnline = !automatic || options.getBoolean("automatic", false)
    val saved = options.getString("ready", null)
    if (!checkOnline && saved == null) return
    show("checking")
    worker.execute {
      try {
        val files = UpdateFiles(context)
        val pkg = if (checkOnline) UpdateFeed().latest(files) else {
          // Restoring a previous explicit download must not initiate a network request.
          val json = JSONObject(requireNotNull(saved))
          UpdatePackage(json.getString("version"), files.abi, json.getLong("size"), json.getString("digest"))
            .takeIf { newer(it.version, files.installed.version) }
        }
        val ignored = automatic && pkg != null && pkg.version == options.getString("skip", null)
        files.clean(pkg)
        val ready = pkg != null && files.file(pkg).exists() && runCatching { files.verify(pkg) }.isSuccess
        if (!ready) {
          options.edit().remove("ready").apply()
          if (pkg != null) files.file(pkg).delete()
        }
        main.post {
          offer = pkg.takeUnless { ignored }
          show(when {
            ignored || (!checkOnline && !ready) -> "idle"
            pkg == null -> "current"
            ready -> "ready"
            else -> "available"
          })
        }
      } catch (_: Exception) {
        main.post {
          offer = null
          show(if (automatic) "idle" else "error", if (automatic) null else "Could not check GitHub. Check your connection and try again.")
        }
      }
    }
  }

  fun cancel() {
    if (phase == "downloading") {
      cancelled = true
      transfer?.cancel()
    }
  }

  fun download(context: Context, report: (Int) -> Unit, finish: (String?) -> Unit) {
    val pkg = offer
    val feed = transfer
    if (pkg == null || feed == null) { finish(null); return }
    worker.execute {
      var failure: String? = null
      try {
        val files = UpdateFiles(context)
        var last = -1
        feed.download(files, pkg) { bytes ->
          val percent = (100 * bytes / pkg.size).toInt()
          if (percent != last) {
            last = percent
            main.post { progress = percent; report(percent) }
          }
        }
      } catch (_: IOException) {
        failure = "Download interrupted. Check your connection and free space, then retry."
      } catch (_: Exception) {
        failure = "The update could not be verified. Check for updates again."
      }
      main.post {
        transfer = null
        when {
          cancelled -> { show("available", "Download cancelled."); finish(null) }
          failure != null -> { show("available", failure); finish("Update download failed") }
          else -> {
            val ready = JSONObject().put("version", pkg.version).put("size", pkg.size).put("digest", pkg.digest)
            prefs(context).edit().putString("ready", ready.toString()).remove("skip").apply()
            show("ready")
            finish("Update ready to install")
          }
        }
      }
    }
  }

  private fun install(context: Context, activity: Activity, pkg: UpdatePackage) {
    val owner = WeakReference(activity)
    show("verifying")
    worker.execute {
      try {
        val files = UpdateFiles(context)
        // A withdrawn release or a same-tag replacement must never inherit a previous tap.
        if (UpdateFeed().latest(files) != pkg) {
          main.post { offer = null; show("error", "The release changed. Check for updates again.") }
          return@execute
        }
        files.verify(pkg)
        val uri = FileProvider.getUriForFile(context, context.packageName + ".updates", files.file(pkg))
        main.post { prompt(owner.get(), uri) }
      } catch (_: IOException) {
        main.post { show("ready", "Could not confirm the latest release. Reconnect and try again.") }
      } catch (_: Exception) {
        main.post { offer = null; show("error", "The download is missing or invalid. Check for updates again.") }
      }
    }
  }

  private fun prompt(activity: Activity?, uri: Uri) {
    val job = ImportService.snapshot() as? JSONObject
    when {
      // The Settings dialog owns window focus while its activity is resumed.
      activity == null || activity.isDestroyed || activity.isFinishing ||
        (activity as? LifecycleOwner)?.lifecycle?.currentState != Lifecycle.State.RESUMED ->
        show("ready", "Return to the app and tap Install update again.")
      job?.optString("state") == "running" -> show("ready", "Finish the archive import before installing.")
      PlaybackService.instance?.busyForUpdate() == true -> show("ready", "Pause playback before installing.")
      else -> try {
        if (Build.VERSION.SDK_INT >= 26 && !activity.packageManager.canRequestPackageInstalls()) {
          show("ready", "Allow this app to install updates in Android settings, then return and tap Install update again.")
          activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}")))
        } else {
          show("ready", "Confirm the update in Android. If you cancelled, tap Install update to try again.")
          activity.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        }
      } catch (_: Exception) { show("ready", "Android could not open the installer. Check your installation settings.") }
    }
  }
}
