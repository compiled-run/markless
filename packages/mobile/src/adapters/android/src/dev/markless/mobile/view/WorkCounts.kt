package dev.markless.mobile.view

import android.app.Activity
import android.content.Intent
import android.os.Looper
import java.io.File

/**
 * The host's running totals since its process started: the work a phone app's speed budget limits, and the events that name
 * what a step of a journey did. The phone runner reads them after every step (the `markless-counts` extra).
 */
object WorkCounts {
	enum class Work(val key: String) {
		/** A call into Dragon's layout: of a page's entries, or of its rows. */
		DragonCalls("dragonCalls"),
		/** A route's styles read and decoded for a screen that asked for them: at most once per route while the app runs. */
		StyleFiles("styleFiles"),
	}

	enum class Event(val key: String) {
		/** A screen built for a route. */
		Pages("pages"),
		/** An answer arriving for a request the page made (a fetch, a device call). */
		Data("data"),
	}

	const val COUNTS = "markless-counts"
	private val work = IntArray(Work.entries.size)
	private val events = IntArray(Event.entries.size)
	/** markless-counts.json, once a launch with the [COUNTS] extra has the totals written there. */
	private var file: File? = null
	private var written = ""

	@Synchronized fun count(kind: Work) {
		work[kind.ordinal]++
	}

	@Synchronized fun saw(event: Event) {
		events[event.ordinal]++
	}

	@Synchronized fun json(): String {
		val work = Work.entries.joinToString(",") { "\"${it.key}\":${work[it.ordinal]}" }
		val events = Event.entries.joinToString(",") { "\"${it.key}\":${events[it.ordinal]}" }
		return "{\"process\":${android.os.Process.myPid()},\"work\":{$work},\"events\":{$events}}"
	}

	/** Launched with the [COUNTS] extra: the totals are written each time the main thread goes idle after they changed. */
	fun writeFor(activity: Activity) {
		if (file != null || !activity.intent.flag(COUNTS)) return
		val to = File(activity.getExternalFilesDir(null) ?: return, "markless-counts.json").also { file = it }
		Looper.getMainLooper().queue.addIdleHandler {
			val text = json()
			if (text != written) {
				written = text
				val partial = File(to.parentFile, "${to.name}.partial")
				partial.writeText(text)
				partial.renameTo(to)
			}
			true
		}
	}
}

/** A launch argument that is on: the text `true` (Maestro's launch arguments, adb's `--es`) or a boolean (adb's `--ez`). */
fun Intent.flag(name: String): Boolean {
	@Suppress("DEPRECATION")
	val value = extras?.get(name)
	return value == true || value == "true"
}
