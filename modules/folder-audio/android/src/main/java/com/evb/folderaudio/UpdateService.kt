package com.evb.folderaudio

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import androidx.media3.common.util.UnstableApi

/** A transfer can finish in the background. Only AppUpdates owns the foreground installer request. */
@UnstableApi
class UpdateService : Service() {
  private val notifications get() = getSystemService(NotificationManager::class.java)
  private var active = false
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == "cancel") {
      AppUpdates.cancel()
      if (!active) stopSelf()
      return START_NOT_STICKY
    }
    if (active) return START_NOT_STICKY
    active = true
    if (Build.VERSION.SDK_INT >= 26) {
      notifications.createNotificationChannel(NotificationChannel("updates", "App updates", NotificationManager.IMPORTANCE_LOW))
    }
    notifications.cancel(4312)
    startForeground(4311, notification("Downloading update", 0))
    AppUpdates.download(applicationContext, { percent ->
      if (active) notifications.notify(4311, notification("Downloading update", percent))
    }) { result ->
      active = false
      stopForeground(STOP_FOREGROUND_REMOVE)
      if (result != null) notifications.notify(4312, notification(result, null))
      stopSelf()
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    if (active) AppUpdates.cancel()
    active = false
    super.onDestroy()
  }

  @Suppress("DEPRECATION")
  private fun notification(title: String, percent: Int?): Notification {
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, "updates") else Notification.Builder(this)
    builder.setContentTitle(title).setOnlyAlertOnce(true).setOngoing(percent != null).setAutoCancel(percent == null)
      .setSmallIcon(if (percent == null) android.R.drawable.stat_sys_download_done else android.R.drawable.stat_sys_download)
      .setContentText("Library → Settings → App updates")
    packageManager.getLaunchIntentForPackage(packageName)?.let {
      builder.setContentIntent(PendingIntent.getActivity(this, 4311, it, PendingIntent.FLAG_IMMUTABLE))
    }
    if (percent != null) {
      builder.setProgress(100, percent, false)
      val intent = Intent(this, UpdateService::class.java).setAction("cancel")
      builder.addAction(0, "Cancel", PendingIntent.getService(this, 4311, intent, PendingIntent.FLAG_IMMUTABLE))
    }
    return builder.build()
  }
}
