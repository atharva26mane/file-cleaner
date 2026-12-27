package engine

import java.io.File
import java.nio.file.Files

private var passed = 0
private fun check(what: String, ok: Boolean) { if (!ok) error("FAILED: $what"); passed++; println("ok  $what") }

fun main() {
    val root = Files.createTempDirectory("phone").toFile()
    val old = System.currentTimeMillis() - 90L * 86_400_000
    fun put(p: String, body: String, t: Long = old) = File(root, p).apply { parentFile.mkdirs(); writeText(body); setLastModified(t) }
    val shots = put("Pictures/Screenshots/a.png", "aaaa").parentFile
    put("Pictures/Screenshots/b.png", "bbbbb"); put("Pictures/Screenshots/c.png", "cccccc"); put("Pictures/Screenshots/d.png", "ddddddd")
    val cam = put("DCIM/Camera/one.jpg", "family photo", old + 5000).parentFile
    put("Download/one-copy.jpg", "family photo", old)
    put("Download/My_Aadhaar-card.pdf", "%PDF id"); put("Download/copy of id.pdf", "%PDF id")
    put("Download/DOC_2938.pdf", "%PDF random"); put("Download/PAN.pdf", "%PDF pan"); put("Download/company panel.pdf", "%PDF x")
    put("Download/game.apk", "PK old app"); put("Download/fresh.apk", "PK new app!", System.currentTimeMillis())
    put("Android/data/secret/x.bin", "no"); put("Android/media/com.whatsapp/WhatsApp/Media/w.jpg", "whatsapp")
    val dl = File(root, "Download")
    val bin = File(root, "File Cleaner/To Delete"); val log = File(root, "private/log")
    val mem = Memory(log); val c = Cleaner(mem, bin)
    fun items() = scan(root, File(root, "File Cleaner")).filter { "/private/" !in it.path }
    fun item(n: String) = items().first { it.name == n }

    check("WhatsApp media is scanned, other apps' private data is not", items().any { it.name == "w.jpg" } && items().none { it.name == "x.bin" })
    var p = c.plan(items())
    check("before any choice only exact copies are suggested", p.check.isEmpty() && p.safe.all { it.name in setOf("one.jpg", "copy of id.pdf") })
    mem.setFolder(cam.path, Choice.KEEP); mem.setFolder(shots.path, Choice.CLEAN); mem.setFolder(dl.path, Choice.CLEAN)
    p = c.plan(items()); val offered = (p.safe + p.check).map { it.name }
    check("a Keep folder never reaches the delete list, even when its copy is older", "one.jpg" !in offered && "one-copy.jpg" in p.safe.map { it.name })
    check("Aadhaar and PAN are protected, 'panel' is not", "My_Aadhaar-card.pdf" !in offered && "PAN.pdf" !in offered && "company panel.pdf" in offered)
    check("an unclear PDF is never pre-selected", "DOC_2938.pdf" in p.check.map { it.name })
    check("old APK is pre-selected, a fresh one is not", "game.apk" in p.safe.map { it.name } && "fresh.apk" in p.check.map { it.name })
    check("a protected file cannot be moved to delete", !c.toDelete(item("PAN.pdf")) && File(dl, "PAN.pdf").exists())

    val a = item("a.png")
    check("left swipe moves the file to To Delete", c.toDelete(a) && !File(a.path).exists() && c.waiting().size == 1)
    check("undo puts it back, same date", c.undo() && File(a.path).readText() == "aaaa" && File(a.path).lastModified() == a.modified)
    c.keep(a)
    check("a kept photo is not asked again", c.plan(items()).check.none { it.name == "a.png" })
    check("the choice survives a restart", Cleaner(Memory(log), bin).plan(items()).check.none { it.name == "a.png" })
    check("undo works for keep", c.undo() && c.plan(items()).check.any { it.name == "a.png" })
    c.keep(item("a.png")); c.keep(item("b.png")); check("two keeps: no folder question", !mem.shouldOfferFolder(shots.path))
    c.keep(item("c.png")); check("three keeps: ask once", mem.shouldOfferFolder(shots.path)); mem.markAsked(shots.path)
    check("and not again", !mem.shouldOfferFolder(shots.path))

    val d = item("d.png"); c.toDelete(d); put("Pictures/Screenshots/d.png", "a new file")
    val back = c.putBack(c.waiting().single().id)
    check("putting back never overwrites a newer file", back!!.endsWith("d (1).png") && File(d.path).readText() == "a new file")
    val stale = item("d.png"); File(stale.path).writeText("edited since the scan")
    check("a file changed after the scan is left alone", !c.toDelete(stale) && File(stale.path).exists())

    c.toDelete(item("game.apk")); c.toDelete(item("d (1).png"))
    val stray = File(bin, "stray.txt").apply { writeText("mine") }
    val seen = c.waiting().take(1).map { it.id }.toSet()
    check("emptying erases only what was shown", c.emptyBin(seen) == 10L && c.waiting().size == 1 && stray.exists())
    log.appendText("half a li")
    val again = Memory(log)
    check("a half-written line is ignored", again.bin().size == 1)
    again.setFolder(cam.path, Choice.CLEAN)
    check("and the next choice still saves", Memory(log).choiceFor(item("one.jpg")) == Choice.CLEAN)

    val fake = put("Download/bill.pdf", "PK\u0003\u0004zipzip")
    check("a PDF that is really a package is flagged", riskOf(fake) != null && riskOf(File(dl, "PAN.pdf")) == null)
    check("photo.jpg.apk is flagged", riskOf(put("Download/photo.jpg.apk", "PK..")) != null)
    mem.favourites = setOf(item("d.png").path)
    check("a gallery favourite cannot be deleted", !c.toDelete(item("d.png")))
    mem.favourites = emptySet()
    val jobs = jobsOf(c.plan(items()))
    check("files land in the right job", jobs.first { it.name == "PDFs" }.files.any { it.name == "DOC_2938.pdf" } && jobs.first { it.name == "Exact copies" }.safe)
    check("no file is in two jobs", jobs.flatMap { it.files }.let { it.size == it.toSet().size })
    val names = foldersOf(items(), root.path, min = 1).map { it.path.removePrefix(root.path + "/") }
    check("folders are the ones a person knows", "Pictures/Screenshots" in names && "Android/media/com.whatsapp/WhatsApp/Media/w.jpg" !in names && "Download" in names && "DCIM/Camera" in names)
    check("WhatsApp sub-folders join their parent", folderKey("/s/Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Images/Sent/a.jpg", "/s") == "/s/Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Images")
    root.deleteRecursively()
    println("$passed checks passed")
}
