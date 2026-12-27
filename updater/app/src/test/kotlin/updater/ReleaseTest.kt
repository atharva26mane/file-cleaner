package updater

import java.io.ByteArrayOutputStream
import java.security.MessageDigest

fun main() {
    val apk = ByteArray(200_000) { (it % 251).toByte() }
    val sum = MessageDigest.getInstance("SHA-256").digest(apk).joinToString("") { "%02x".format(it) }
    val r = checkRelease(2, "0.2", "file-cleaner.apk", sum, apk.size.toLong())
    fun fails(f: () -> Unit) = try { f(); false } catch (e: RuntimeException) { true }
    val out = ByteArrayOutputStream(); var last = 0
    copyChecked(apk.inputStream(), out, r) { last = it }
    check(out.toByteArray().contentEquals(apk) && last == 100)
    check(fails { copyChecked(apk.copyOf(199_999).inputStream(), ByteArrayOutputStream(), r) }) { "cut download" }
    check(fails { copyChecked(apk.clone().also { it[5] = 9 }.inputStream(), ByteArrayOutputStream(), r) }) { "changed download" }
    check(fails { copyChecked((apk + 1).inputStream(), ByteArrayOutputStream(), r) }) { "too long" }
    check(fails { checkRelease(2, "0.2", "../evil.apk", sum, 5) }) { "bad name" }
    println("5 updater checks passed")
}
