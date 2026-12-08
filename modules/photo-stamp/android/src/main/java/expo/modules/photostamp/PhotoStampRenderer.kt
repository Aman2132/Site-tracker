package expo.modules.photostamp

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Typeface
import android.media.ExifInterface
import android.net.Uri
import android.text.Layout
import android.text.StaticLayout
import android.text.TextDirectionHeuristics
import android.text.TextPaint
import java.io.File
import java.io.OutputStream
import java.util.UUID
import kotlin.math.roundToInt

/** Draws the bottom-left metadata overlay on the full-size JPEG. */
internal object PhotoStampRenderer {
  private const val LAYOUT_SIZE = 1000f

  fun render(uri: String, metadata: String, note: String, options: Map<String, Double>, cacheDir: File): Map<String, Any> {
    val path = capturePath(uri)
    val exif = ExifInterface(path)
    val orientation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
    val file = File(cacheDir, "photo-stamp-${UUID.randomUUID()}.jpg")
    val bitmap = draw(path, orientation, StampLayout(metadata, note, options))
    try {
      file.outputStream().use { writeJpeg(bitmap, options, it) }
      // The saved pixels are upright, so EXIF must describe the upright dimensions.
      val savedExif = ExifInterface(file.absolutePath)
      for (tag in preservedTags) exif.getAttribute(tag)?.let { savedExif.setAttribute(tag, it) }
      savedExif.setAttribute(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL.toString())
      savedExif.setAttribute(ExifInterface.TAG_IMAGE_WIDTH, bitmap.width.toString())
      savedExif.setAttribute(ExifInterface.TAG_IMAGE_LENGTH, bitmap.height.toString())
      savedExif.setAttribute(ExifInterface.TAG_PIXEL_X_DIMENSION, bitmap.width.toString())
      savedExif.setAttribute(ExifInterface.TAG_PIXEL_Y_DIMENSION, bitmap.height.toString())
      savedExif.saveAttributes()
      return mapOf("uri" to Uri.fromFile(file).toString(), "width" to bitmap.width, "height" to bitmap.height)
    } catch (error: Throwable) {
      file.delete()
      throw error
    } finally {
      bitmap.recycle()
    }
  }

  fun countNoteLines(note: String, options: Map<String, Double>): Int = textLayout(note, options).lineCount

  private fun capturePath(uri: String): String {
    val parsed = Uri.parse(uri)
    require(parsed.scheme == "file") { "A local capture is required" }
    return requireNotNull(parsed.path)
  }

  private fun writeJpeg(bitmap: Bitmap, options: Map<String, Double>, stream: OutputStream) {
    check(bitmap.compress(Bitmap.CompressFormat.JPEG, options.getValue("jpegQuality").roundToInt(), stream)) {
      "Cannot write stamped JPEG"
    }
  }

  private fun draw(path: String, orientation: Int, stamp: StampLayout): Bitmap {
    val source = requireNotNull(BitmapFactory.decodeFile(path)) { "Cannot decode capture" }
    var output: Bitmap? = null
    try {
      val swapped = orientation in 5..8
      val width = if (swapped) source.height else source.width
      val height = if (swapped) source.width else source.height
      val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      output = bitmap
      val canvas = Canvas(bitmap)
      canvas.drawBitmap(source, orientationMatrix(orientation, source.width, source.height), Paint(Paint.FILTER_BITMAP_FLAG))
      stamp.draw(canvas, width, height)
      return bitmap
    } catch (error: Throwable) {
      output?.recycle()
      throw error
    } finally {
      source.recycle()
    }
  }

  private fun textLayout(text: String, options: Map<String, Double>): StaticLayout {
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.BLACK
      textSize = (LAYOUT_SIZE * options.getValue("fontFraction")).toFloat()
      typeface = Typeface.create("sans-serif", Typeface.NORMAL)
    }
    val width = (LAYOUT_SIZE * (options.getValue("maxBoxWidthFraction") - 2 * options.getValue("paddingFraction"))).roundToInt()
    return StaticLayout.Builder.obtain(text, 0, text.length, paint, width)
      .setAlignment(Layout.Alignment.ALIGN_NORMAL)
      .setTextDirection(TextDirectionHeuristics.LTR)
      .setLineSpacing(0f, options.getValue("lineSpacing").toFloat())
      .build()
  }

  private class StampLayout(metadata: String, noteText: String, options: Map<String, Double>) {
    private val details = textLayout(metadata, options)
    private val note = textLayout(noteText, options)
    private val padding = LAYOUT_SIZE * options.getValue("paddingFraction").toFloat()
    private val inset = LAYOUT_SIZE * options.getValue("insetFraction").toFloat()
    private val height = details.height + note.height + 2 * padding
    private val width = maxOf(lineWidth(details), lineWidth(note)) + 2 * padding
    private val background = Paint().apply {
      color = Color.WHITE
      alpha = (255 * options.getValue("backgroundOpacity")).roundToInt()
    }

    fun draw(canvas: Canvas, imageWidth: Int, imageHeight: Int) {
      // Older queued notes can exceed the current editor limit. Fit them without losing text.
      val scale = minOf(minOf(imageWidth, imageHeight) / LAYOUT_SIZE, imageHeight / (height + 2 * inset))
      canvas.save()
      canvas.translate(inset * scale, imageHeight - (height + inset) * scale)
      canvas.scale(scale, scale)
      canvas.drawRect(0f, 0f, width, height, background)
      canvas.translate(padding, padding)
      details.draw(canvas)
      canvas.translate(0f, details.height.toFloat())
      note.draw(canvas)
      canvas.restore()
    }

    private fun lineWidth(layout: StaticLayout): Float =
      (0 until layout.lineCount).maxOf { layout.getLineWidth(it) }
  }

  private fun orientationMatrix(orientation: Int, width: Int, height: Int) = Matrix().apply {
    val w = width.toFloat()
    val h = height.toFloat()
    val values = when (orientation) {
      2 -> floatArrayOf(-1f, 0f, w, 0f, 1f, 0f, 0f, 0f, 1f)
      3 -> floatArrayOf(-1f, 0f, w, 0f, -1f, h, 0f, 0f, 1f)
      4 -> floatArrayOf(1f, 0f, 0f, 0f, -1f, h, 0f, 0f, 1f)
      5 -> floatArrayOf(0f, 1f, 0f, 1f, 0f, 0f, 0f, 0f, 1f)
      6 -> floatArrayOf(0f, -1f, h, 1f, 0f, 0f, 0f, 0f, 1f)
      7 -> floatArrayOf(0f, -1f, h, -1f, 0f, w, 0f, 0f, 1f)
      8 -> floatArrayOf(0f, 1f, 0f, -1f, 0f, w, 0f, 0f, 1f)
      else -> floatArrayOf(1f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 1f)
    }
    setValues(values)
  }

  private val preservedTags = listOf(
    ExifInterface.TAG_MAKE, ExifInterface.TAG_MODEL, ExifInterface.TAG_DATETIME,
    ExifInterface.TAG_DATETIME_ORIGINAL, ExifInterface.TAG_DATETIME_DIGITIZED,
    ExifInterface.TAG_EXPOSURE_TIME, ExifInterface.TAG_F_NUMBER, ExifInterface.TAG_FOCAL_LENGTH,
    ExifInterface.TAG_GPS_LATITUDE, ExifInterface.TAG_GPS_LATITUDE_REF,
    ExifInterface.TAG_GPS_LONGITUDE, ExifInterface.TAG_GPS_LONGITUDE_REF,
    ExifInterface.TAG_GPS_ALTITUDE, ExifInterface.TAG_GPS_ALTITUDE_REF,
    ExifInterface.TAG_GPS_TIMESTAMP, ExifInterface.TAG_GPS_DATESTAMP,
    ExifInterface.TAG_GPS_IMG_DIRECTION, ExifInterface.TAG_GPS_IMG_DIRECTION_REF
  )
}
