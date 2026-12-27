package engine

import java.io.File
import java.security.MessageDigest

/** [safe] comes already selected, [check] is for swiping, [kept] is never offered for deleting. */
data class Plan(val safe: List<Item>, val check: List<Item>, val kept: List<Item>, val copies: Set<String> = emptySet())

class Cleaner(private val memory: Memory, val binDir: File) {
    private sealed interface Act
    private data class Kept(val path: String) : Act
    private data class Deleted(val id: Long) : Act
    private val acts = ArrayDeque<Act>()

    fun plan(items: List<Item>, now: Long = System.currentTimeMillis()): Plan {
        val copies = extraCopies(items).toSet()
        val safe = ArrayList<Item>(); val check = ArrayList<Item>(); val kept = ArrayList<Item>()
        for (i in items) {
            val clean = memory.choiceFor(i) == Choice.CLEAN
            val junk = clean && now - i.modified > 7 * DAY && (i.kind == Kind.APK || i.kind == Kind.TEMP)
            when {
                memory.isProtected(i) -> kept += i
                i in copies || junk -> safe += i
                clean -> check += i
                // Not sure: only exact copies are ever suggested, the rest is left alone
            }
        }
        return Plan(safe, check.sortedByDescending { it.size }, kept, copies.mapTo(HashSet()) { it.path })
    }

    /** Files that are byte for byte the same as another one that stays. Protected files are never returned. */
    fun extraCopies(items: List<Item>): List<Item> =
        items.filter { it.size > 0 }.groupBy { it.size }.values.filter { it.size > 1 }
            .flatMap { same -> same.groupBy { hash(it, 65536) }.filterKeys { it != null }.values.filter { it.size > 1 } }
            .flatMap { same -> same.groupBy { hash(it, Long.MAX_VALUE) }.filterKeys { it != null }.values.filter { it.size > 1 } }
            .flatMap { same ->
                val (safe, rest) = same.partition { memory.isProtected(it) }
                if (safe.isNotEmpty()) rest
                else rest.sortedWith(compareBy({ it.modified }, { it.path.length }, { it.path })).drop(1)
            }

    fun keep(i: Item) { memory.keep(i); acts += Kept(i.path) }

    /** Moves the file into To Delete. Nothing is erased here. False if it is protected or could not be moved. */
    fun toDelete(i: Item): Boolean {
        val from = File(i.path)
        if (memory.isProtected(i) || !from.isFile) return false
        // the file changed since the scan, so the user did not decide about this version
        if (from.length() != i.size || from.lastModified() != i.modified) return false
        binDir.mkdirs()
        val id = memory.reserveId()
        val to = File(binDir, "${id}_${i.name}".let { if (it.toByteArray().size > 250) "$id.${i.name.substringAfterLast('.').take(10)}" else it })
        // written down first: if the phone dies after the move, we still know where the file came from
        memory.binned(Binned(id, i.path, to.path, i.size, System.currentTimeMillis()))
        if (to.exists() || !from.renameTo(to)) { memory.unbinned(id); return false }
        acts += Deleted(id)
        return true
    }

    /** Puts a file back where it was. Returns its path; if the old name is taken, a number is added. */
    fun putBack(id: Long): String? {
        val b = memory.bin().find { it.id == id } ?: return null
        val now = File(b.stored)
        if (!now.isFile) return null
        var to = File(b.origin)
        to.parentFile.mkdirs()
        var n = 1
        while (to.exists()) {
            val name = b.origin.substringAfterLast('/')
            val dot = name.lastIndexOf('.').takeIf { it > 0 } ?: name.length
            to = File(to.parentFile, "${name.substring(0, dot)} (${n++})${name.substring(dot)}")
        }
        if (!now.renameTo(to)) return null
        memory.unbinned(id)
        acts.removeAll { it is Deleted && it.id == id }
        return to.path
    }

    fun undo(): Boolean = when (val a = acts.removeLastOrNull()) {
        null -> false
        is Kept -> { memory.forgetKeep(a.path); true }
        is Deleted -> putBack(a.id) != null
    }

    fun waiting(): List<Binned> = memory.bin().filter { File(it.stored).isFile }

    /** Erases for good, only the files the user was shown. Returns the space freed. */
    fun emptyBin(ids: Set<Long>): Long {
        var freed = 0L
        for (b in memory.bin()) {
            if (b.id !in ids) continue
            val f = File(b.stored)
            if (f.canonicalFile.parentFile != binDir.canonicalFile) continue
            val size = f.length()
            if (!f.exists() || f.delete()) { memory.unbinned(b.id); freed += size }
        }
        acts.removeAll { it is Deleted && it.id in ids }
        return freed
    }

    private val hashes = HashMap<Pair<Item, Boolean>, String>()
    private fun hash(i: Item, limit: Long): String? {
        val key = i to (limit == Long.MAX_VALUE)
        return hashes[key] ?: read(i, limit)?.also { hashes[key] = it }
    }

    private fun read(i: Item, limit: Long): String? = try {
        val md = MessageDigest.getInstance("SHA-256")
        File(i.path).inputStream().use { s ->
            val buf = ByteArray(65536); var left = limit
            while (left > 0) {
                val n = s.read(buf, 0, minOf(buf.size.toLong(), left).toInt())
                if (n < 0) break
                md.update(buf, 0, n); left -= n
            }
        }
        md.digest().joinToString("") { "%02x".format(it) }
    } catch (e: java.io.IOException) { null }

    private companion object { const val DAY = 86_400_000L }
}
