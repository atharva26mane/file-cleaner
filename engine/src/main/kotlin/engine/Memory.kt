package engine

import java.io.File
import java.io.FileOutputStream
import java.util.Base64

enum class Choice { KEEP, CLEAN, NOT_SURE }

/** One file waiting in To Delete. [stored] is where it is now, [origin] where it came from. */
data class Binned(val id: Long, val origin: String, val stored: String, val size: Long, val at: Long)

/**
 * Everything the user decided, saved as one line per event in a file on the phone.
 * Lines are only ever added, and each is flushed to disk before we act on it,
 * so a crash in the middle cannot lose a decision. A half-written last line is ignored.
 */
class Memory(private val log: File) {
    private val folders = HashMap<String, Choice>()
    private val kept = HashMap<String, Pair<Long, Long>>()
    private val bin = LinkedHashMap<Long, Binned>()
    private val asked = HashSet<String>()
    private var nextId = 1L

    /** Paths marked as favourite in the phone's gallery. Read fresh at every scan. */
    var favourites: Set<String> = emptySet()

    init {
        log.parentFile?.mkdirs()
        if (log.exists()) {
            val text = log.readText()
            text.split('\n').dropLast(1).forEach(::apply)
            // finish a torn last line so that the next event starts on its own line
            if (text.isNotEmpty() && !text.endsWith("\n")) FileOutputStream(log, true).use { it.write('\n'.code) }
        }
    }

    fun setFolder(path: String, c: Choice) = write("folder", path, c.name)
    fun keep(i: Item) = write("keep", i.path, i.size, i.modified)
    fun forgetKeep(path: String) = write("unkeep", path)
    fun markAsked(folder: String) = write("asked", folder)
    fun reserveId() = nextId
    fun binned(b: Binned) = write("bin", b.id, b.origin, b.stored, b.size, b.at)
    fun unbinned(id: Long) = write("unbin", id)

    fun bin(): List<Binned> = bin.values.toList()
    fun isKept(i: Item) = kept[i.path] == (i.size to i.modified)

    /** The choice of the nearest folder above the file. No choice yet means Not sure. */
    fun choiceFor(i: Item): Choice {
        var dir = i.folder
        while (dir.isNotEmpty()) {
            folders[dir]?.let { return it }
            dir = dir.substringBeforeLast('/', "")
        }
        return Choice.NOT_SURE
    }

    fun folderChoice(path: String): Choice? = folders[path]
    fun isProtected(i: Item) = isKept(i) || i.path in favourites || choiceFor(i) == Choice.KEEP || looksImportant(i.name)

    /** After 3 kept files in one folder, offer once to always keep that folder. */
    fun shouldOfferFolder(folder: String) =
        folder !in asked && folders[folder] != Choice.KEEP && kept.keys.count { it.substringBeforeLast('/') == folder } >= 3

    private fun write(vararg parts: Any) {
        val line = parts.joinToString("\t") { if (it is String) enc(it) else it.toString() }
        FileOutputStream(log, true).use { it.write((line + "\n").toByteArray()); it.fd.sync() }
        apply(line)
    }

    private fun apply(line: String) {
        try {
            val p = line.split('\t')
            when (dec(p[0])) {
                "folder" -> folders[dec(p[1])] = Choice.valueOf(dec(p[2]))
                "keep" -> kept[dec(p[1])] = p[2].toLong() to p[3].toLong()
                "unkeep" -> kept.remove(dec(p[1]))
                "asked" -> asked += dec(p[1])
                "bin" -> Binned(p[1].toLong(), dec(p[2]), dec(p[3]), p[4].toLong(), p[5].toLong())
                    .let { bin[it.id] = it; nextId = maxOf(nextId, it.id + 1) }
                "unbin" -> bin.remove(p[1].toLong())
            }
        } catch (e: IllegalArgumentException) { /* damaged line: skip it */
        } catch (e: IndexOutOfBoundsException) { /* damaged line: skip it */ }
    }

    // file names may hold tabs or line breaks, so text is encoded
    private fun enc(s: String) = Base64.getEncoder().encodeToString(s.toByteArray())
    private fun dec(s: String) = String(Base64.getDecoder().decode(s))
}
