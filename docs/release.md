# Release checklist

Public APKs are F-Droid Linux builds signed separately on the Mac. `scripts/build-android.sh` is for quick local builds and must not supply release assets. Both ABIs share the application ID `com.evb.folderplayer`, one increasing versionCode and the existing signing key.

1. Bump `expo.version`, `expo.android.versionCode`, the package version and lockfile together. Update the version fields in `docs/fdroid/com.evb.folderplayer.yml` and add `fastlane/metadata/android/en-US/changelogs/<versionCode>.txt`. Review listing text, privacy policy and screenshots.
2. Run `npm ci` and `npm run check`, then commit the reviewed app changes. GitHub Actions runs the checks on pushes to master and on pull requests.
3. Use the [GitHub Actions build](#github-actions-build) below or the Mac orchestration script. For the latter, read `~/fleet-hosts.md`, verify `fleet-host check bgk` and run the following with the existing credentials in place.

   ```sh
   RELEASE_REF=HEAD # or a reviewed tag / commit
   RELEASE_COMMIT=$(git rev-parse "$RELEASE_REF^{commit}")
   VERSION=$(git show "$RELEASE_COMMIT:app.json" | node -e 'let s=""; process.stdin.on("data", c => s += c).on("end", () => console.log(JSON.parse(s).expo.version))')
   RELEASE_DIR="$PWD/dist/android/release-$VERSION"
   export FOLDER_PLAYER_CREDENTIALS_DIR=/Users/evb/WebstormProjects/folder-player/.credentials
   npm run release:android -- "$RELEASE_COMMIT" "$RELEASE_DIR"
   ```

   The output directory must be empty or absent. The command builds arm64-v8a, armeabi-v7a and a repeat arm64-v8a concurrently, compares the unsigned arm64 pair, signs both APKs on the Mac, then runs a fresh F-Droid Binaries build. It requires byte equality between the original and final unsigned arm64 builds, equality with the verified signed upstream APK, and a passing `SHA256SUMS` check. Any mismatch blocks release. A failed parallel build stops the other task containers and reports the failing ABI and log path.

   `FOLDER_PLAYER_BUILD_CONCURRENCY` caps independent builds, default 2. Three concurrent builds caused swap growth and memory stalls on shared BGK, so the default is two. Use a lower value when BGK has less memory available or competing work. `FOLDER_PLAYER_BUILD_HOST` defaults to `bgk`; the host needs Bash 5.1 or newer and Docker. The OVH VPS, `vps-420c0bae.vps.ovh.net`, also works and built 0.3.5 when BGK, on Wi-Fi, stalled on every IPv4 transfer from gitlab.com; build containers have only IPv4, so check `git clone --ipv4 https://gitlab.com/fdroid/fdroidserver.git` on the host when clones fail in containers. `timings.tsv` records phase and total wall time. `unsigned/` holds per-build logs, timings, Docker inventories, image identity and `resources.tsv` with load, available memory, free swap and swap I/O counters and memory pressure sampled every 15 seconds. Binaries verification has separate receipts under `binaries-verification/`.

   Only the pinned F-Droid build image is cached on BGK. It is pulled if absent and never removed by release cleanup. Every build uses a fresh container, directory, app checkout and private Gradle, npm, SDK and apt state. Nothing from a previous build directory is reused or mounted as a cache. React Native embeds a development-server IP even in release resources; the config plugin pins it to `localhost` in `gradle.properties`, so the build machine's address never reaches the APK. v0.3.0 predates that and contains 172.17.0.3, so it reproduces only with `ORG_GRADLE_PROJECT_reactNativeDevServerIp=172.17.0.3` set. Runs stay under `~/.devkit/folder-player-release/run.*`; cleanup touches only their containers and directories. Shared Editorum and EdiLaTeX services remain running.

   The image digest and fdroidserver, fdroiddata, Gradle dispatcher and bootstrap revisions are pinned. Setup mirrors F-Droid CI and runs source and APK scanners. Only the private recipe substitutes the selected commit and a bundled local Git `Repo`. The armeabi-v7a variant changes the ABI in `build` and `output`; public metadata ships arm64 only. Investigate a mismatch and fix the source or recipe before repeating clean builds.
4. Install the previous published APK on a task-owned headless ARM64 emulator, then install the new APK over it:

   ```sh
   adb -s SERIAL install -r "$RELEASE_DIR/EVB-Folder-Player-$VERSION-arm64-v8a.apk"
   ```

   Confirm the update is accepted, the launcher label is EVB Folder Player, startup has no crash and saved app data remains. Stop the emulator afterwards. Test playback on the owner's phone and supported architectures before public release; emulator startup does not prove physical headset or codec behavior.
5. Record APK sizes in the IzzyOnDroid draft. Integrating app-source changes after validation requires rebuilding and repeating the checks. Write release notes in ignored `.devkit/`: what changed, which APK to choose, how to check `SHA256SUMS` and the signing certificate. Tag the exact reviewed and tested commit, then publish:

   ```sh
   (cd "$RELEASE_DIR" && shasum -a 256 -c SHA256SUMS)
   git tag -a "v$VERSION" -m "EVB Folder Player $VERSION" "$RELEASE_COMMIT"
   git push origin "v$VERSION"
   gh release create "v$VERSION" --repo evb0110/evb-folder-player --title "EVB Folder Player $VERSION" --notes-file .devkit/release-notes.md --verify-tag "$RELEASE_DIR/EVB-Folder-Player-$VERSION-arm64-v8a.apk" "$RELEASE_DIR/EVB-Folder-Player-$VERSION-armeabi-v7a.apk" "$RELEASE_DIR/SHA256SUMS"
   ```

   Verify that the public GitHub `releases/latest` redirect names the published tag, the `SHA256SUMS` file matches both APKs and their HTTPS HEAD responses report the correct lengths. The in-app updater uses this metadata. Keep both branded asset names and stable three-part version tags. Check the updater from a signed older build with Settings → App updates, including an installation over saved playback progress.

6. Point the repository recipe at the published tag. Copy the verification run's `normalized-recipe.yml`, review the diff, commit and publish. It contains the full selected commit hash and public `Repo` and `Binaries`, after `fdroid rewritemeta`. This later commit is outside the tag, so the tag never contains its own hash.

   ```sh
   cp "$RELEASE_DIR/binaries-verification/arm64-v8a/normalized-recipe.yml" docs/fdroid/com.evb.folderplayer.yml
   ```

7. Follow [store-submissions.md](store-submissions.md). F-Droid's Binaries URL points to the signed arm64 GitHub asset. Once accepted, IzzyOnDroid pulls the GitHub APK, and F-Droid rebuilds new tags and publishes the verified upstream APK with the developer signature. After acceptance F-Droid's own metadata drives its builds. Monitor both stores; a GitHub release does not mean store publication.

## GitHub Actions build

The manual **CI** workflow uses the same pinned Linux container, recipe and scanners as the Mac orchestration script. The checks, unsigned builds and comparison have read-only access. GitHub limits draft downloads to writers, so only the manual verification job on master requests `contents: write`. It reads the draft matching the exact tag and commit, checks the asset digest and passes the APK into the container. The signing key stays on the Mac. Each run retains unsigned APKs and verification logs for seven days.

1. Push the reviewed commit to master and run `gh workflow run ci.yml --ref master` with **Verify the signed ARM64 APK** unchecked. Wait for the checks, both ARM builds, the separate ARM64 rebuild and the byte comparison. Use the ID from the run URL as `RUN_ID`. Check that the run succeeded at the exact source revision before signing.

   ```sh
   set -eu
   RELEASE_COMMIT=$(git rev-parse HEAD)
   VERSION=$(node -p 'require("./app.json").expo.version')
   RELEASE_DIR="$PWD/dist/android/release-$VERSION"
   UNSIGNED="$RELEASE_DIR/unsigned"
   test ! -e "$RELEASE_DIR"
   test "$(gh run view "$RUN_ID" --json headSha,conclusion --jq 'select(.conclusion=="success") | .headSha')" = "$RELEASE_COMMIT"
   gh run download "$RUN_ID" --dir "$UNSIGNED"
   for job in arm64-v8a armeabi-v7a repeat-arm64-v8a; do
     test "$(cat "$UNSIGNED/$job/commit.txt")" = "$RELEASE_COMMIT"
     (cd "$UNSIGNED/$job" && shasum -a 256 -c SHA256SUMS)
   done
   cmp "$UNSIGNED/arm64-v8a/unsigned.apk" "$UNSIGNED/repeat-arm64-v8a/unsigned.apk"
   for abi in arm64-v8a armeabi-v7a; do
     ln "$UNSIGNED/$abi/unsigned.apk" "$UNSIGNED/EVB-Folder-Player-$VERSION-$abi-unsigned.apk"
   done
   npm run sign:android:release -- "$UNSIGNED" "$RELEASE_DIR" "$RELEASE_COMMIT"
   ```

2. Prepare the release notes and stage both signed APKs and checksums in an unpublished draft. Dispatch CI again on the same revision, this time with draft verification enabled. The runner downloads only the reference APK from this repository and checks it against a fresh F-Droid Binaries build.

   ```sh
   set -eu
   gh release create "v$VERSION" --draft --target "$RELEASE_COMMIT" --title "EVB Folder Player $VERSION" --notes-file .devkit/release-notes.md "$RELEASE_DIR"/*.apk "$RELEASE_DIR/SHA256SUMS"
   gh workflow run ci.yml --ref master -f verify_draft=true
   ```

3. Check the verification run's SHA and successful conclusion, then use its ID as `VERIFY_ID`. The runner compares the signed reference byte for byte before reporting its digest. The signed APK is excluded from public workflow artifacts.

   ```sh
   set -eu
   VERIFY="$RELEASE_DIR/binaries-verification/arm64-v8a"
   test "$(gh run view "$VERIFY_ID" --json headSha,conclusion --jq 'select(.conclusion=="success") | .headSha')" = "$RELEASE_COMMIT"
   gh run download "$VERIFY_ID" --name verify --dir "$VERIFY"
   test "$(cat "$VERIFY/commit.txt")" = "$RELEASE_COMMIT"
   (cd "$VERIFY" && shasum -a 256 -c SHA256SUMS)
   cmp "$UNSIGNED/arm64-v8a/unsigned.apk" "$VERIFY/unsigned.apk"
   test "$(cut -d ' ' -f 1 "$VERIFY/verified-upstream.sha256")" = "$(shasum -a 256 "$RELEASE_DIR/EVB-Folder-Player-$VERSION-arm64-v8a.apk" | cut -d ' ' -f 1)"
   grep -F 'compared built binary to supplied reference binary successfully' "$VERIFY/fdroid-build.log"
   grep -F 'supplied reference binary has allowed signer beac197d53b5f35d548f8e3b4050a306b30d233cd235830e2d92b1f62183feec' "$VERIFY/fdroid-build.log"
   (cd "$RELEASE_DIR" && shasum -a 256 -c SHA256SUMS)
   ```

Stop on any failed command or discrepancy. Continue at step 4 of the checklist. In step 5, after pushing the annotated tag, publish the checked draft with `gh release edit "v$VERSION" --verify-tag --draft=false --latest`. Use the same public download, upgrade and metadata checks.

## Manual fallback

The individual scripts remain usable. Use the variables above and separate empty output directories. Build both ABIs and repeat arm64 independently:

```sh
npm run build:android:release -- "$RELEASE_COMMIT" "$RELEASE_DIR/unsigned"
FOLDER_PLAYER_ABIS=arm64-v8a npm run build:android:release -- "$RELEASE_COMMIT" "$RELEASE_DIR/repeat"
cmp "$RELEASE_DIR/unsigned/EVB-Folder-Player-$VERSION-arm64-v8a-unsigned.apk" "$RELEASE_DIR/repeat/EVB-Folder-Player-$VERSION-arm64-v8a-unsigned.apk"
npm run sign:android:release -- "$RELEASE_DIR/unsigned" "$RELEASE_DIR" "$RELEASE_COMMIT"
FOLDER_PLAYER_ABIS=arm64-v8a FOLDER_PLAYER_UPSTREAM_APK="$RELEASE_DIR/EVB-Folder-Player-$VERSION-arm64-v8a.apk" npm run build:android:release -- "$RELEASE_COMMIT" "$RELEASE_DIR/binaries-verification"
cmp "$RELEASE_DIR/unsigned/EVB-Folder-Player-$VERSION-arm64-v8a-unsigned.apk" "$RELEASE_DIR/binaries-verification/arm64-v8a/unsigned.apk"
cmp "$RELEASE_DIR/EVB-Folder-Player-$VERSION-arm64-v8a.apk" "$RELEASE_DIR/binaries-verification/arm64-v8a/verified-upstream.apk"
(cd "$RELEASE_DIR" && shasum -a 256 -c SHA256SUMS)
```

Signing uses the selected commit's package, version and label; without the optional third argument it uses the checkout's `app.json`. `ANDROID_HOME`, `FOLDER_PLAYER_JAVA_HOME` and `FOLDER_PLAYER_BUILD_TOOLS` override Mac SDK/JDK defaults. Build-tools 36.0.0 is the default. Signing preserves Linux APK alignment, uses password environment references, verifies package/version/label/ABI and the expected permission set (update permissions from versionCode 12, no microphone), and writes certificate receipts and `SHA256SUMS`. It uses deterministic v2 signatures matching published APKs. The certificate SHA-256 must be `beac197d53b5f35d548f8e3b4050a306b30d233cd235830e2d92b1f62183feec`.

For Binaries verification, the signed APK is served over HTTPS on loopback inside the fresh container. Only the private recipe's `Binaries` changes. A temporary TLS identity and process-local CA bundle allow F-Droid's HTTPS downloader to preflight the exact reference bytes. No F-Droid code is modified. F-Droid rebuilds, copies the upstream signature onto its APK and verifies it against the allowed signer. Require the successful comparison and signer log entries as well as the byte comparisons above. Do not zipalign, recompress or modify an APK after signing.

Back up the existing ignored `.credentials/` securely. Never commit it or attach it to a release, and never copy or send it to BGK. Losing the key prevents compatible updates. Install updates over the existing app to retain the listening journal.
