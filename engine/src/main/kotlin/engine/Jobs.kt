package engine

/** A pile shown on the home screen. [safe] piles come already selected; the others are swiped. */
data class Job(val name: String, val safe: Boolean, val files: List<Item>) { val size: Long get() = files.sumOf { it.size } }

data class Folder(val path: String, val count: Int, val size: Long, val previews: List<Item>)

fun jobsOf(p: Plan): List<Job> {
    val safe = p.safe.groupBy { if (it.path in p.copies) "Exact copies" else "Old app files" }.map { Job(it.key, true, it.value) }
    val check = p.check.groupBy(::pileOf).map { Job(it.key, false, it.value) }
    return (safe + check).sortedByDescending { it.size }
}

private fun pileOf(i: Item): String {
    val whatsApp = "/com.whatsapp" in i.path || "/WhatsApp/" in i.path
    return when {
        i.kind == Kind.PHOTO && i.path.contains("screenshot", ignoreCase = true) -> "Screenshots"
        i.kind == Kind.PHOTO -> if (whatsApp) "WhatsApp photos" else "Photos"
        i.kind == Kind.VIDEO -> if (whatsApp) "WhatsApp videos" else "Videos"
        i.name.endsWith(".pdf", ignoreCase = true) -> "PDFs"
        i.kind == Kind.DOCUMENT -> "Documents"
        i.kind == Kind.AUDIO -> "Audio"
        else -> "Other files"
    }
}

/** The folder a person would name for this file, or null when it lies loose in the main storage. */
fun folderKey(path: String, root: String): String? {
    val parts = path.removePrefix("$root/").split('/').dropLast(1)
    if (parts.isEmpty()) return null
    val media = parts.indexOf("Media")
    val depth = when {
        parts[0] == "Android" -> if (media in 1..parts.size - 2) media + 2 else minOf(parts.size, 3)
        parts[0] in setOf("DCIM", "Pictures", "Movies") -> minOf(parts.size, 2)
        else -> 1
    }
    return root + "/" + parts.take(depth).joinToString("/")
}

/** Biggest folders first. Tiny ones are left out, so there are few questions; those stay "Not sure". */
fun foldersOf(items: List<Item>, root: String, min: Int = 5): List<Folder> =
    items.groupBy { folderKey(it.path, root) }.mapNotNull { (k, v) ->
        if (k == null || v.size < min) null
        else Folder(k, v.size, v.sumOf { it.size },
            v.filter { it.kind == Kind.PHOTO || it.kind == Kind.VIDEO }.sortedByDescending { it.modified }.take(3))
    }.sortedByDescending { it.size }.take(15)
