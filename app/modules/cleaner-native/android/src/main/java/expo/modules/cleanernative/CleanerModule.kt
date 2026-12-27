package expo.modules.cleanernative

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.media.MediaScannerConnection
import android.media.ThumbnailUtils
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.os.StatFs
import android.provider.MediaStore
import android.provider.Settings
import android.util.Size
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import engine.Choice
import engine.Cleaner
import engine.Item
import engine.Kind
import engine.Memory
import engine.folderKey
import engine.foldersOf
import engine.jobsOf
import engine.kindOf
import engine.riskOf
import engine.scan
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

class OpenFileProvider : FileProvider()

/** Joins the screens to the engine. All state changes run one after another under [lock]. */
class CleanerModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw IllegalStateException("No context")
  private val root: File get() = Environment.getExternalStorageDirectory()
  private val home: File get() = File(root, "File Cleaner")
  private val lock = Any()
  private val memory by lazy { Memory(File(context.filesDir, "decisions.log")) }
  private val cleaner by lazy { Cleaner(memory, File(home, "To Delete")) }

  override fun definition() = ModuleDefinition {
    Name("Cleaner")

    Function("hasAccess") { Environment.isExternalStorageManager() }

    Function("askAccess") {
      start(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:${context.packageName}")))
    }

    Function("openUpdater") {
      context.packageManager.getLaunchIntentForPackage("com.badshah.filecleaner.updater")?.let { start(it) } ?: false
    }

    AsyncFunction("load") { synchronized(lock) { load().toString() } }

    AsyncFunction("bin") { synchronized(lock) { binJson().toString() } }

    AsyncFunction("setFolder") { path: String, choice: String ->
      synchronized(lock) { memory.setFolder(path, Choice.valueOf(choice)) }
    }

    /** Returns the folder to offer "always keep" for, or null. */
    AsyncFunction("keep") { path: String, size: Double, modified: Double ->
      synchronized(lock) {
        cleaner.keep(Item(path, size.toLong(), modified.toLong()))
        folderKey(path, root.path)?.takeIf { path.substringBeforeLast('/') == it && memory.shouldOfferFolder(it) }
          ?.also { memory.markAsked(it) }
      }
    }

    AsyncFunction("toDelete") { path: String, size: Double, modified: Double ->
      synchronized(lock) {
        val ok = cleaner.toDelete(Item(path, size.toLong(), modified.toLong()))
        if (ok) refreshGallery(listOf(path))
        ok
      }
    }

    /** Moves a whole list. Returns the paths that were really moved. */
    AsyncFunction("manyToDelete") { json: String ->
      synchronized(lock) {
        val list = JSONArray(json)
        val moved = (0 until list.length()).map { list.getJSONObject(it) }
          .map { Item(it.getString("path"), it.getLong("size"), it.getLong("modified")) }
          .filter { cleaner.toDelete(it) }.map { it.path }
        refreshGallery(moved)
        moved
      }
    }

    AsyncFunction("undo") {
      synchronized(lock) {
        val before = memory.bin().associate { it.id to it.origin }
        val ok = cleaner.undo()
        refreshGallery((before.keys - memory.bin().map { it.id }.toSet()).mapNotNull { before[it] })
        ok
      }
    }

    /** Puts a file back and keeps it, so that it is not offered again. */
    AsyncFunction("putBack") { id: Double ->
      synchronized(lock) {
        val path = cleaner.putBack(id.toLong())
        if (path != null) {
          val f = File(path)
          memory.keep(Item(path, f.length(), f.lastModified()))
          refreshGallery(listOf(path))
        }
        path != null
      }
    }

    AsyncFunction("emptyBin") { ids: List<Double> ->
      synchronized(lock) { cleaner.emptyBin(ids.map { it.toLong() }.toSet()).toDouble() }
    }

    /** A small picture of a photo, video or PDF page, plus a warning if the file looks risky. */
    AsyncFunction("preview") Coroutine { path: String, px: Int ->
      withContext(Dispatchers.IO) {
        val f = File(path)
        mapOf("uri" to thumb(f, px), "risk" to riskOf(f))
      }
    }

    Function("openFile") { path: String ->
      val f = File(path)
      val uri = FileProvider.getUriForFile(context, "${context.packageName}.openfile", f)
      val type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(f.extension.lowercase()) ?: "*/*"
      // an app file is never opened from here, so a tap cannot install anything
      if (kindOf(f.name) == Kind.APK) false
      else start(Intent(Intent.ACTION_VIEW).setDataAndType(uri, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
    }
  }

  private fun start(i: Intent): Boolean = try {
    context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
  } catch (e: android.content.ActivityNotFoundException) { false }

  private fun load(): JSONObject {
    memory.favourites = favourites()
    val items = scan(root, home)
    val plan = cleaner.plan(items)
    val disk = StatFs(root.path)
    val folders = foldersOf(items, root.path)
    return JSONObject()
      .put("free", disk.availableBytes).put("total", disk.totalBytes)
      .put("kept", plan.kept.size)
      .put("folders", JSONArray(folders.map { f ->
        JSONObject().put("path", f.path).put("name", f.path.substringAfterLast('/')).put("count", f.count).put("size", f.size)
          .put("choice", memory.folderChoice(f.path)?.name ?: JSONObject.NULL)
          .put("previews", JSONArray(f.previews.map { it.path }))
      }))
      .put("jobs", JSONArray(jobsOf(plan).map { j ->
        JSONObject().put("name", j.name).put("safe", j.safe).put("files", JSONArray(j.files.map { json(it) }))
      }))
      .put("bin", binJson())
  }

  private fun json(i: Item) = JSONObject().put("path", i.path).put("name", i.name).put("size", i.size)
    .put("modified", i.modified).put("kind", i.kind.name)

  private fun binJson() = JSONArray(cleaner.waiting().map {
    JSONObject().put("id", it.id).put("name", it.origin.substringAfterLast('/')).put("path", it.stored).put("size", it.size)
      .put("kind", kindOf(it.origin.substringAfterLast('/')).name)
  })

  private fun favourites(): Set<String> {
    val out = HashSet<String>()
    val query = Bundle().apply {
      putString(ContentResolver.QUERY_ARG_SQL_SELECTION, "${MediaStore.MediaColumns.IS_FAVORITE} = 1")
    }
    context.contentResolver.query(MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL),
      arrayOf(MediaStore.MediaColumns.DATA), query, null)?.use { c ->
      while (c.moveToNext()) c.getString(0)?.let { out += it }
    }
    return out
  }

  /** Tells the gallery which files moved. To Delete itself is hidden from the gallery. */
  private fun refreshGallery(paths: List<String>) {
    val hide = File(cleaner.binDir, ".nomedia")
    if (cleaner.binDir.isDirectory && !hide.exists()) try { hide.createNewFile() } catch (_: java.io.IOException) {}
    if (paths.isNotEmpty()) MediaScannerConnection.scanFile(context, paths.toTypedArray(), null, null)
  }

  private fun thumb(f: File, px: Int): String? {
    val out = File(context.cacheDir, "thumbs/${(f.path + f.length() + f.lastModified()).hashCode()}_${f.length()}_$px.jpg")
    if (!out.exists()) {
      val bmp = try {
        when {
          kindOf(f.name) == Kind.PHOTO -> ThumbnailUtils.createImageThumbnail(f, Size(px, px), null)
          kindOf(f.name) == Kind.VIDEO -> ThumbnailUtils.createVideoThumbnail(f, Size(px, px), null)
          f.extension.equals("pdf", true) -> pdfPage(f, px)
          else -> null
        }
      } catch (e: Exception) { null } ?: return null // damaged, locked or unknown: the screen shows an icon
      out.parentFile?.mkdirs()
      val part = File.createTempFile("thumb", null, out.parentFile)
      part.outputStream().use { bmp.compress(Bitmap.CompressFormat.JPEG, 85, it) }
      part.renameTo(out)
    }
    return Uri.fromFile(out).toString()
  }

  private fun pdfPage(f: File, px: Int): Bitmap =
    ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
      PdfRenderer(fd).use { pdf ->
        pdf.openPage(0).use { page ->
          val scale = px.toFloat() / maxOf(page.width, page.height)
          Bitmap.createBitmap(maxOf(1, (page.width * scale).toInt()), maxOf(1, (page.height * scale).toInt()), Bitmap.Config.ARGB_8888).also {
            it.eraseColor(Color.WHITE)
            page.render(it, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
          }
        }
      }
    }
}
