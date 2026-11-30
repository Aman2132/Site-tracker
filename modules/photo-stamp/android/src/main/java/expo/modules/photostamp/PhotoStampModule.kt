package expo.modules.photostamp

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PhotoStampModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PhotoStamp")

    // The full-resolution JPEG stays on disk.
    AsyncFunction("renderAsync") { uri: String, metadata: String, note: String, options: Map<String, Double> ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      PhotoStampRenderer.render(uri, metadata, note, options, context.cacheDir)
    }

    AsyncFunction("countNoteLinesAsync") { note: String, options: Map<String, Double> ->
      PhotoStampRenderer.countNoteLines(note, options)
    }
  }
}
