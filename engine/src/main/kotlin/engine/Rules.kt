package engine

import java.io.File

private val importantWords = listOf(
    "aadhaar", "aadhar", "adhar", "pancard", "marksheet", "marklist", "gradecard", "resume", "passport",
    "licence", "license", "certificate", "degree", "insurance", "payslip", "salaryslip", "offerletter",
    "joiningletter", "admitcard", "hallticket", "voterid", "agreement",
)
private val importantTokens = setOf("pan", "cv", "visa", "ssc", "hsc")

/** True when the name alone says this is a personal document. */
fun looksImportant(name: String): Boolean {
    val low = name.substringBeforeLast('.').lowercase()
    val joined = low.filter { it.isLetterOrDigit() }
    if (importantWords.any { it in joined }) return true
    return low.split(Regex("[^a-z]+")).any { it in importantTokens }
}

/** Why a file looks risky, or null. This spots tricks; it never proves that a file is safe. */
fun riskOf(file: File): String? {
    val low = file.name.lowercase()
    if (Regex("\\.(pdf|jpe?g|png|docx?|mp4|txt)\\.(apk|exe|bat|js|jar)$").containsMatchIn(low))
        return "An app pretending to be a document"
    val head = ByteArray(8)
    val n = try { file.inputStream().use { it.read(head) } } catch (e: java.io.IOException) { return null }
    if (n < 4) return null
    val zip = head[0] == 'P'.code.toByte() && head[1] == 'K'.code.toByte()
    val program = head[0] == 0x7f.toByte() && String(head, 1, 3, Charsets.ISO_8859_1) == "ELF" ||
        String(head, 0, 4, Charsets.ISO_8859_1) == "dex\n" || String(head, 0, 2, Charsets.ISO_8859_1) == "MZ"
    val plain = low.endsWith(".pdf") || kindOf(low) == Kind.PHOTO || kindOf(low) == Kind.VIDEO
    return if (plain && (zip || program)) "The name does not match what is inside" else null
}
