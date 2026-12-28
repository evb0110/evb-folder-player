# EVB Folder Player

A private, offline Android audiobook player built with Expo 57, React Native, and a local Kotlin/Media3 module.

- Read existing audio folders, including subfolders, with Android's folder picker. Optionally discover indexed device audio. A folder found both ways is listed once.
- Remove folders or books from the library list with the pencil button. Their files stay on the phone and keep their positions, rescans leave them out, and the same view shows them again.
- Add a book from a ZIP archive: open it with EVB Folder Player from Telegram, a browser download, or a file manager, or share it to the app. It is unpacked into a new folder inside your audiobook folder, including Windows archives with Cyrillic names, and appears in the library. The archive is deleted only when the app that shared it allows that.
- Browse folders or books with natural filename ordering. Existing files are never moved, renamed, or deleted.
- Read every chapter's name in full. File numbers that repeat the chapter number are dropped, and a name shared with neighboring files, such as `The Adventures of Sherlock Holmes` in `041 - The Adventures of Sherlock Holmes - The Adventure of the Noble Bachelor`, becomes a heading in the chapter list and a line above the story's name in the player.
- Keep independent listening positions for each folder. Resume the current book from the library or headphones.
- Save durable progress every five seconds during playback and immediately on pause. Retain 400 history entries, checkpoints before jumps, bookmarks, and undo.
- Open straight into the current book. The player keeps the chapter time and progress bar in place while the audio opens. Tap Play once to start and again to pause, even before the first sound.
- Switch directly between Listen, Chapters and Car. Car mode offers a large play/pause, separate ±20-second controls, optional screen wake lock, and portrait/landscape layouts. Car mode covers the player, so the chapter list keeps its place. It stays on until you leave it, even after Android closes the idle app.
- Ignore headset next/previous commands while allowing automatic progression to the next chapter.
- Pause, resume, and jump 20 seconds back or forward from the lock screen or the media notification. These jumps are checkpoints that Undo can revert, like the app's own. On OPPO, OnePlus and realme phones, enable Music playback under Live Alerts in Settings if the lock screen has no player. This tip appears in Library after you play a book.
- Boost quiet recordings by up to 12 dB above Android's maximum volume. Loud peaks are compressed instead of clipped, and the setting applies to every book until changed.
- Switch between light, dark, or system theme. The choice survives restarts.
- Large playback targets include a 96 dp play button in portrait and a car control that grows with the available space.
- Adjust speed or set a sleep timer. No account, server, advertising, or analytics.

## Install

Download an APK from [GitHub Releases](https://github.com/evb0110/evb-folder-player/releases). Choose `EVB-Folder-Player-<version>-arm64-v8a.apk` for most phones, or `EVB-Folder-Player-<version>-armeabi-v7a.apk` for older 32-bit phones. Allow your browser or file manager to install apps when Android asks.

Each release also has `SHA256SUMS`. Check a download with `shasum -a 256 -c SHA256SUMS --ignore-missing` on macOS or `sha256sum -c SHA256SUMS --ignore-missing` on Linux.

F-Droid: [com.evb.folderplayer](https://f-droid.org/packages/com.evb.folderplayer/). F-Droid builds each tagged release from source and ships the same signed APK, usually a few days after GitHub.

[Obtainium](https://github.com/ImranR98/Obtainium) can check for updates from the GitHub Releases URL above. Select the APK for your phone's architecture. Install updates over the existing app to keep your library and listening history.

### App updates

Open **Library → Settings → App updates** and tap **Check for updates**. Turn on **Check automatically** to get an **Update** button beside Listen, Chapters and Car when a new version is available. Checks are off by default. Enabling them checks GitHub immediately, on cold starts and when returning to the app after a day. Checks never hold up the player.

Pause playback and tap **Update now**. The app downloads the matching APK, verifies it and opens Android’s confirmation. Confirm **Update**. The first time, Android may ask you to allow EVB Folder Player to install apps. After allowing it, return and tap **Install update**. The direct GitHub download bypasses F-Droid’s checks. You can keep updating through F-Droid instead.

You can keep listening, finish a scan or import, switch apps or close Settings during a download. In those cases, return when ready and tap **Install update**. A restart alone never opens the installer. **Later** hides the player suggestion for this session. **Skip this version** hides it until the next release. A manual check still shows skipped releases.

**Updating from 0.5.0 or 0.5.1** uses the same Library settings. Tap **Check for updates**, then **Download** and **Install update**. Your existing automatic check preference carries over.

Only optional updates need network access. The updater checks the SHA-256 digest from GitHub, installed and downloaded signers against the release certificate, application ID, CPU architecture, version name and increasing Android version code. It confirms that GitHub still offers the same release before opening the installer. No library data is sent. See the [privacy policy](PRIVACY.md).

## Development

```sh
npm ci
npm run web          # dev server
npm run check        # typecheck, ESLint, Prettier, unit tests
npm run format       # apply Prettier and ESLint fixes
npm run export:web   # static web preview in dist/web
npm run preview:web  # serve dist/web on 127.0.0.1:8098 (PORT overrides)
```

The web build is a UI preview with a real, bundled spoken sample. Device-folder access and native background playback require the Android app. Expo Go cannot load the custom Kotlin module.

## Build the standalone APK

Install JDK 21 and Android SDK 36. Set `FOLDER_PLAYER_JAVA_HOME` and `ANDROID_HOME` if they differ from this Mac's defaults, then:

```sh
npm run build:android
```

This is a quick local build, not the reproducible release path. The script uses Expo prebuild and builds separate ARM64 and 32-bit ARM releases with bundled JavaScript. It writes `dist/android/EVB-Folder-Player-<version>-arm64-v8a.apk`, `dist/android/EVB-Folder-Player-<version>-armeabi-v7a.apk`, and `dist/android/SHA256SUMS`. No Metro server or Expo account is required to run the APK.

Before the first build, create the private signing key in ignored `.credentials/` with `JAVA_HOME=<jdk> node scripts/create-signing.mjs`. The build script refuses to run without it. Keep this directory backed up securely. Updates must use the same application ID and signing key to retain installed data. Do not uninstall to upgrade:

```sh
VERSION=$(node -p 'require("./app.json").expo.version')
adb -s DEVICE_SERIAL install -r "dist/android/EVB-Folder-Player-$VERSION-arm64-v8a.apk"
```

The app's package is `com.evb.folderplayer`, separate from Music Folder Player.

Published APKs are built by F-Droid on Linux, then signed on the Mac with the same developer key. F-Droid verifies its rebuild against the signed arm64 APK before distributing it. GitHub and F-Droid updates keep the same application ID and signing identity.

```sh
FOLDER_PLAYER_CREDENTIALS_DIR=/path/to/existing/.credentials npm run release:android -- HEAD dist/android/release
```

The command builds both ABIs and a repeat arm64 build concurrently, checks determinism, signs on the Mac and runs F-Droid Binaries verification. The Linux build host defaults to `bgk`; set `FOLDER_PLAYER_BUILD_HOST` to override it. `FOLDER_PLAYER_BUILD_CONCURRENCY` defaults to 2. Only the pinned build image is retained between runs; each build uses a fresh container and private build state. See the [release checklist](docs/release.md) for verification, tagging and publishing.

## Native checks

Use a task-owned Android emulator or an explicitly selected device:

```sh
cd android
ANDROID_SERIAL=emulator-5574 ./gradlew :folder-audio:testDebugUnitTest :folder-audio:connectedDebugAndroidTest --no-daemon --max-workers=4 -Dorg.gradle.java.home="$JAVA_HOME" -PreactNativeArchitectures=arm64-v8a
```

Instrumentation exercises actual Media3 playback, SQLite reopen, rescan preservation, seek/undo, service recreation, missing-file preservation, media-button suppression, automatic chapter progression, lock-screen jumps through the platform media session, and volume boost measured at the audio output. The test APK has separate application storage; only it declares `RECORD_AUDIO`, for the visualizer that measures the boost.

When another automation client already owns Android's accessibility session, pre-grant the visualizer permission to the installed test package with `adb -s SERIAL shell pm grant com.evb.folderaudio.test android.permission.RECORD_AUDIO`. The test uses the existing grant and runs the same audio measurements.

The gain test uses a quieter copy of the same sample narration so a +12 dB gain fits below full scale. Recreate the test-only fixture from the repository root with `ffmpeg -i assets/sample/chapter-01.wav -t 16 -af volume=0.125 -sample_fmt s16 -c:a flac -bitexact modules/folder-audio/android/src/fixtures/quiet.flac`.

## Implementation

`modules/folder-audio` owns the Android player, media session, folder discovery, and SQLite state. React screens only issue commands and observe state. The service can run and persist progress without JavaScript. Checkpoints are committed before discontinuities. Restoration validates the resulting seek before replacing the previous saved position. Library refreshes retain listening history even when files disappear.

The media session's button preferences put 20-second jumps beside play/pause. Android 13 and newer show them on the lock screen from the platform session's custom actions; older versions take them from the media notification. ColorOS can hand the lock-screen player to Live Alerts instead; while its Music playback service is off, no app's player appears there, and apps can neither read nor change that switch, so OPPO, OnePlus and realme phones get a one-time tip after playback first starts. Jumps and seeks from these controls take the same path as the app's buttons. Volume boost attaches Android's `LoudnessEnhancer` to ExoPlayer's audio session only while a boost is set, and follows the session when ExoPlayer assigns it.

Opened ZIP archives go to `ImportActivity`, which asks once for a writable library folder, then to `ImportService`, a foreground service that streams the archive through `ZipReader` without a seekable copy. `ArchiveImporter` writes into a hidden `.evb-import-*` folder and renames it into place only after every file is verified, so failed or cancelled imports leave nothing behind. Names without the ZIP UTF-8 flag are decoded as UTF-8 when valid, otherwise as DOS code page 866 or 437. The JVM tests in `ArchiveImporterTest` cover these cases.

A sudden process kill can lose a few seconds since the last periodic checkpoint. Android Force stop intentionally prevents background execution until reopening the app. Physical headset mapping, long-idle behavior under the phone's power manager, and codec/seek behavior on the user's files still require real-device acceptance.

The app is currently Android-focused. No iOS native implementation or equalizer is included. History export/cloud backup and tracking files after manual moves are future work. Deleting app data/uninstalling deletes the local journal.

## Design references

- [Audible car mode](https://help.audible.com/s/article/listen-in-the-car?language=en_US), simplified large controls.
- [Android Media3 background playback](https://developer.android.com/media/media3/session/background-playback).
- [Expo local native modules](https://docs.expo.dev/modules/get-started/).

The sample recordings use original text and the Mac's synthesized speech. All application icons and cover illustrations are generated from source, with no downloaded cover art. Google Fonts packages retain their upstream licenses.
