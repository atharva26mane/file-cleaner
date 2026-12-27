package updater

import java.io.InputStream
import java.io.OutputStream
import java.security.MessageDigest

data class Release(val code: Long, val name: String, val apk: String, val sha256: String, val size: Long)

/** Rejects a release description that could point somewhere else or that is incomplete. */
fun checkRelease(code: Long, name: String, apk: String, sha256: String, size: Long): Release {
    require(code > 0 && name.isNotBlank()) { "Version is missing" }
    require(Regex("[A-Za-z0-9._-]+\\.apk").matches(apk)) { "Bad file name" }
    require(Regex("[0-9a-f]{64}").matches(sha256)) { "Bad fingerprint" }
    require(size in 1..300_000_000) { "Bad size" }
    return Release(code, name, apk, sha256, size)
}

/** Copies the download and throws unless it is exactly the file the release describes. */
fun copyChecked(input: InputStream, out: OutputStream, r: Release, progress: (Int) -> Unit = {}) {
    val md = MessageDigest.getInstance("SHA-256")
    val buf = ByteArray(65536)
    var done = 0L; var shown = -1
    while (true) {
        val n = input.read(buf)
        if (n < 0) break
        done += n
        check(done <= r.size) { "The download is not the right file" }
        md.update(buf, 0, n); out.write(buf, 0, n)
        val pct = (done * 100 / r.size).toInt()
        if (pct != shown) { shown = pct; progress(pct) }
    }
    val sum = md.digest().joinToString("") { "%02x".format(it) }
    check(done == r.size && sum == r.sha256) { "The download is not the right file" }
}
