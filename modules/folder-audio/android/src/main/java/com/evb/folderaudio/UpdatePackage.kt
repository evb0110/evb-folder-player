package com.evb.folderaudio

import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import androidx.core.content.FileProvider
import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import android.os.SystemClock
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.concurrent.TimeUnit
import java.util.zip.ZipFile

private const val RELEASES = "https://github.com/evb0110/evb-folder-player/releases"
internal const val PLAYER_PACKAGE = "com.evb.folderplayer"
internal const val RELEASE_SIGNER = "beac197d53b5f35d548f8e3b4050a306b30d233cd235830e2d92b1f62183feec"
private val stable = Regex("""(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})""")

internal fun newer(version: String, installed: String): Boolean {
  fun parts(value: String) = requireNotNull(stable.matchEntire(value)).groupValues.drop(1).map { it.toInt() }
  return parts(version).zip(parts(installed)).firstOrNull { it.first != it.second }?.let { it.first > it.second } ?: false
}

internal data class UpdatePackage(val version: String, val abi: String, val size: Long, val digest: String) {
  init {
    require(stable.matches(version) && abi in setOf("arm64-v8a", "armeabi-v7a"))
    require(size in 1..128L * 1024 * 1024 && digest.matches(Regex("[0-9a-f]{64}")))
  }
  val url get() = packageUrl(version, abi)
}

private fun packageName(version: String, abi: String) = "EVB-Folder-Player-$version-$abi.apk"
private fun packageUrl(version: String, abi: String) = "$RELEASES/download/v$version/${packageName(version, abi)}"

internal fun offeredVersion(location: String, installed: String): String? {
  val prefix = "$RELEASES/tag/v"
  require(location.startsWith(prefix))
  return location.removePrefix(prefix).takeIf { newer(it, installed) }
}

internal fun releaseDigest(sums: String, version: String, abi: String): String {
  val name = packageName(version, abi)
  val match = sums.lineSequence().filter { it.substringAfter("  ", "") == name }.single()
  return match.substringBefore("  ").also { require(it.matches(Regex("[a-f0-9]{64}"))) }
}

internal fun appendRange(status: Int, range: String?, offset: Long, size: Long): Boolean {
  if (status == 200) return false
  require(status == 206 && offset in 1 until size && range == "bytes $offset-${size - 1}/$size")
  return true
}

private fun ByteArray.hex() = joinToString("") { "%02x".format(it) }

internal fun File.matches(pkg: UpdatePackage): Boolean {
  if (!isFile || length() != pkg.size) return false
  val hash = MessageDigest.getInstance("SHA-256")
  inputStream().use { input ->
    val buffer = ByteArray(65536)
    while (true) {
      val count = input.read(buffer)
      if (count < 0) break
      hash.update(buffer, 0, count)
    }
  }
  return hash.digest().hex() == pkg.digest
}

internal data class PackageIdentity(val name: String, val version: String, val code: Long, val signer: String)

@Suppress("DEPRECATION")
private fun PackageInfo.identity(): PackageIdentity {
  val cert = if (Build.VERSION.SDK_INT >= 28) signingInfo!!.apkContentsSigners.single() else signatures!!.single()
  val code = if (Build.VERSION.SDK_INT >= 28) longVersionCode else versionCode.toLong()
  return PackageIdentity(packageName, requireNotNull(versionName), code, MessageDigest.getInstance("SHA-256").digest(cert.toByteArray()).hex())
}

internal fun verifyIdentity(installed: PackageIdentity, candidate: PackageIdentity, offer: UpdatePackage) {
  require(installed.name == PLAYER_PACKAGE && candidate.name == PLAYER_PACKAGE)
  require(installed.signer == RELEASE_SIGNER && candidate.signer == RELEASE_SIGNER)
  require(candidate.version == offer.version && newer(candidate.version, installed.version) && candidate.code > installed.code)
}

class UpdateProvider : FileProvider()

/** Keep the staged APK private. Both cache recovery and every installer handoff run the same checks. */
@Suppress("DEPRECATION")
internal class UpdateFiles(private val context: Context) {
  private val pm = context.packageManager
  private val flags = PackageManager.GET_SIGNATURES or
    if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else 0
  val installed = pm.getPackageInfo(context.packageName, flags).identity()
  val abi = if (Process.is64Bit()) "arm64-v8a" else "armeabi-v7a"
  private val directory = File(context.cacheDir, "verified-updates")
  fun file(pkg: UpdatePackage) = File(directory, pkg.digest + ".apk")
  private val transfers = File(context.cacheDir, "update-transfers")
  fun partial(pkg: UpdatePackage) = File(transfers, pkg.digest + ".apk")
  fun clean(keep: UpdatePackage?) {
    directory.listFiles()?.filter { it != keep?.let(::file) }?.forEach { it.delete() }
    transfers.listFiles()?.filter { it != keep?.let(::partial) }?.forEach { it.delete() }
  }
  fun verify(pkg: UpdatePackage, file: File = file(pkg)) {
    require(pkg.abi == abi && file.matches(pkg))
    val archive = requireNotNull(pm.getPackageArchiveInfo(file.path, flags))
    verifyIdentity(installed, archive.identity(), pkg)
    ZipFile(file).use { require(it.getEntry("lib/$abi/libreactnative.so") != null) }
  }
  fun finish(pkg: UpdatePackage) {
    val partial = partial(pkg)
    try { verify(pkg, partial) } catch (failure: Exception) { partial.delete(); throw failure }
    directory.mkdirs()
    check(partial.renameTo(file(pkg)))
  }
}

/** No cookies, release-supplied URLs, arbitrary redirects or unbounded response bodies. */
internal class UpdateFeed {
  companion object {
    private val client = OkHttpClient.Builder().followSslRedirects(false)
      .connectTimeout(10, TimeUnit.SECONDS).readTimeout(20, TimeUnit.SECONDS)
      .addNetworkInterceptor { chain ->
        val url = chain.request().url
        if (!url.isHttps || url.port != 443 || url.host !in setOf("github.com", "release-assets.githubusercontent.com"))
          throw IOException("Unexpected release host")
        chain.proceed(chain.request())
      }.build()
  }
  @Volatile private var transfer: Call? = null
  @Volatile private var cancelled = false
  fun cancel() { cancelled = true; transfer?.cancel() }

  // GitHub's public latest redirect selects the stable release without relying
  // on the shared unauthenticated API quota. Bound all three requests together.
  fun latest(files: UpdateFiles): UpdatePackage? {
    require(files.installed.name == PLAYER_PACKAGE && files.installed.signer == RELEASE_SIGNER)
    val deadline = SystemClock.elapsedRealtime() + 20000
    fun fetch(request: Request, redirect: Boolean = true): Response {
      val remaining = deadline - SystemClock.elapsedRealtime()
      if (remaining <= 0) throw IOException("Update check timed out")
      val call = client.newBuilder().followRedirects(redirect).build().newCall(request)
      call.timeout().timeout(remaining, TimeUnit.MILLISECONDS)
      return call.execute()
    }
    val version = fetch(Request.Builder().url("$RELEASES/latest").build(), redirect = false).use { response ->
      if (!response.isRedirect) throw IOException("Release check failed")
      offeredVersion(requireNotNull(response.header("Location")), files.installed.version)
    } ?: return null
    val digest = fetch(Request.Builder().url("$RELEASES/download/v$version/SHA256SUMS").build()).use { response ->
      if (!response.isSuccessful) throw IOException("Release checksums unavailable")
      val input = requireNotNull(response.body).source()
      require(!input.request(16385L))
      releaseDigest(input.readUtf8(), version, files.abi)
    }
    val size = fetch(Request.Builder().url(packageUrl(version, files.abi)).head().build()).use { response ->
      if (!response.isSuccessful) throw IOException("Release package unavailable")
      requireNotNull(response.header("Content-Length")).toLong()
    }
    return UpdatePackage(version, files.abi, size, digest)
  }

  fun download(files: UpdateFiles, pkg: UpdatePackage, progress: (Long) -> Unit) {
    val partial = files.partial(pkg)
    partial.parentFile?.mkdirs()
    if (!partial.matches(pkg)) {
      val offset = partial.length().takeIf { it in 1 until pkg.size } ?: 0L
      val request = Request.Builder().url(pkg.url).header("Accept-Encoding", "identity")
      if (offset > 0) request.header("Range", "bytes=$offset-")
      val call = client.newCall(request.build())
      call.timeout().timeout(15, TimeUnit.MINUTES)
      transfer = call
      if (cancelled) return
      call.execute().use { response ->
        if (!response.isSuccessful) throw IOException("Download failed")
        val append = appendRange(response.code, response.header("Content-Range"), offset, pkg.size)
        val input = requireNotNull(response.body).byteStream()
        var received = if (append) offset else 0L
        java.io.FileOutputStream(partial, append).use { output ->
          val buffer = ByteArray(65536)
          while (!cancelled) {
            val n = input.read(buffer)
            if (n < 0) break
            received += n
            require(received <= pkg.size)
            output.write(buffer, 0, n)
            progress(received)
          }
        }
        if (cancelled) return
        if (received != pkg.size) throw IOException("Incomplete download")
      }
    }
    if (!cancelled) files.finish(pkg)
  }
}
