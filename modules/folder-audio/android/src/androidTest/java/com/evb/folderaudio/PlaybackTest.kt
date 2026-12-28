package com.evb.folderaudio

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.media.audiofx.Visualizer
import android.media.session.PlaybackState
import android.os.SystemClock
import android.view.KeyEvent
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.json.JSONArray
import org.json.JSONObject
import org.junit.*
import org.junit.Assert.*
import org.junit.runner.RunWith
import java.util.concurrent.TimeUnit

class PlaybackTestActivity : Activity()

@RunWith(AndroidJUnit4::class)
@UnstableApi
class PlaybackTest {
  private val instrumentation = InstrumentationRegistry.getInstrumentation()
  private val context get() = instrumentation.targetContext
  private lateinit var activity: Activity
  private lateinit var store: LibraryStore
  private fun track(index: Int) = JSONObject().put("id", "track-$index").put("uri", "asset:///chapter-01.wav").put("name", "$index.wav").put("title", "Chapter $index").put("duration", 49000)
  private fun book(id: String = "book") = JSONObject().put("id", id).put("name", "Test book $id").put("path", "Audiobooks/$id").put("root", "test").put("tracks", JSONArray().put(track(1)).put(track(2)))
  private fun point(id: String = "book", position: Long = 12000) = JSONObject().put("bookId", id).put("bookName", "Test book $id").put("trackId", "track-1").put("trackTitle", "Chapter 1").put("trackIndex", 0).put("position", position).put("duration", 49000)
  private fun main(block: () -> Unit) = instrumentation.runOnMainSync(block)
  private fun status(): JSONObject { var value = JSONObject(); main { value = PlaybackService.instance?.status() ?: JSONObject() }; return value }
  private fun await(label: String, condition: () -> Boolean) {
    val deadline = SystemClock.elapsedRealtime() + 10000
    while (SystemClock.elapsedRealtime() < deadline) { if (condition()) return; SystemClock.sleep(50) }
    fail("Timed out: $label; state=${status()}")
  }
  private fun command(action: String, data: JSONObject = JSONObject()) { main { PlaybackService.dispatch(activity, action, data) } }
  /** The loudest RMS level, in millibels, that the player's audio session reaches over [ms]. */
  private fun loudness(ms: Long): Int {
    // Seeking can replace the audio track. Attach only after the seek has
    // completed and the new track has actually advanced.
    command("seek", JSONObject().put("position", 2000))
    await("audio playing from the test passage") {
      val state = status()
      state.optBoolean("playing") && !state.optBoolean("loading") && state.optLong("position") in 2100L..3000L
    }
    var audioSession = 0
    main { audioSession = PlaybackService.instance!!.audioSessionId() }
    val visualizer = Visualizer(audioSession)
    try {
      visualizer.setMeasurementMode(Visualizer.MEASUREMENT_MODE_PEAK_RMS)
      assertEquals(Visualizer.SUCCESS, visualizer.setEnabled(true))
      val measurement = Visualizer.MeasurementPeakRms()
      var loudest = Int.MIN_VALUE
      val deadline = SystemClock.elapsedRealtime() + ms
      while (SystemClock.elapsedRealtime() < deadline) {
        SystemClock.sleep(50)
        if (visualizer.getMeasurementPeakRms(measurement) == Visualizer.SUCCESS) loudest = maxOf(loudest, measurement.mRms)
      }
      assertTrue("No audio measurement", loudest > Int.MIN_VALUE)
      return loudest
    } finally { visualizer.release() }
  }
  /** A platform controller, as the lock screen and headsets use, without the system's session list permission. */
  private fun platformController(): android.media.session.MediaController {
    var token: android.media.session.MediaSession.Token? = null
    main { token = PlaybackService.instance!!.platformToken() }
    return android.media.session.MediaController(context, token!!)
  }
  @Before fun setUp() {
    context.deleteDatabase("folder-player.db")
    store = LibraryStore(context)
    store.replaceRoot("test", listOf(book(), book("second")))
    store.save(point())
    activity = instrumentation.startActivitySync(Intent(context, PlaybackTestActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
  @After fun tearDown() {
    main { activity.stopService(Intent(activity, PlaybackService::class.java)); activity.finish() }
    await("service shutdown") { PlaybackService.instance == null }
    store.close()
  }
  @Test fun switchingBooksBeforeFirstPlayCanBeUndone() {
    command("open", JSONObject().put("bookId", "second").put("play", false))
    await("second ready") { status().optString("bookId") == "second" && !status().optBoolean("loading") }
    assertEquals("book", store.undoPoint()?.optString("bookId"))
    command("undo")
    await("original paused position") {
      val state = status()
      !state.optBoolean("loading") && state.optString("bookId") == "book" && state.optLong("position") == 12000L
    }
  }
  @Test fun restoringHistoryBeforeFirstPlayKeepsThePreviousPosition() {
    command("restore", JSONObject().put("point", point(position = 31000)))
    await("history restored") { !status().optBoolean("loading", true) && status().optLong("position") == 31000L }
    assertEquals(12000L, store.undoPoint()?.getLong("position"))
  }
  @Test fun coldResumeKeepsTheKnownDurationAndCanBePausedBeforeTheFirstSample() {
    // A folder picked through Android has no duration until Media3 has played it once.
    val folder = book().put("tracks", JSONArray().put(track(1).put("duration", 0)).put(track(2).put("duration", 0)))
    store.replaceRoot("test", listOf(folder))
    command("bookmark")
    await("empty service") { PlaybackService.instance != null }
    main {
      // Inspect before the looper can deliver STATE_READY, even on a fast device.
      val service = PlaybackService.instance!!
      service.command("toggle", JSONObject())
      val opening = service.status()
      assertTrue(opening.getBoolean("loading"))
      assertEquals(12000L, opening.getLong("position"))
      assertEquals(49000L, opening.getLong("duration"))
      assertTrue(opening.getBoolean("canPause"))
      assertTrue(service.busyForUpdate())
      service.command("toggle", JSONObject())
      assertFalse(service.status().getBoolean("canPause"))
      assertTrue(service.busyForUpdate())
    }
    await("paused after preparation") { !status().optBoolean("loading", true) }
    assertFalse(status().getBoolean("playing"))
    assertEquals(12000L, store.current().getLong("position"))
    main {
      val service = PlaybackService.instance!!
      assertFalse(service.busyForUpdate())
      service.command("open", JSONObject().put("bookId", "book").put("trackId", "track-2").put("play", false))
      val other = service.status()
      assertEquals(0L, other.getLong("duration"))
      assertFalse(other.getBoolean("canPause"))
    }
  }
  @Test fun loadingAnotherChapterReportsItsOwnIdentityAndLeavesTheSaveIntact() {
    command("toggle")
    await("first chapter") { status().optBoolean("playing") }
    command("pause")
    main {
      val service = PlaybackService.instance!!
      service.command("open", JSONObject().put("bookId", "second").put("trackId", "track-2").put("play", false))
      val loading = service.status()
      assertTrue(loading.getBoolean("loading"))
      assertEquals("second", loading.getString("bookId"))
      assertEquals("track-2", loading.getString("trackId"))
      assertEquals("book", store.current().getString("bookId"))
    }
  }
  @Test fun journalSurvivesDatabaseReopenAndRescan() {
    val library = store.books()
    assertEquals(2, library.length())
    assertEquals(12000L, library.getJSONObject(0).getJSONObject("progress").getLong("position"))
    assertFalse(library.getJSONObject(1).has("progress"))
    store.save(point(position = 28000), "Before jump")
    store.save(point(position = 4000))
    store.save(point("second", 21000))
    store.close(); store = LibraryStore(context)
    assertEquals(4000, store.progress("book")!!.getLong("position"))
    assertEquals(21000, store.current().getLong("position"))
    assertEquals(28000, store.undoPoint()!!.getLong("position"))
    store.replaceRoot("test", listOf(book(), book("second")))
    assertEquals(4000, store.progress("book")!!.getLong("position"))
    assertEquals(1, store.history().length())
  }
  @Test fun playbackRestoresPositionAndUndoThenSurvivesServiceRecreation() {
    command("toggle")
    await("playing from saved position") { status().optBoolean("playing") && status().optLong("position") >= 12000 }
    command("pause")
    await("paused") { !status().optBoolean("playing") }
    val before = status().getLong("position")
    command("skip", JSONObject().put("delta", 20000))
    await("twenty second jump") { status().optLong("position") >= before + 19500 }
    command("undo")
    await("undo restores paused position") { !status().optBoolean("loading", true) && kotlin.math.abs(status().optLong("position") - before) < 500 }
    assertFalse(status().optBoolean("playing"))
    main { activity.stopService(Intent(activity, PlaybackService::class.java)) }
    await("service stops") { PlaybackService.instance == null }
    command("toggle")
    await("service resumes same track") { status().optBoolean("playing") && status().optString("trackId") == "track-1" }
    assertTrue(kotlin.math.abs(status().getLong("position") - before) < 1800)
  }
  @Test fun headsetNextIsIgnoredButChapterCompletionAdvances() {
    command("toggle")
    await("playing") { status().optBoolean("playing") }
    val token = SessionToken(context, android.content.ComponentName(context, PlaybackService::class.java))
    lateinit var future: com.google.common.util.concurrent.ListenableFuture<MediaController>
    main { future = MediaController.Builder(context, token).buildAsync() }
    val controller = future.get(10, TimeUnit.SECONDS)
    try {
      val platformController = platformController()
      main {
        platformController.dispatchMediaButtonEvent(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_NEXT))
        platformController.dispatchMediaButtonEvent(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_NEXT))
      }
      instrumentation.waitForIdleSync()
      assertEquals("track-1", status().getString("trackId"))
      main { assertFalse(controller.isCommandAvailable(androidx.media3.common.Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)) }
      command("seek", JSONObject().put("position", status().getLong("duration") - 300))
      await("natural chapter progression") { status().optString("trackId") == "track-2" && status().optBoolean("playing") }
    } finally { main { controller.release() } }
  }
  @Test fun volumeBoostRaisesOutputAboveSystemVolumeAndPersists() {
    // A device with another automation client can use a pre-granted test APK.
    if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      instrumentation.uiAutomation.grantRuntimePermission(context.packageName, Manifest.permission.RECORD_AUDIO)
    }
    // The original passage peaks at -2.7 dBFS. Leave room for +12 dB so we
    // measure gain instead of the device's peak limiter at high system volume.
    val quiet = book().put("tracks", JSONArray().put(track(1).put("uri", "asset:///quiet.flac").put("duration", 16000)))
    store.replaceRoot("test", listOf(quiet))
    command("toggle")
    await("playing") { status().optBoolean("playing") }
    assertNull(PlaybackService.instance!!.enhancer)
    val plain = loudness(2500)
    command("boost", JSONObject().put("boost", 12))
    await("boost reported") { status().optInt("boost") == 12 }
    val boosted = loudness(2500)
    android.util.Log.i("PlaybackTest", "Loudest RMS without and with +12 dB boost: $plain, $boosted mB")
    assertTrue("Boost should raise the same passage by several dB: $plain -> $boosted mB", boosted - plain >= 500)
    main { activity.stopService(Intent(activity, PlaybackService::class.java)) }
    await("service stops") { PlaybackService.instance == null }
    command("toggle")
    await("boost restored with the service") {
      val effect = PlaybackService.instance?.enhancer
      status().optBoolean("playing") && effect != null && effect.enabled && effect.targetGain == 1200f
    }
    command("boost", JSONObject().put("boost", 0))
    await("boost off detaches the effect") { status().optInt("boost", -1) == 0 && PlaybackService.instance?.enhancer == null }
  }
  @Test fun lockScreenJumpsTwentySecondsEvenWhenTheServiceStartedEmpty() {
    // Start the service, and its media notification controller, before any book is loaded.
    command("sleep", JSONObject().put("minutes", 0))
    await("service running") { PlaybackService.instance != null }
    SystemClock.sleep(1000)
    command("toggle")
    await("playing") { status().optBoolean("playing") }
    command("pause")
    await("paused") { !status().optBoolean("playing") }
    val controller = platformController()
    lateinit var state: PlaybackState
    await("lock screen controls") {
      state = controller.playbackState ?: return@await false
      state.actions and PlaybackState.ACTION_SEEK_TO != 0L && state.customActions.size == 2
    }
    assertEquals(listOf("Back 20 seconds", "Forward 20 seconds"), state.customActions.map { it.name.toString() })
    val before = status().getLong("position")
    main { controller.transportControls.sendCustomAction(state.customActions[1], null) }
    await("forward 20 seconds") { status().optLong("position") >= before + 19500 }
    assertEquals("Before jump", store.history().getJSONObject(0).getString("reason"))
    main { controller.transportControls.sendCustomAction(state.customActions[0], null) }
    await("back 20 seconds") { kotlin.math.abs(status().optLong("position") - before) < 500 }
    assertFalse(status().optBoolean("playing"))
  }
  @Test fun failedFileDoesNotOverwriteSavedPosition() {
    val broken = book("missing")
    broken.getJSONArray("tracks").getJSONObject(0).put("uri", "file:///missing-audiobook.mp3")
    store.replaceRoot("test", listOf(book(), broken))
    store.save(point("missing", 28000))
    command("toggle")
    await("missing file error") { !status().isNull("error") && status().has("error") }
    main { assertFalse("A failed load should not block an update", PlaybackService.instance!!.busyForUpdate()) }
    assertEquals(28000, store.current().getLong("position"))
    assertEquals("missing", store.current().getString("bookId"))
  }
  @Test fun failedCommandKeepsSavingProgress() {
    command("toggle")
    await("playing") { status().optBoolean("playing") }
    command("open", JSONObject().put("bookId", "removed"))
    await("failure reported") { !status().isNull("error") }
    assertTrue(status().optBoolean("playing"))
    // The ticker saves every five seconds; a failed command must not stop it.
    await("progress saved after the failure") { store.current().getLong("position") >= 16000 }
  }
  @Test fun playAfterAPlaybackFailureResumesTheSavedPositionAndKeepsSaving() {
    // The file is missing on the first attempt, as after a storage or read failure, and back later.
    val file = java.io.File(context.cacheDir, "late-chapter.wav").also { it.delete() }
    val late = book("late")
    late.getJSONArray("tracks").getJSONObject(0).put("uri", android.net.Uri.fromFile(file).toString())
    store.replaceRoot("test", listOf(book(), late))
    store.save(point("late", 12000))
    command("toggle")
    await("read failure") { !status().isNull("error") }
    context.assets.open("chapter-01.wav").use { input -> file.outputStream().use { input.copyTo(it) } }
    // Lock-screen play and a Bluetooth play key reach the player through the media session.
    val lockScreen = platformController()
    main { lockScreen.transportControls.play() }
    await("lock-screen play resumes") { status().optBoolean("playing") && status().isNull("error") }
    assertTrue(kotlin.math.abs(status().getLong("position") - 12000) < 1800)
    await("progress saved after the recovery") { store.current().getLong("position") >= 16000 }
    val heard = status().getLong("position")
    // A headset click then pauses where playback is, instead of reloading the last good save.
    main {
      lockScreen.dispatchMediaButtonEvent(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_HEADSETHOOK))
      lockScreen.dispatchMediaButtonEvent(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_HEADSETHOOK))
    }
    await("headset pauses") { !status().optBoolean("playing") }
    SystemClock.sleep(1000)
    assertFalse(status().optBoolean("playing"))
    assertTrue("Paused at ${status().getLong("position")}, heard $heard", status().getLong("position") >= heard)
    assertTrue("Saved ${store.current().getLong("position")} for ${status().getLong("position")}", kotlin.math.abs(status().getLong("position") - store.current().getLong("position")) < 500)
    file.delete()
  }
  @Test fun variableBitrateMp3ResumesWhereItsSavedPositionIs() {
    // coarse-vbr.mp3 lasts 20 s. Its coarse Xing table makes Media3's own seek to 0:15 play from about 0:06.
    val vbr = book("vbr")
    vbr.put("tracks", JSONArray().put(track(1).put("uri", "asset:///coarse-vbr.mp3").put("duration", 20000)))
    store.replaceRoot("test", listOf(vbr))
    store.save(point("vbr", 15000).put("duration", 20000))
    // A headset click with nothing loaded, as after Android has closed the paused app.
    command("toggle")
    await("resumed") { status().optBoolean("playing") }
    val started = SystemClock.elapsedRealtime()
    assertTrue(kotlin.math.abs(status().getLong("position") - 15000) < 1800)
    while (status().optBoolean("playing") && SystemClock.elapsedRealtime() - started < 20000) SystemClock.sleep(50)
    val played = SystemClock.elapsedRealtime() - started
    // Exactly the last 5 s play. Starting at 0:06 would take 14 s.
    assertTrue("Played $played ms after resuming at 0:15", played in 4000..6500)
  }
  @Test fun mediaSessionCanResumeWithoutOpeningTheReactScreen() {
    val token = SessionToken(context, android.content.ComponentName(context, PlaybackService::class.java))
    lateinit var future: com.google.common.util.concurrent.ListenableFuture<MediaController>
    main { future = MediaController.Builder(context, token).buildAsync() }
    val controller = future.get(10, TimeUnit.SECONDS)
    try {
      main { controller.play() }
      await("media session restores saved playlist") { status().optBoolean("playing") && status().optString("trackId") == "track-1" }
      assertTrue(status().getLong("position") >= 12000)
      assertTrue(status().getLong("position") < 14000)
    } finally { main { controller.release() } }
  }
  @Test fun bookmarkWorksBeforePlaybackHasBeenRestored() {
    command("bookmark")
    await("bookmark of saved position") { store.history().length() == 1 }
    assertEquals("Bookmark", store.history().getJSONObject(0).getString("reason"))
    assertEquals(12000, store.history().getJSONObject(0).getLong("position"))
    assertFalse(status().optBoolean("playing"))
  }
  @Test fun completedBookCanReplayWithOneTap() {
    command("open", JSONObject().put("bookId", "book").put("trackId", "track-2"))
    await("last track playing") { status().optBoolean("playing") }
    command("seek", JSONObject().put("position", status().getLong("duration") - 200))
    await("book completes") {
      val history = store.history()
      (0 until history.length()).any { history.getJSONObject(it).getString("reason") == "Finished track" }
    }
    main { assertFalse("A finished book should not block an update", PlaybackService.instance!!.busyForUpdate()) }
    command("toggle")
    await("one tap replays completed track") { status().optBoolean("playing") && status().optLong("position") < 2000 }
  }
}
