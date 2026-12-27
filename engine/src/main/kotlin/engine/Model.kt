package engine

import java.io.File

enum class Kind { PHOTO, VIDEO, AUDIO, DOCUMENT, APK, ARCHIVE, TEMP, OTHER }

data class Item(val path: String, val size: Long, val modified: Long) {
    val name: String get() = path.substringAfterLast('/')
    val folder: String get() = path.substringBeforeLast('/')
    val kind: Kind get() = kindOf(name)
}

fun kindOf(name: String): Kind = when (name.substringAfterLast('.', "").lowercase()) {
    "jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "bmp", "dng" -> Kind.PHOTO
    "mp4", "mkv", "3gp", "webm", "mov", "avi" -> Kind.VIDEO
    "mp3", "m4a", "opus", "ogg", "wav", "aac", "flac" -> Kind.AUDIO
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv", "odt" -> Kind.DOCUMENT
    "apk", "apks", "xapk" -> Kind.APK
    "zip", "rar", "7z", "tar", "gz" -> Kind.ARCHIVE
    "tmp", "temp", "crdownload", "part" -> Kind.TEMP
    else -> Kind.OTHER
}

/** Lists the files under [root]. Skips other apps' private area, hidden folders, links and [skip]. */
fun scan(root: File, skip: File): List<Item> {
    val out = ArrayList<Item>()
    val androidDir = File(root, "Android")
    fun walk(dir: File) {
        for (f in dir.listFiles() ?: return) {
            if (f.name.startsWith(".") || java.nio.file.Files.isSymbolicLink(f.toPath())) continue
            if (f.isDirectory) {
                if (f == skip) continue
                if (f == androidDir) walkMedia(f, ::walk) else walk(f)
            } else out += Item(f.path, f.length(), f.lastModified())
        }
    }
    walk(root)
    return out
}

/** Android/data and Android/obb are closed to us. Android/media (WhatsApp photos live here) is open. */
private fun walkMedia(androidDir: File, walk: (File) -> Unit) {
    val media = File(androidDir, "media")
    if (media.isDirectory) walk(media)
}
