package dev.markless.mobile.view

import dev.markless.mobile.core.Json
import dev.markless.mobile.core.text
import dev.markless.mobile.style.LayoutPlan
import dev.markless.mobile.style.SystemFace
import java.io.File
import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Method
import java.nio.ByteBuffer

/**
 * Shapes a row's text as Dragon's build shapes an Android system face (parity/src/system-fonts/provider.ts androidSystemFonts):
 * HarfBuzz through Dragon's shim (`libdragon_hb.so`, found by name as the translated harness is) over `/system/fonts/<file>` at
 * the instance the build measured. An author face's file ([authored], its bytes by id) goes through the same HarfBuzz at its
 * default instance, as Dragon's build shapes it. A face that is neither is refused by name.
 */
class RowShaper(private val faces: Map<String, SystemFace>, private val authored: (String) -> ByteArray? = { null }) {
	private val shaper: Long = call(HarfBuzz.shaperCreate) as Long
	/** Why the last call was refused, kept because the translated harness reports any error only as ["threw"]. */
	var refused: String? = null
		private set
	/** Whether a call asked for a face the export gives no system font for, as a web font's. */
	var unshapedFace = false

	private fun refuse(why: String): Nothing {
		refused = why
		throw IllegalStateException(why)
	}

	private fun fontAt(id: String, size: Double): Long = synchronized(Opened) {
		Opened.fonts.getOrPut("$id@$size") {
			val face = when (val opened = openFace(id, faces, authored)) {
				is Opening.Face -> opened
				Opening.NoFile -> { unshapedFace = true; refuse("a row's text in $id, which this host does not shape on the phone yet") }
				is Opening.Refused -> refuse(opened.why)
			}
			val system = faces[id] ?: return@getOrPut (call(HarfBuzz.fontCreate, face.handle, size.toFloat(), size.toFloat(), 400f, 100f, 0f, false, null, null) as Long)
				.also { if (it == 0L) refuse("HarfBuzz cannot make $id at $size px") }
			val instance = androidInstance(system.axes, face.axes)
			val rest = instance.filterKeys { it != "wght" && it != "wdth" && it != "slnt" }
			val tags = rest.keys.map { tag(it) }.toIntArray()
			val values = rest.values.map { it.toFloat() }.toFloatArray()
			(call(
				HarfBuzz.fontCreate, face.handle, size.toFloat(), size.toFloat(), (instance["wght"] ?: 400.0).toFloat(), (instance["wdth"] ?: 100.0).toFloat(),
				(-(instance["slnt"] ?: 0.0)).toFloat(), false, if (tags.isEmpty()) null else tags, if (values.isEmpty()) null else values,
			) as Long).also { if (it == 0L) refuse("HarfBuzz cannot make $id at $size px") }
		}
	}

	/** Dragon's GlyphShaper call: glyph records (7 numbers per glyph) for text[start, end) in `face` at `size` device px. */
	fun shape(face: String, size: Double, text: String, start: Int, end: Int, script: String, rtl: Boolean, language: String, features: List<Double>): List<Double> {
		val glyphs = call(HarfBuzz.shapeCall, shaper, fontAt(face, size), text, start, end - start, tag(script), rtl, language, if (features.isEmpty()) null else features.map { it.toInt() }.toIntArray()) as IntArray?
			?: refuse("HarfBuzz ran out of memory shaping a row's text")
		return glyphs.map { it.toDouble() }
	}

	/** Dragon's shim, loaded once for the process. */
	private object HarfBuzz {
		private val hb: Class<*> = Class.forName("dev.dragon.text.DragonHB").also { System.loadLibrary("dragon_hb") }
		private fun method(name: String): Method = hb.methods.first { it.name == name }
		val faceCreate = method("faceCreate")
		val fontCreate = method("fontCreate")
		val shaperCreate = method("shaperCreate")
		val shapeCall = method("shape")
		val fontDestroy = method("fontDestroy")
		val shaperDestroy = method("shaperDestroy")
	}

	/** What opening a face for shaping gave: HarfBuzz's face and its variation axes, no file to open, or a refusal by name. */
	private sealed interface Opening {
		class Face(val handle: Long, val axes: List<DoubleArray>) : Opening
		data object NoFile : Opening
		class Refused(val why: String) : Opening
	}

	/** The faces and fonts opened for shaping, kept for the process and shared by every page's shaper; read and written under its lock. */
	private object Opened {
		/** By `/system/fonts` file and face index, or by an author face's id (its file's sha256). */
		val faces = HashMap<String, Opening.Face>()
		/** By face id and size. */
		val fonts = HashMap<String, Long>()
	}

	companion object {
		fun tag(s: String): Int = (s[0].code shl 24) or (s[1].code shl 16) or (s[2].code shl 8) or s[3].code

		/** The key face [id] is kept by in [Opened]: its `/system/fonts` file and face index, or an author face's own id. */
		private fun keyOf(id: String, faces: Map<String, SystemFace>): String = faces[id]?.let { "${it.file}#${it.index}" } ?: id

		/** Face [id] opened once for the process: a system face from `/system/fonts`, else an author face from [authored]'s bytes. */
		private fun openFace(id: String, faces: Map<String, SystemFace>, authored: (String) -> ByteArray?): Opening = synchronized(Opened) {
			val system = faces[id]
			val key = keyOf(id, faces)
			Opened.faces[key]?.let { return it }
			val bytes = if (system == null) authored(id) ?: return Opening.NoFile else File("/system/fonts", system.file).readBytes()
			val axes = fvarAxes(bytes, system?.index ?: 0)
			if (system == null && axes.isNotEmpty()) return Opening.Refused("a row's text in the variable author face $id, whose instance this host does not pick yet")
			val handle = call(HarfBuzz.faceCreate, bytes, system?.index ?: 0) as Long
			if (handle == 0L) return Opening.Refused(if (system == null) "HarfBuzz cannot read the author face $id" else "HarfBuzz cannot read /system/fonts/${system.file}")
			Opening.Face(handle, axes).also { Opened.faces[key] = it }
		}

		/**
		 * Opens the faces a page names ([ids], the build's list) off the main thread and shapes a few letters in each, so the page's
		 * first row text does not pay HarfBuzz's first face, font and shape. A face that cannot be opened is left for the shaper to refuse.
		 */
		fun openAhead(ids: List<String>, faces: Map<String, SystemFace>, authored: (String) -> ByteArray?) {
			if (ids.isEmpty()) return
			opener.execute {
				for (id in ids) try {
					if (synchronized(Opened) { keyOf(id, faces) in Opened.faces }) continue
					val face = openFace(id, faces, authored) as? Opening.Face ?: continue
					val font = call(HarfBuzz.fontCreate, face.handle, 16f, 16f, 400f, 100f, 0f, false, null, null) as Long
					if (font == 0L) continue
					val shaper = call(HarfBuzz.shaperCreate) as Long
					if (shaper != 0L) {
						call(HarfBuzz.shapeCall, shaper, font, "Aa 09", 0, 5, tag("Latn"), false, "en", null)
						call(HarfBuzz.shaperDestroy, shaper)
					}
					call(HarfBuzz.fontDestroy, font)
				} catch (_: Exception) {
				} catch (_: LinkageError) {
					// A host built without Dragon's shim has no HarfBuzz to open faces with; its rows are never shaped.
					return@execute
				}
			}
		}

		private val opener = java.util.concurrent.Executors.newSingleThreadExecutor { r ->
			Thread({ android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_BACKGROUND); r.run() }, "markless-faces").apply { isDaemon = true }
		}

		private fun call(m: Method, vararg args: Any?): Any? = try {
			m.invoke(null, *args)
		} catch (e: InvocationTargetException) {
			throw e.cause ?: e
		}

		private fun tagOf(n: Int): String = String(charArrayOf(((n ushr 24) and 255).toChar(), ((n ushr 16) and 255).toChar(), ((n ushr 8) and 255).toChar(), (n and 255).toChar()))

		/** A variable font's axes (its fvar table): tag, min, default, max; none for a static font. */
		fun fvarAxes(bytes: ByteArray, index: Int): List<DoubleArray> {
			val d = ByteBuffer.wrap(bytes)
			val collection = d.getInt(0) == 0x74746366
			val at = if (collection) d.getInt(12 + 4 * index) else 0
			val n = d.getShort(at + 4).toInt() and 0xffff
			for (i in 0 until n) {
				val o = at + 12 + i * 16
				if (tagOf(d.getInt(o)) != "fvar") continue
				val fvar = d.getInt(o + 8)
				val axesAt = fvar + (d.getShort(fvar + 4).toInt() and 0xffff)
				val count = d.getShort(fvar + 8).toInt() and 0xffff
				val size = d.getShort(fvar + 10).toInt() and 0xffff
				return (0 until count).map { k ->
					val a = axesAt + k * size
					doubleArrayOf(d.getInt(a).toDouble(), d.getInt(a + 4) / 65536.0, d.getInt(a + 8) / 65536.0, d.getInt(a + 12) / 65536.0)
				}
			}
			return emptyList()
		}

		/** Every axis as the build shapes it: fonts.xml's value, else wght 400, wdth 100, slnt 0 or the axis default, clamped. */
		fun androidInstance(axes: Map<String, Double>, fvar: List<DoubleArray>): Map<String, Double> {
			val request = mapOf("wght" to 400.0, "wdth" to 100.0, "slnt" to 0.0)
			return fvar.associate { a ->
				val tag = tagOf(a[0].toInt())
				tag to maxOf(a[1], minOf(a[3], axes[tag] ?: request[tag] ?: a[2]))
			}
		}

		/**
		 * Dragon's translated `runMarklessRowsLayoutInSession` with a shaper, when the app is built with Dragon's engine and shim: the
		 * plan read once and the page's session ([MarklessHost.keptPlan]), each layout sending only its own line.
		 */
		fun rowsLayout(shaper: RowShaper): ((LayoutPlan, String) -> String)? = try {
			val run = Class.forName("dev.dragon.layout.HarnessKt").getMethod("harness_runMarklessRowsLayoutInSession", String::class.java, Class.forName("dev.dragon.layout.MarklessSession"), Class.forName("dev.dragon.layout.GlyphShaper"))
			({ plan: LayoutPlan, line: String ->
				val page = MarklessHost.keptPlan(plan)
				synchronized(page) {
					shaper.refused = null
					page.shaping = shaper
					val out = try {
						run.invoke(null, line, page.session, page.shaper) as String
					} catch (e: InvocationTargetException) {
						throw e.cause ?: e
					} finally {
						page.shaping = null
					}
					val why = shaper.refused
					if (why == null) out else {
						// The session kept the refused layout's answer, which no longer names the reason: a new session lays it out again.
						page.renew()
						"[\"harness-error\",${Json.Str(why).text()}]"
					}
				}
			})
		} catch (_: ClassNotFoundException) {
			null
		}

		/**
		 * The page's one Dragon `GlyphShaper`: the session keeps the rows answers it made with one shaper, so each rows layout shapes
		 * through this one, bound to that layout's [RowShaper] ([DragonPage.shaping]) only while it runs.
		 */
		fun glyphShaper(page: DragonPage): Any {
			val shape: (String, Double, String, Double, Double, String, Boolean, String, ArrayList<Double>) -> ArrayList<Double> =
				{ face, size, text, start, end, script, rtl, language, features ->
					val shaper = page.shaping ?: throw MarklessHostError("a row was shaped outside its layout")
					ArrayList(shaper.shape(face, size, text, start.toInt(), end.toInt(), script, rtl, language, features))
				}
			// A row's text the build did not record falls back nowhere: its code point stays refused by name.
			val fallback: (String, String, Double, Double, String, String) -> String = { _, _, _, _, _, _ -> "" }
			return Class.forName("dev.dragon.layout.GlyphShaper").constructors.first().newInstance(shape, fallback)
		}
	}
}
