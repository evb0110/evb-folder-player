# Store submissions

| Store | Status | Account needed | Where |
| --- | --- | --- | --- |
| GitHub Releases | Published, [v0.5.1](https://github.com/evb0110/evb-folder-player/releases/tag/v0.5.1) | none | <https://github.com/evb0110/evb-folder-player/releases> |
| IzzyOnDroid | Not submitted; current AI policy conflicts with generated app code | Codeberg | <https://izzyondroid.org/docs/general/AppInclusionPolicy/#ai-policy> |
| F-Droid | Published since October 16, 2026; new tags are added by F-Droid's update bot | none for updates | <https://f-droid.org/packages/com.evb.folderplayer/> |

Both stores read the code, store texts and screenshots from this GitHub repository, so no GitLab or Codeberg mirror of the code is needed. The accounts are only for filing the requests. IzzyOnDroid downloads the signed APK from GitHub Releases. F-Droid rebuilds the tagged source, verifies it against the upstream APK, and publishes the APK with the developer's signature.

## IzzyOnDroid

The current [AI policy](https://izzyondroid.org/docs/general/AppInclusionPolicy/#ai-policy), checked on October 4, 2026, says app code should be free of LLM-generated output and that vibe-coded apps will be rejected. This conflicts with the app's extensive AI-assisted implementation. The draft below is retained for a fully disclosed request if the maintainers permit one; do not claim policy compliance or reduce the assistance disclosure to obtain inclusion.

1. Create a Codeberg account at <https://codeberg.org/user/sign_up> and confirm the email.
2. Open <https://codeberg.org/IzzyOnDroid/repodata/issues/new/choose> and choose **App Inclusion Request**.
3. Fill in the form:

- **Title:** `[AppRequest] EVB Folder Player`
- **Guidelines:** confirm only statements that are true. Do not tick that the app follows the inclusion policy while the AI-policy conflict above remains unresolved. The other statements concern developer authorship, whether the app is already listed, and the Fastlane folder.
- **Link to the source code:** `https://github.com/evb0110/evb-folder-player`
- **Link to app in another app store:** leave empty, or add the F-Droid page once it exists.
- **License used:** `MIT`
- **Categories:** `Multimedia`, `Reading`
- **Summary:** `Offline audiobook player for audio folders already on your phone, with saved progress, history, bookmarks and large car-mode controls.`
- **Description:**

  ```text
  EVB Folder Player plays audiobooks from folders on the device. Pick a folder with Android's folder picker, including subfolders, or scan indexed device audio. Files are never moved, renamed, modified or deleted.

  Each folder keeps its own listening position. Progress is saved during playback and on pause, with history, bookmarks, checkpoints before jumps and undo. It has chapter lists with natural filename ordering, playback speed, a volume boost of up to 12 dB, a sleep timer, a large car mode, light and dark themes, and background playback with play/pause and 20-second jumps on the lock screen and in the notification. Headset next/previous presses are ignored so a book cannot skip chapters by accident.

  No accounts, ads, analytics or tracking. Network access is for optional GitHub updates. Automatic checks are off by default.

  Releases on GitHub carry two APKs: EVB-Folder-Player-<version>-arm64-v8a.apk and EVB-Folder-Player-<version>-armeabi-v7a.apk (same versionCode and signing key). Please track whichever ABI you prefer. For 0.5.1, arm64-v8a is 28.7 MB (28,701,693 bytes) and armeabi-v7a is 23.5 MB (23,524,381 bytes).
  ```

- **Build instructions:**

  ```text
  Published APKs use scripts/build-release-android.sh <tag-or-commit>, which runs the repository's F-Droid recipe in the buildserver-trixie Linux container on BGK. Each architecture is built in a fresh container. scripts/sign-release-android.mjs signs the unsigned outputs on macOS with the existing developer key. Credentials never leave the Mac. See docs/release.md for the complete flow. scripts/build-android.sh remains available for quick local builds.
  ```

- **Assistance Level:** `Dominant – Most code or content was "AI"-generated`. Change this if it doesn't match how you see it.
- **"AI" Tool(s):** `Claude Code (Claude Opus), OpenAI Codex (GPT)`
- **What did the tools help with:** `Implementation, tests, UI design, build configuration, store metadata and documentation, written to my specification. I have installed and used the release on my phone.`
- **AI Accountability:** tick only what is true. The form asks whether the human developer reviewed and edited all generated outputs and manually verified all changes. Installing and using the release on a phone does not by itself establish either claim; leave these optional boxes unchecked unless the developer confirms them.
- **Further Notices:** `Signing certificate SHA-256: beac197d53b5f35d548f8e3b4050a306b30d233cd235830e2d92b1f62183feec. The APK has no dependency-info signing block. F-Droid inclusion request: https://gitlab.com/fdroid/fdroiddata/-/merge_requests/51066.`

4. Submit, then watch the issue for questions. Codeberg emails you when someone replies.

## F-Droid

On 20 December 2026 the F-Droid package API listed 0.3.7 (10) as the suggested version. On 25 December GitHub has 0.5.1 (13). The signed arm64 APK passed local F-Droid Binaries verification. The update bot handles new tags automatically.

### Original submission history

The inclusion request is [merge request !51066](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/51066), from the public [personal fork](https://gitlab.com/7149553/fdroiddata) branch `com.evb.folderplayer`. Continue changes and reviewer replies in this request; do not open a duplicate. The submitted metadata uses `AutoUpdateMode: Version`; the tag filter remains in `UpdateCheckMode`. GitLab's schema rejects `Version v%v`, even though the earlier lint check accepted it.

Reviewer linsui asked for Node from Debian, so the recipe installs `nodejs` and `npm` from trixie (20.19.2 and 9.2.0) instead of the nodejs.org tarball; the reply is [note 3951933468](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/51066#note_3951933468). All nine jobs passed in the [merge-request pipeline](https://gitlab.com/7149553/fdroiddata/-/pipelines/2911367783) for metadata commit `063b93a3a21f040ddcffb95847c4343ab895f142`, checked on October 5, 2026. The hosted build used Debian's nodejs, reproduced the signed upstream APK and verified its signer; APK scanning passed. The Reports tab has two minor audio-storage permission notices and nine informational entries, explained in the request. Acceptance and publication still require F-Droid maintainer review.

On October 13, 2026, community commenter seekme-seekyou asked for signed APKs in GitHub Releases ([note 4006394607](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/51066#note_4006394607)). On October 14, the existing reply ([note 4006917013](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/51066#note_4006917013)) was edited in the signed-in Chrome session to use direct GitHub links and normal paragraph spacing. The saved text was confirmed through `discussions.json`.

Release checks on October 14 found both ABI APKs and `SHA256SUMS` on all six tags, v0.2.0 and v0.3.0 through v0.3.4. v0.2.0 uses `folder-player-0.2.0-<ABI>.apk`; later tags use `EVB-Folder-Player-<version>-<ABI>.apk`. The v0.3.1 and v0.3.4 arm64 APKs passed `apksigner` verification with signer SHA-256 `beac197d53b5f35d548f8e3b4050a306b30d233cd235830e2d92b1f62183feec` and matched their release checksums.

Reviewer linsui said the MR is mostly ready and queued for testing, and asked for new releases to be added ([note 4007110419](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/51066#note_4007110419)). On October 14, fork commit [2b2def4483f5d99fccb2d80fe0da349fb096b574](https://gitlab.com/7149553/fdroiddata/-/commit/2b2def4483f5d99fccb2d80fe0da349fb096b574) replaced the single build and current version with 0.3.4 / versionCode 7 / source commit `333c4eb5a7c0aa19715d5e0b3492d22e070bf45e`. Comparison against `4191dcc9c28c8d75a8bd734b126f088bd9683635` confirmed exactly five changed lines. The fork recipe preserves the reviewer's removal of the redundant JDK install and MaintainerNotes. The MR checklist requires replacing older builds before merge. The new [merge-request pipeline 2944134037](https://gitlab.com/7149553/fdroiddata/-/pipelines/2944134037) passed all nine jobs, including `fdroid build` and `check apk`. The build log confirmed successful comparison with the signed reference APK and the allowed signer. The [reply to linsui, note 4007843192](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/51066#note_4007843192), was posted in the same discussion as note 4007110419 after the pipeline passed and was confirmed through `discussions.json`. Acceptance and publication still require F-Droid maintainer review.

On October 22, 2026, v0.3.5 (versionCode 8, source commit `922dec6fe28d5a415b808436f83e0406dfc0e4c8`) was published and passed Binaries verification. The fork recipe still names 0.3.4. Its 0.3.5 update changes five lines: `versionName`, `versionCode`, `commit`, `CurrentVersion` and `CurrentVersionCode`; the reviewer's removed JDK install and MaintainerNotes stay as they are. No GitLab session was available to this session: Claude in Chrome was not connected, the T3 preview browser was signed out, and the Mac has no GitLab SSH key or saved credential. Once signed in, commit those lines to branch `com.evb.folderplayer` with the message `Update EVB Folder Player to 0.3.5`, wait for the merge-request pipeline, and reply in linsui's thread.

None of that was needed. F-Droid merged !51066 on October 16, 2026, and the app has been listed at <https://f-droid.org/packages/com.evb.folderplayer/> since. On October 22 F-Droid's update bot found the v0.3.5 tag and added the build itself (fdroiddata commit "Update EVB Folder Player to 8"). With `AutoUpdateMode: Version` and the tag filter in `UpdateCheckMode`, each new release tag reaches F-Droid the same way, so the personal fork is no longer used. On November 10, 2026, F-Droid listed 0.3.5 and 0.3.4, and v0.3.6 was tagged.

Without a GitLab session in a browser, reply to a merge-request note by email: send to `incoming+<key>@incoming.gitlab.com`, where `<key>` is the `sent_notifications/<key>/unsubscribe` segment of the notification. The `From` address `gitlab@mg.gitlab.com` does not accept replies. The Gmail connector rewrites every URL into a `google.com/url` redirect, so leave links out of emailed replies.

F-Droid submissions are merge requests to the `fdroiddata` repository. Everything below can be done in the GitLab website.

1. Create a GitLab account at <https://gitlab.com/users/sign_up>. If GitLab asks for a phone number or credit card for CI, don't provide one. Mention it in the merge request instead, and the F-Droid team will run the CI.
2. Open <https://gitlab.com/fdroid/fdroiddata> and click **Fork**. Keep the fork public.
3. In your fork, create a branch named `com.evb.folderplayer`. Use **Code → Branches → New branch**, starting from `master`.
4. On that branch, add the file `metadata/com.evb.folderplayer.yml`. Paste the exact contents of [`docs/fdroid/com.evb.folderplayer.yml`](fdroid/com.evb.folderplayer.yml) from this repository. It already names the v0.3.3 commit. Use the commit message `New App: com.evb.folderplayer`.
5. Open **Merge requests → New merge request**. Choose your branch as the source and `fdroid/fdroiddata` `master` as the target. Title it `New app: EVB Folder Player`, choose the **App inclusion** template, and tick the checklist items. Add this note under the checklist:

   ```text
   I am the author. Source, Fastlane metadata (en-US) and tags are at https://github.com/evb0110/evb-folder-player; issues are on GitHub.

   Expo/React Native app; android/ is generated by expo prebuild during the build, so versions are read from app.json. The recipe was run through fdroid lint and fdroid build in the fdroidserver buildserver image before submission.

   Reproducible builds are enabled with Binaries and AllowedAPKSigningKeys. The upstream APK is produced by fdroid build --verbose --test --refresh-scanner --on-server --no-tarball in the buildserver-trixie Linux container, using this recipe, then signed separately with apksigner on macOS. No source or APK content is changed between the Linux build and signing. Two fresh unsigned arm64 builds and upstream Binaries verification are required before publication.

   ABI: the recipe builds arm64-v8a only. GitHub also carries armeabi-v7a, built with a local recipe variant changing only the architecture and output path. Both architectures retain versionCode 4 and the same signing key.
   ```

6. Wait for the pipeline, which takes about an hour, and for a reviewer, which can take weeks. Answer their comments in the merge request. If they ask for a change, edit the same file on the same branch. Don't open a new merge request.

## After acceptance

- Replace "submission pending" in the README with the store links and add the official badges: <https://gitlab.com/fdroid/artwork/-/tree/master/badge> and <https://codeberg.org/IzzyOnDroid/assets>.
- New versions need no further requests. Tag a release as described in [release.md](release.md). IzzyOnDroid picks up the GitHub release APK, and F-Droid builds the new tag automatically.
- F-Droid verifies the upstream arm64 APK and publishes it with the same developer key used by GitHub and IzzyOnDroid. Users can update across those sources in place and retain listening progress. Never uninstall to change distribution sources.
