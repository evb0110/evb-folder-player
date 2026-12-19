package com.evb.folderaudio

import org.junit.Assert.*
import org.junit.Test
import java.io.File

class UpdatePackageTest {
  private val apk = UpdatePackage("0.10.0", "arm64-v8a", 3, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
  private val installed = PackageIdentity(PLAYER_PACKAGE, "0.9.99", 40, RELEASE_SIGNER)
  private val next = installed.copy(version = apk.version, code = 41)

  @Test fun stableVersionsCompareNumerically() {
    assertTrue(newer("0.10.0", "0.9.99"))
    assertTrue(newer("1.0.0", "0.99.99"))
    assertFalse(newer("0.5.0", "0.5.0"))
    assertFalse(newer("0.4.99", "0.5.0"))
    for (bad in listOf("1.2", "01.2.3", "1.2.3-rc1", "1.2.3/other", "1.2.3\n")) {
      assertThrows(IllegalArgumentException::class.java) { newer(bad, "0.5.0") }
    }
  }

  @Test fun requireBothCurrentSignersAndAnUpgradeOfTheAdvertisedPackage() {
    verifyIdentity(installed, next, apk)
    for (bad in listOf(next.copy(name = "other"), next.copy(code = 40), next.copy(code = 39),
      next.copy(version = "0.11.0"), next.copy(signer = "other"))) {
      assertThrows(IllegalArgumentException::class.java) { verifyIdentity(installed, bad, apk) }
    }
    assertThrows(IllegalArgumentException::class.java) { verifyIdentity(installed.copy(signer = "other"), next, apk) }
    assertThrows(IllegalArgumentException::class.java) { verifyIdentity(installed.copy(version = "1.0.0"), next, apk) }
  }

  @Test fun invalidAssetsCannotBecomePathsOrUnboundedTransfers() {
    assertEquals("https://github.com/evb0110/evb-folder-player/releases/download/v0.10.0/EVB-Folder-Player-0.10.0-armeabi-v7a.apk", apk.copy(abi = "armeabi-v7a").url)
    for (size in listOf(0L, -1L, 129L * 1024 * 1024)) assertThrows(IllegalArgumentException::class.java) { apk.copy(size = size) }
    assertThrows(IllegalArgumentException::class.java) { apk.copy(digest = "../other") }
    assertThrows(IllegalArgumentException::class.java) { apk.copy(abi = "unknown") }
  }

  @Test fun serverMustSendTheExactRemainingRangeOrStartOver() {
    assertTrue(appendRange(206, "bytes 11-19/20", 11, 20))
    assertFalse(appendRange(200, null, 11, 20))
    for (range in listOf(null, "bytes 10-19/20", "bytes 11-18/20", "bytes 11-19/21"))
      assertThrows(IllegalArgumentException::class.java) { appendRange(206, range, 11, 20) }
  }

  @Test fun cachedBytesAreCheckedAgainEvenWhenTheSizeMatches() {
    val file = File.createTempFile("update", ".apk")
    try {
      file.writeText("abc")
      assertTrue(file.matches(apk))
      file.writeText("abd")
      assertFalse(file.matches(apk))
      file.writeText("ab")
      assertFalse(file.matches(apk))
    } finally { file.delete() }
  }
}
