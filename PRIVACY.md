# EVB Folder Player privacy policy

Date: 28 December 2026

EVB Folder Player is an offline Android audiobook player. Listening, browsing, scanning and importing work without an internet connection. There are no accounts, ads, analytics or tracking.

Your library index, folder access grants, listening positions, history, bookmarks, and settings stay on your device in app storage. Audio is read from the folders you choose or from indexed device audio. Your existing audio files are never moved, renamed, modified, or deleted.

When you open or share a ZIP archive with the app, it unpacks the archive into a new folder inside the folder you chose for imports, without replacing any existing folder. The archive is read on the device and never uploaded. The app deletes the archive afterwards only when the app that shared it grants permission to do so.

## Optional updates

Automatic checks are off by default. If you enable them, the app checks when you turn them on, when it starts and when you return after a day. Checking manually or confirming an installation also contacts GitHub over HTTPS for public release information. Only tapping **Update now** or **Download** requests an APK for the installed architecture from GitHub and its release file servers. GitHub receives ordinary connection details including your IP address, the requested release path and the network client’s user agent. See [GitHub’s privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The app sends no library, listening history, account information or device identifier.

The download stays in the app’s private cache. The app verifies the release digest, package identity, version and signer before passing the APK to Android for your approval. This direct update path bypasses F-Droid’s checks. You can continue using F-Droid and leave in-app updates off.

## Android permissions

- `INTERNET` is for optional update checks and downloads.
- `REQUEST_INSTALL_PACKAGES` lets the app open the system installer for its own verified APK when you tap **Update now** or **Install update**.
- `POST_NOTIFICATIONS` lets Android show download progress and results. You can decline and follow progress in Settings.
- `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_MEDIA_PLAYBACK` keep playback running in the background with a media notification.
- `FOREGROUND_SERVICE_DATA_SYNC` keeps archive imports and update downloads running after you leave the app.
- `WAKE_LOCK` keeps playback running while the screen is off.
- `READ_MEDIA_AUDIO` lets you scan indexed audio on Android 13 and newer. `READ_EXTERNAL_STORAGE` serves the same purpose on older Android versions. You can instead select individual folders using Android's folder picker.

Clear EVB Folder Player's storage in Android settings or uninstall it to delete its local data. This does not delete your original audio files.

For privacy questions, open an issue at [GitHub Issues](https://github.com/evb0110/evb-folder-player/issues). Anything you choose to post there is handled by GitHub and may be public; avoid sharing private listening history or personal information.
