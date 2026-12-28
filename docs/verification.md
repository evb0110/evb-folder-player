# Verification, 27 September 2026

The release is an ARM64 standalone APK for Android 7 or newer, built with Expo 57 and signed with the private project key. The emulator ran Android 16/API 36. Detailed local receipts are retained under `.devkit/evidence/`. Release builds now go to `dist/android/`.

## Automated checks

- TypeScript check and Expo dependency compatibility check passed.
- Three TypeScript tests passed: filename ordering, folder hierarchy, and timestamp/progress boundaries.
- One native ordering test passed.
- Seven Android instrumentation tests passed with real ExoPlayer and SQLite: persistence and rescan, seek/undo and service recreation, ignored headset next with natural chapter advance, missing-file preservation, cold media-session resume, bookmarking before playback restoration, and one-tap replay after completion.
- APK signing verification passed. The production APK bundles JavaScript and works with Metro stopped.

## Interaction checks

The native fixture contains two folders, Book 2 and Book 10, with original spoken WAV files numbered 01, 02, and 10. The Android folder picker imported the tree and retained access across updates. The library and chapters use numeric ordering. A rescan retained both books and the listening position.

In-place signed APK updates preserved the library, permission grants, current book, and position. Dark theme survived force-stop/reopen and an APK update. The UI's forward control moved 0:19 to 0:39; Undo restored 0:19. A locked-screen media play command resumed the selected book, and a next command kept the same chapter. These are synthetic Android media commands, not physical headphone gestures.

The web preview was checked in Chrome at 390×844, compact portrait 320×568, and landscape 844×390. Both themes, history, real sample playback, saved position, and car controls were inspected. The final shared preview serves the exported app through a managed, expiring Tailnet lease.

## Remaining device acceptance

Connect the user's phone, install the APK alongside Music Folder Player, grant access to an audiobook folder, and check its real formats. Verify single/double headset clicks, calls/audio focus, locked-screen pause/resume, and long idle periods under that phone's battery manager. No physical phone or headset was connected during this initial build.

A sudden process kill can lose a few seconds since the last periodic checkpoint. Android force-stop blocks background resumption until the app is reopened. Uninstalling or clearing storage deletes the journal; updates must use the retained signing key.

# Archive import, 8 October 2026

Version 0.3.2 adds ZIP import. The JVM suite `ArchiveImporterTest` has 17 tests: code page tables against the JDK's IBM437 and IBM866, Windows Cyrillic and Western names, the Info-ZIP Unicode path field, stored and deflated entries with data descriptors, OS clutter, name collisions, storage without document moves, unsafe paths, archives without audio, non-ZIP files, damaged and truncated data, password protection, insufficient space, excessive expansion, cancellation, and abandoned temporary folders. Removing the unsafe-path check fails exactly its test. The seven instrumentation tests still pass.

A task-owned Android 16 (API 36) emulator ran the signed arm64 release build. 0.3.1 was installed first, with a read-only `Audiobooks` library folder, then updated in place:

- Opening a Windows-made archive (DOS 866 names) from Downloads resolved to the app's import activity. The one-time dialog opened the picker at the existing library folder. The book appeared as `Тестовая книга` with three chapters; `Thumbs.db` was skipped, the existing book was untouched, and the first chapter played.
- An archive with two top-level folders became one folder named after the archive. A second import of an existing name became `Two parts (2)`.
- With a write grant, the archive was deleted after import. With a read-only grant from Downloads, the banner kept it and its Open Downloads button opened the system Downloads view.
- An archive without audio failed with a message and left no folder. Cancelling a 597 MB import removed its hidden folder.
- Sharing an archive to the app imported it. A fresh install with no library opened the picker in `Audiobooks`; the chosen folder joined the library.

Android only offers a deletion confirmation for audio, video and image items, so the app cannot delete a ZIP that Telegram or a browser shared read-only. Telegram itself was not installed on the emulator; its "Open with" uses the same read-only path tested here.

# Volume boost and lock-screen controls, 9 October 2026

Version 0.3.3 adds a volume boost of up to 12 dB and 20-second jumps on the lock screen and in the media notification. `npm run check`, the 18 JVM tests and all nine instrumentation tests pass on task-owned Android 16 (API 36) and Android 11 (API 30) emulators.

- `volumeBoostRaisesOutputAboveSystemVolumeAndPersists` measures the player's audio session with a visualizer. The same passage peaked at −47.8 dB RMS without boost and −35.8 dB with +12 dB on both Android versions. With the gain forced to zero the test fails (−47.81 to −47.83 dB). The boost survives service recreation, and Off detaches the effect.
- `lockScreenJumpsTwentySecondsEvenWhenTheServiceStartedEmpty` starts the service before a book is loaded, then reads the platform media session that the lock screen uses: seeking and both jump actions must be present, and each jump must move the position 20 seconds and save a "Before jump" checkpoint. With the previous connection code, which granted controllers only the commands an empty player had, the test fails on both Android versions: no seeking or jump actions ever reach the platform session.

A local signed arm64 release build was installed over the published 0.3.2 APK on the Android 16 emulator. On 0.3.2 the platform session offered no custom actions and no seeking; the lock screen showed only play/pause. After the in-place update the library and position remained. Boost +6 dB attached an enabled Loudness Enhancer to the app's playing track in the AudioFlinger dump. The lock screen showed back and forward buttons and a seek bar; with the screen locked, pause held the position at 22.66 s, forward moved it to 42.66 s and back to 22.66 s. Both jumps appeared in History as "Before jump", and Undo was enabled. On Android 11 the lock screen takes the same buttons from the notification: pause at 25.95 s, forward to 46.01 s, back to 26.01 s.

Not yet checked on a physical phone: how loud +12 dB is through real speakers and headphones, vendor audio effects that might also process the session, and lock screens of manufacturer skins.

# Lock-screen controls on ColorOS, 9 October 2026

The owner's OPPO PHY110 (ColorOS 16, Android 16, Chinese build) showed no player on the lock screen with 0.3.3, although the app's platform media session was active with seeking and both 20-second custom actions, and its MediaStyle notification was public with all three buttons. Chrome playing an audio file showed no lock-screen player either. SystemUI's `OplusMediaSeedlingController` reported `mediaControllerSetting: false` and no media clients: ColorOS routed lock-screen media through Live Alerts, whose Music playback service was off. That switch is readable and writable only by system apps.

Turning on Settings › Notifications & Quick Settings › Live Alerts › Music playback (alert styles Lock screen and Status bar) made SystemUI bind to media sessions. The lock screen then showed the book's title, position bar, the app's back and forward icons and play/pause. With the phone locked, pause held the position at 1:34.2, back moved it to 1:14.4 and forward to 1:34.4.

Version 0.3.4 adds a one-time tip for OPPO, OnePlus and realme phones. `npm run check` passes, including the manufacturer test. A local signed arm64 build installed over 0.3.3 on the phone kept the library and position. The tip stayed hidden until playback started, then appeared above the player; the lock-screen player kept working.

# Duplicate books and removing folders, 9 October 2026

The owner's phone listed 120 books, with `Audiobooks/A Tale of Two Cities`, `Audiobooks/Bleak House` and others twice under the same path. The app held one folder grant, `primary:Audiobooks`, and the library also had Scan device audio's books: MediaStore indexed 84 audio folders, 37 of them under `Audiobooks`. Books are keyed by how they were found, a tree document URI or `device:<relative path>`, so each folder under `Audiobooks` was stored once per source.

The library now lists one book per storage folder. A tree document on `com.android.externalstorage.documents` and a device-scan path both resolve to a volume and path such as `primary:Audiobooks/Bleak House`; the copy with the latest saved position stays, otherwise the chosen folder's. Hidden copies keep their rows, positions and history, and playback looks books up by ID, so history restores still work. Removing a folder or book from the list stores its path in the app's key-value table; rescans keep it hidden and the edit view shows it again.

On a fresh Android 16 emulator, the published 0.3.3 with `Audiobooks` chosen and device audio scanned listed 8 books, three of them twice. Five seconds of playback on the second Bleak House copy saved 0:03. A local build of this change installed over it listed 5 books, with Bleak House once at Chapter 1 of 2 · 0:03. Removing `Music` in Folders view left `Music2`; removing A Tale of Two Cities in Books view left 3 books. Both stayed hidden after Rescan and a force-stop and relaunch, with the position intact and no crash. Show again restored `Music`. `npm run check` passes, including tests built on the owner's document IDs.

The published v0.3.4 APKs were built from 333c4eb. Original, repeat and F-Droid Binaries arm64 builds were byte-identical, F-Droid compared its rebuild with the signed APK successfully and accepted signer `beac197d…feec`, and the downloaded release assets pass `SHA256SUMS`. Installed over 0.3.3 on the emulator with the duplicated library, the official arm64 APK listed 5 books instead of 8, kept Bleak House at 0:04, kept a removed folder hidden after Rescan, and played on from that position with no crash. The owner's phone was disconnected before the official build; the owner installs it.

# Full chapter names, 22 October 2026

The owner's 125-file Sherlock Holmes collection names its files `041 - The Adventures of Sherlock Holmes - The Adventure of the Noble Bachelor`. Version 0.3.4 cut that to "…The Adventure of the Nobl…" on the Listen screen, in car mode and in the chapter list, so the story's name could not be read anywhere. Version 0.3.5 parses each book's track names (`src/player/chapters.ts`): a leading file number is dropped only when the numbers count the chapters, and leading parts shared with a neighboring file become the chapter's part. `npm run check` passes, including `tests/chapters.test.ts` (omnibus parts, years and disc numbers kept, a part equal to the book name, hyphenated words, en and em dashes).

A task-owned Android 16 (API 36) emulator had the published 0.3.4 arm64 APK with a 21-file fixture named like the owner's (`013 - The Adventures of Sherlock Holmes - The Adventure of the Noble Bachelor.wav` and so on), found by Scan device audio, paused at 0:15 in chapter 13. The official 0.3.5 arm64 APK installed over it kept the library and the position. The Listen screen showed the book, `The Adventures of Sherlock Holmes` and `The Adventure of the Noble Bachelor` in full; the chapter list showed the story names under sticky `The Adventures of Sherlock Holmes` and `The Memoirs of Sherlock Holmes` headings; car mode, the mini player and History showed the story's name. The first 0.3.5 build placed the sticky heading only after the list was first touched, because Android does not move sticky headers for the scroll to `initialScrollIndex`; the release build passes the same offset as `contentOffset`, and the heading is in place when the list opens mid-collection and at the end of the list. The last chapter played to its end with no crash.

BGK could not build this release: its uplink was on Wi-Fi, where IPv4 transfers from gitlab.com stalled every time (IPv6 and other IPv4 hosts worked), and the build containers have only IPv4. The default Docker bridge `docker0` had also disappeared that morning; it was recreated with its original address and the MongoDB container's interface reattached, without restarting Docker. The release was built on the OVH VPS with `FOLDER_PLAYER_BUILD_HOST=vps-420c0bae.vps.ovh.net`, after the release script stopped requiring `/home/evb`.

# Resuming at an older position, 10 November 2026

The owner reported two resumes on 0.3.5. After pausing on the phone and later pressing play on the headphones, playback started a couple of minutes before the pause. After a long pause, another resume started at the right place, then jumped back and resumed again.

The service saved nothing while it held an error, and every failure set one: a file that could not be read, a resume that missed its saved position, or a failed command such as opening a removed folder. The app and headset clicks reloaded the last saved position after an error. The lock screen, the notification and Bluetooth play keys went to Media3, which prepared the failed player and played on where it stopped, with the error still set. From then on no position was saved. The next reload, from a headset click or after Android ended the paused service, went back to the last saved position, minutes earlier. Both reports fit this: the first resume continued unsaved, and the jump back was that reload.

Version 0.3.6 sends every play request through one path: a failed or empty player reloads the last saved position, a stopped one is prepared, and only then does it play. Failed commands show their message without stopping saves.

Two instrumentation tests reproduce the reports on a task-owned Android 16 (API 36) emulator. `failedCommandKeepsSavingProgress` opens a removed folder while a book plays; on 0.3.5 the book kept playing and the saved position stayed at 0:12. `playAfterAPlaybackFailureResumesTheSavedPositionAndKeepsSaving` starts with a missing file, restores it, presses play on the platform media session as the lock screen does, then sends a headset click; on 0.3.5 playback ran with the read error still set and the saved position stayed at 0:12. With the change, both pass, and all 11 instrumentation tests and the JVM tests pass. One full run failed `volumeBoostRaisesOutputAboveSystemVolumeAndPersists` when the emulator's Visualizer reported the wrong state; the run before it and two complete runs after it passed.

The published v0.3.6 APKs were built on BGK from 5aee4f5. Original, repeat and F-Droid Binaries arm64 builds were byte-identical, F-Droid compared its rebuild with the signed APK successfully and accepted signer `beac197d…feec`, and the downloaded release assets pass `SHA256SUMS`. On the emulator, the published 0.3.5 arm64 APK played a device-scanned `Audiobooks/Resume Test` through the owner's sequence: pause with a headset click, the process killed, the file made unreadable, a headset click (read error), the file restored, a Bluetooth play key (`cmd media_session dispatch play`), 20 seconds of playback, pause, the process killed again, a headset click. On 0.3.5 the Bluetooth play resumed at 0:24 and played to 0:46, the saved position stayed at 0:24, and the last click resumed at 0:24. The official 0.3.6 APK installed over it kept the library and position. The same sequence saved 0:32 during playback and 0:35 on pause, and the last click resumed at 0:35, with no crash.

# MP3 resumes starting before the shown time, 13 November 2026

On 0.3.6 the owner again heard a resume after a pause start earlier than where they had stopped. The saved position was not the problem this time: the audio did not start where the player said it was.

In a variable-bitrate MP3, Media3 1.11.1 (and 1.12.0-beta01, which has the same MP3 code) seeks through the file's Xing table. The table has 100 entries, one per percent of the duration, and each stores a byte offset rounded to 1/256 of the file. Media3 interpolates between entries, starts reading at the resulting byte, and stamps that frame with the time it was asked for. The position shown and saved stays correct while the voice comes from elsewhere. The error is up to about 1/256 of the file's duration: seconds in a one-hour file, minutes in a long single-file audiobook. Any resume that reloads the file seeks this way, for example after Android closes the paused app, and so does every jump and scrub. A resume that only continues a paused player does not seek.

On the emulator, real Media3 read one of the owner's files, a 54-minute VBR MP3 from yt-dlp, at 22 targets. A resume at 48:27 played from 48:11, 16 s early. Across the file the audio started between 4.9 s late and 16 s early, mostly early.

Version 0.3.7 wraps Media3's MP3 extractor (`ExactMp3Seeking.kt`). When a variable-bitrate MP3 is first opened, a single pass over its frame headers records where every eighth frame starts. Seeks use that index, and the extractor's timestamps after a seek move to the real time of the frame it starts at. Constant-bitrate files, including those with an Info header, keep Media3's seeking, which is already exact. The index is built once per file per process; other formats are unchanged.

`ExactMp3SeekingTest` reads `coarse-vbr.mp3`, 20 s of variable-bitrate audio whose Xing table spreads time evenly over its bytes, as a 1/256 table does across a long file. It compares the frame each seek plays with the frame's time from a sequential read. Stock Media3 reports 0:15 and plays from about 0:06. With the index, all six targets start at the frame holding the target and report its real time. `variableBitrateMp3ResumesWhereItsSavedPositionIs` resumes that file at 0:15 through the service, as a headset click does after the app was closed. With stock Media3 the remaining audio took 14.2 s. With the change it takes 5 s. The JVM tests and all 16 instrumentation tests pass on the task-owned Android 16 (API 36) emulator.

The published v0.3.7 APKs were built on BGK from 2157bdd. Original and repeat arm64 builds were byte-identical. The first run's Binaries step failed when BGK reset the SSH connection, so that step was repeated alone. Its rebuild was byte-identical to the original unsigned arm64 APK, F-Droid compared its rebuild with the signed APK successfully and accepted signer `beac197d…feec`, and the downloaded release assets pass `SHA256SUMS`. On the emulator, the owner's 54-minute MP3 was added as a device-scanned book saved at 48:27. The test played it from the app, paused, killed the process and resumed with a headset click. On the published 0.3.6 the click resumed at 48:30.7 by the player's clock, but the rest of the file took 332.3 s instead of 316.8 s and the clock ran to 54:02.9, past the file's 53:47.5. So the audio had started about 15.5 s early. The signed 0.3.7 APK installed over it kept the library. The same sequence resumed at 48:30.3, the rest took 316.8 s of the expected 317.2 s, and the clock ended at 53:47.5.

# Player modes and resume checkpoints, 19 December 2026

Version 0.4.0 uses the same Listen, Chapters and Car selector in all three views. Back from Car returns to the previous view. Car keeps the large controls and labels the screen wake switch. The compact landscape player gives speed, volume boost and sleep options the slider's space while a menu is open. The previous speed panel overlapped the transport buttons at 640 × 320. The web preview was checked at that size and at 320 × 568, including the three menus and both car layouts.

Three Android regressions were reproduced on the Samsung Galaxy A53 (SM-A5360, Android 16) with the playback code from 52aa68a. After a cold start, switching books and restoring history both lost the previous undo point. While opening another book the status could also show the old book with the new position. The new tests check the saved book and 12-second position, the selected chapter during loading and the unchanged durable point before playback is ready.

The library query now retrieves saved positions with one left join. Transport controls read live status without reloading the library, and backgrounding the app stops the React polling timer. In a synthetic 10,000-chapter book, looking up the last chapter with a valid saved index read one chapter ID instead of 10,000. A stale index still falls back to a scan by ID. This measures the number of ID reads. Device latency depends on the rest of the playback path.

The app passed its TypeScript, lint, formatting and 14 JS tests, plus 18 JVM tests. The landing passed five tests, type checking and a production build. At 375 × 812 the page had no horizontal overflow, deferred loading the demo until it was visible and kept a manual pause across scrolling. The gallery and desktop layout were also checked.

All 19 instrumentation tests passed twice on the Samsung. The original automation permission request conflicted with another accessibility client. A pre-grant to the test package avoids that session. The original speech peaked at −2.7 dBFS and measured only 3.71 dB of boost. The test now uses the same passage attenuated by 18 dB and waits for playback to advance after seeking before attaching the visualizer. The two runs measured 12.15 and 12.19 dB of gain for a +12 dB setting with the original minimum gain assertion. The test changes are outside the release tag. The release app has no microphone permission.

The signed arm64 APK installed over the published 0.3.7 on an Android 16 emulator. The sample book reopened paused at 0:05. Android Back from Car restored Chapters. Keep screen on retained its setting across mode changes. Forward moved 0:05 to 0:25, Undo restored 0:05 and the large play and pause control advanced to 0:07. Switching directly from Car to Listen kept that position.

On the Samsung, both signed APKs played the sample book. Android reported the expected primary ABI after each install. Updating from armeabi-v7a to arm64-v8a retained chapter one at 0:06. Choosing chapter two immediately after the update, pausing and pressing Undo in Car restored chapter one at 0:06. The back arrow returned to Chapters. Neither device logged a release app crash. Physical Bluetooth headset gestures, calls and overnight idle were outside these checks.

The published [v0.4.0](https://github.com/evb0110/evb-folder-player/releases/tag/v0.4.0) APKs were built on BGK from fe9a5db. The build uses a refreshed F-Droid image pin and fetches the pinned Gradle dispatcher revision explicitly in shallow images. SSH reset before the Binaries step, which ran separately using the same source and signed APK. The original, repeat and F-Droid Binaries arm64 builds had identical unsigned bytes. F-Droid verified the signed reference and accepted the existing signing certificate. Both APKs downloaded from GitHub matched the local signed files and passed SHA256SUMS.

# Android in-app updates, 20 December 2026

The updater in 1308f56 checks GitHub's stable release redirect, SHA256SUMS and the device-specific APK length. On the test network, GitHub's unauthenticated API returned HTTP 403 after the shared quota ran out. The public release URLs worked on that same network. The updater uses these URLs and checks the current release again before handing a verified download to Android.

The app passed type checking, lint, formatting, 14 JavaScript tests and 23 JVM tests. The landing passed five tests, type checking and a production build. All 21 Android instrumentation tests passed on the Galaxy A53 (SM-A5360, Android 16). These included selecting the matching ABI and rejecting wrong origins, ambiguous checksums and prerelease tags. The JVM cases included changed bytes of the same length, malformed byte ranges, mismatched signatures and version-code downgrades.

For an end-to-end upgrade on Android 16, a local Gradle override gave the release-signed test build the lower version 0.3.99 (10). The updater used the real public 0.4.0 (11) release. Automatic checks were off initially. A manual check offered the 28.7 MB arm64 APK, including after skipping that version and checking again. The download succeeded with notification permission denied. The app recovered the verified APK after a restart, blocked installation during playback, then opened Android's per-app installation settings after pausing. Cancelling Android's confirmation and trying again worked. The installed APK matched the published 0.4.0 SHA-256 and the sample reopened at 0:23.

Installing the signed 0.5.0 (12) arm64 APK over that 0.4.0 installation kept the sample at 0:23. A manual check reported that the app was up to date. After opting in and restarting, opening the library triggered the same result without another tap on Check for updates. On the Samsung, the signed armeabi-v7a APK played the sample to 0:04. The arm64-v8a APK installed over it, reopened at 0:04 and played to 0:09. Android reported the expected ABI for each installation. A manual check succeeded with automatic checks still off.

The original, repeat and F-Droid Binaries arm64 builds were byte-identical before signing. F-Droid reproduced the signed APK and verified signer `beac197d…feec`. Both [v0.5.0](https://github.com/evb0110/evb-folder-player/releases/tag/v0.5.0) downloads matched the signed files and SHA256SUMS. The public latest redirect, checksums and HEAD lengths matched the updater's inputs. For each APK, GitHub served the first MiB and the remainder as separate HTTP 206 responses with exact Content-Range headers. Reassembling them reproduced each signed APK. The on-device download completed too quickly to exercise a mid-transfer interruption.

| APK | SHA-256 |
| --- | --- |
| arm64-v8a | `be7d513443a000c9b987c5222b77b3894f0e51b28dcee354cbb0d5fb86115a0e` |
| armeabi-v7a | `9ff389f983e771c131adb664f90873d91d77791e6a28af5e6d5575706e61aff7` |

# Car mode after an idle restart, 25 December 2026

Car mode and Keep screen on were held only in React state, so they were lost whenever Android closed the idle app. On an Android 16 (API 36) emulator with the published 0.5.0, Car was on with the sample paused at 0:38. After the background process was killed, reopening the app showed Listen at 0:38. Version 0.5.1 stores both choices in the app database and waits for them before it opens the current book.

The signed 0.5.1 (13) arm64 APK installed over that 0.5.0 and kept the sample at 0:38. After `am kill` in the background, the app reopened in Car at 0:38 with Keep screen on still off. Three further rounds gave the same result. Leaving Car with Android Back, the Listen tab or the back arrow was also remembered after a kill. A recording of a cold start went from the splash screen to Car without showing Listen. The crash log had no entries for the app. TypeScript, lint, formatting and 14 JavaScript tests passed. The Android instrumentation tests were not rerun, and 0.5.1 was not tested on a physical phone.

The published [v0.5.1](https://github.com/evb0110/evb-folder-player/releases/tag/v0.5.1) APKs were built on BGK from 4719314. The original, repeat and F-Droid Binaries arm64 builds were byte-identical before signing, and F-Droid verified the signed APK. Both public downloads match SHA256SUMS, and the latest redirect and lengths match the updater's inputs.

| APK | SHA-256 |
| --- | --- |
| arm64-v8a | `3d39cead219036614ea7089b167c733d8a35051d356725f12164f6b8c032906d` |
| armeabi-v7a | `ceb05ddf6cebb1042a1c01ad50cb9fd8a11f252df2e3abb70e555567dcd08287` |

# Cold launch, playback and updates, 28 December 2026

The Android 16 ARM64 emulator used a 31-minute mono 44.1 kHz VBR MP3 made from the bundled spoken sample and imported with Android’s folder picker. With 0.5.1 a cold launch into Car briefly displayed an empty Library. Pressing Play and Pause dimmed the entire button. On a short chapter the spinner replaced the icon and the position bar lost its saved time while the player prepared. The regression test reproduced a 49,000 ms duration dropping to zero.

The signed 0.5.2 (14) APK installed over 0.5.1 and reopened in Car at 23:15 with Keep screen on and Undo available. The first app view already showed the title, progress and remaining time. After Android’s launch animation, all 48 recorded frames kept the progress bar, remaining time and button color through three Play/Pause pairs, including four 230 ms holds. Only the symbol changed on the button. Forward moved 23:22 to 23:42 and Undo restored 23:22. Listen reopened at 23:22, and a separate cold start with the short sample in light mode kept the timeline visible at 0:36. A fresh installation opened the empty Library with automatic checks off.

The app passed type checking, lint, formatting, 14 JavaScript tests, 23 JVM tests and 22 Android instrumentation tests. The cold resume test now keeps the saved duration and allows Pause before the first sample. Tests also reproduced and corrected installation being blocked after a failed load or the end of a book. The landing page passed five tests, type checking and a production build.

The audio path uses Media3 speech attributes, audio focus and pause on output disconnection. At normal speed with Boost off there is no app loudness effect. With a quiet FLAC passage, Android’s Visualizer measured a change from −6492 to −5293 millibels at +12 dB, a gain of 11.99 dB. Only the test package needed microphone permission. This measures the emulator audio session. The OPPO Find X7 Ultra, Galaxy Buds3 Pro and Bluetooth output were unavailable.

To test the next update before publication, a release-signed build of the changed app used the lower version code 12. Opting in surfaced the real 0.5.1 release in Car. Later, Skip this version and a manual check worked. During playback the offer allowed a download only. Leaving Settings during the transfer kept the installer closed. With the app idle and installation permitted, Update now downloaded and verified the APK and opened Android’s confirmation. The installed 0.5.1 matched its public SHA-256 and retained the sample at 0:35.

On the signed public 0.5.1 build, Library → Settings → Check for updates offered 0.5.2. Download worked with notifications denied. Install update opened Android’s per-app installation permission. After allowing the source, returning and tapping Install update again, Android asked for confirmation. The installed APK matched the signed ARM64 release byte for byte. The imported folder reopened paused at 23:34. History, the 23:14 bookmark, Dark theme and the automatic-check preference survived. Restoring that bookmark, playing and pausing advanced to 23:15. A cold launch reopened in Car there. The ARM64 emulator logged no app crash.

[GitHub Actions](https://github.com/evb0110/evb-folder-player/actions/runs/52306515256) built the [v0.5.2 release](https://github.com/evb0110/evb-folder-player/releases/tag/v0.5.2) from 38dab4b. The original, repeat and [F-Droid Binaries](https://github.com/evb0110/evb-folder-player/actions/runs/52306520046) ARM64 builds produced identical unsigned bytes. The verifier accepted the signed reference and the existing certificate. The Mac signed both architectures. The GitHub latest redirect, checksums, lengths, two-part range downloads and all three production website downloads matched the release.

The 32-bit APK passed build, scan, signer and package checks. Its 16 native libraries were byte-identical to those in 0.5.1 and had the expected 32-bit ARM architecture. An Android 11 x86 emulator with ARM translation could not start the previous public 32-bit build because the native loader searched the x86 directory. Runtime playback on 32-bit ARM remains untested for this release.

| APK | SHA-256 |
| --- | --- |
| arm64-v8a | `c5f4021dc1d52ae7432176b3c6159e99077602fef0ef0f76a76ab29e4820aff5` |
| armeabi-v7a | `678d024f61247ec2f06e8e395b0dfc3a5d8b89a23f9f9674d60fe578f693985e` |
