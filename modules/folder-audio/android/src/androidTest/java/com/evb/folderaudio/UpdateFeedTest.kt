package com.evb.folderaudio

import org.junit.Assert.*
import org.junit.Test

class UpdateFeedTest {
  private val tag = "https://github.com/evb0110/evb-folder-player/releases/tag/v0.5.0"
  private val arm64 = "a".repeat(64) + "  EVB-Folder-Player-0.5.0-arm64-v8a.apk"
  private val arm32 = "b".repeat(64) + "  EVB-Folder-Player-0.5.0-armeabi-v7a.apk"

  @Test fun releaseSelectsExactStableTagAndArchitecture() {
    assertEquals("0.5.0", offeredVersion(tag, "0.4.0"))
    assertNull(offeredVersion(tag, "0.5.0"))
    assertNull(offeredVersion(tag, "1.0.0"))
    assertEquals("a".repeat(64), releaseDigest("$arm32\n$arm64\n", "0.5.0", "arm64-v8a"))
    assertEquals("b".repeat(64), releaseDigest("$arm32\r\n$arm64", "0.5.0", "armeabi-v7a"))
  }

  @Test fun rejectMissingAmbiguousOrUnstableReleases() {
    for (location in listOf(tag.replace("github.com", "example.invalid"), "$tag-rc1", "$tag/other", tag.replace("evb0110", "someone"))) {
      assertTrue(runCatching { offeredVersion(location, "0.4.0") }.isFailure)
    }
    for (sums in listOf(arm32, "$arm64\n$arm64", arm64.drop(1), arm64.replace("0.5.0", "0.4.0"))) {
      assertTrue(runCatching { releaseDigest(sums, "0.5.0", "arm64-v8a") }.isFailure)
    }
  }
}
