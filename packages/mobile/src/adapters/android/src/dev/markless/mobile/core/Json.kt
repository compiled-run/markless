package dev.markless.mobile.core

class MarklessDecodeError(message: String) : RuntimeException(message)

sealed interface Json {
	data class Obj(val fields: LinkedHashMap<String, Json>) : Json
	data class Arr(val items: List<Json>) : Json
	data class Str(val value: String) : Json
	data class Num(val value: Double) : Json
	data class Bool(val value: Boolean) : Json
	data object Null : Json

	companion object {
		/** Reads the UTF-8 bytes as they are: a large style file is never held a second time as a String. */
		fun parse(bytes: ByteArray): Json = Parser(bytes).document()
		fun parse(text: String): Json = Parser(text.toByteArray(Charsets.UTF_8)).document()
	}
}

private class Parser(private val bytes: ByteArray) {
	private var i = 0
	private val length = bytes.size

	// JSON's own characters are ASCII; a byte of a multi-byte UTF-8 character is never one of them.
	private fun at(k: Int): Char = (bytes[k].toInt() and 0xFF).toChar()

	fun document(): Json {
		val v = value()
		space()
		if (i != length) fail("trailing data")
		return v
	}

	private fun fail(what: String): Nothing = throw MarklessDecodeError("invalid JSON at offset $i: $what")

	private fun space() {
		while (i < length && (at(i) == ' ' || at(i) == '\n' || at(i) == '\r' || at(i) == '\t')) i++
	}

	private fun value(): Json {
		space()
		if (i >= length) fail("unexpected end")
		return when (at(i)) {
			'{' -> obj()
			'[' -> arr()
			'"' -> Json.Str(str())
			't' -> word("true", Json.Bool(true))
			'f' -> word("false", Json.Bool(false))
			'n' -> word("null", Json.Null)
			else -> num()
		}
	}

	private fun word(w: String, v: Json): Json {
		if (i + w.length > length || w.indices.any { at(i + it) != w[it] }) fail("expected $w")
		i += w.length
		return v
	}

	private fun obj(): Json {
		i++
		val fields = LinkedHashMap<String, Json>()
		space()
		if (i < length && at(i) == '}') { i++; return Json.Obj(fields) }
		while (true) {
			space()
			if (i >= length || at(i) != '"') fail("expected key")
			val k = key()
			if (fields.containsKey(k)) fail("duplicate key $k")
			space()
			if (i >= length || at(i) != ':') fail("expected :")
			i++
			fields[k] = value()
			space()
			if (i >= length) fail("unexpected end")
			if (at(i) == ',') { i++; continue }
			if (at(i) == '}') { i++; return Json.Obj(fields) }
			fail("expected , or }")
		}
	}

	private fun arr(): Json {
		i++
		val items = ArrayList<Json>()
		space()
		if (i < length && at(i) == ']') { i++; return Json.Arr(items) }
		while (true) {
			items.add(value())
			space()
			if (i >= length) fail("unexpected end")
			if (at(i) == ',') { i++; continue }
			if (at(i) == ']') { i++; return Json.Arr(items) }
			fail("expected , or ]")
		}
	}

	// Style files repeat a few hundred keys thousands of times: each plain ASCII key is made once, by its bytes' hash.
	private val keys = arrayOfNulls<String>(1024)

	private fun key(): String {
		val start = i + 1
		var k = start
		var h = 0
		while (k < length) {
			val c = bytes[k].toInt()
			if (c == '"'.code || c == '\\'.code || c < ' '.code) break
			h = 31 * h + c
			k++
		}
		if (k >= length || bytes[k].toInt() != '"'.code) return str()
		val n = k - start
		val slot = (h xor (h ushr 10)) and (keys.size - 1)
		val kept = keys[slot]
		i = k + 1
		if (kept != null && kept.length == n && (0 until n).all { kept[it].code == bytes[start + it].toInt() }) return kept
		return String(bytes, start, n, Charsets.ISO_8859_1).also { keys[slot] = it }
	}

	private fun str(): String {
		i++
		val first = i
		var ascii = true
		while (i < length) {
			val c = bytes[i].toInt()
			if (c == '"'.code || c == '\\'.code || (c >= 0 && c < ' '.code)) break
			if (c < 0) ascii = false
			i++
		}
		// No escape: the string is its bytes.
		if (i < length && bytes[i].toInt() == '"'.code) return String(bytes, first, i++ - first, if (ascii) Charsets.ISO_8859_1 else Charsets.UTF_8)
		i = first
		val b = StringBuilder()
		while (true) {
			// A run of plain bytes is decoded as UTF-8 at once.
			val run = i
			while (i < length && at(i) != '"' && at(i) != '\\' && at(i) >= ' ') i++
			if (i > run) b.append(String(bytes, run, i - run, Charsets.UTF_8))
			if (i >= length) fail("unterminated string")
			val c = at(i++)
			when {
				c == '"' -> return b.toString()
				c == '\\' -> {
					if (i >= length) fail("bad escape")
					when (val e = at(i++)) {
						'"' -> b.append('"'); '\\' -> b.append('\\'); '/' -> b.append('/')
						'b' -> b.append('\b'); 'f' -> b.append('\u000C'); 'n' -> b.append('\n')
						'r' -> b.append('\r'); 't' -> b.append('\t')
						'u' -> {
							if (i + 4 > length) fail("bad unicode escape")
							b.append(String(bytes, i, 4, Charsets.ISO_8859_1).toIntOrNull(16)?.toChar() ?: fail("bad unicode escape"))
							i += 4
						}
						else -> fail("bad escape \\$e")
					}
				}
				else -> fail("control character in string")
			}
		}
	}

	private fun digit(k: Int) = k < length && at(k) in '0'..'9'

	private fun num(): Json {
		val start = i
		if (i < length && at(i) == '-') i++
		if (!digit(i)) fail("expected value")
		if (at(i) == '0') i++ else while (digit(i)) i++
		val negative = at(start) == '-'
		val intEnd = i
		if (i < length && at(i) == '.') { i++; if (!digit(i)) fail("bad number"); while (digit(i)) i++ }
		// Up to 15 digits and no exponent: the digits as an integer over a power of ten, both exact as Doubles, divide to the same
		// correctly rounded Double toDouble gives, without making a string.
		if (i >= length || (at(i) != 'e' && at(i) != 'E')) {
			val fraction = if (i > intEnd) i - intEnd - 1 else 0
			val digits = intEnd - start - (if (negative) 1 else 0) + fraction
			if (digits <= 15) {
				var whole = 0L
				for (k in (if (negative) start + 1 else start) until i) if (k != intEnd) whole = whole * 10 + (bytes[k] - '0'.code.toByte())
				val v = if (fraction == 0) whole.toDouble() else whole.toDouble() / TENS[fraction]
				return Json.Num(if (negative) -v else v)
			}
		}
		if (i < length && (at(i) == 'e' || at(i) == 'E')) {
			i++
			if (i < length && (at(i) == '+' || at(i) == '-')) i++
			if (!digit(i)) fail("bad number")
			while (digit(i)) i++
		}
		return Json.Num(String(bytes, start, i - start, Charsets.ISO_8859_1).toDouble())
	}
}

private val TENS = doubleArrayOf(1.0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15)

fun Json.obj(what: String): Map<String, Json> = (this as? Json.Obj)?.fields ?: throw MarklessDecodeError("$what must be an object")
fun Json.arr(what: String): List<Json> = (this as? Json.Arr)?.items ?: throw MarklessDecodeError("$what must be an array")
fun Json.str(what: String): String = (this as? Json.Str)?.value ?: throw MarklessDecodeError("$what must be a string")
fun Json.num(what: String): Double = (this as? Json.Num)?.value ?: throw MarklessDecodeError("$what must be a number")
fun Json.bool(what: String): Boolean = (this as? Json.Bool)?.value ?: throw MarklessDecodeError("$what must be true or false")

fun Map<String, Json>.field(name: String, what: String): Json = this[name] ?: throw MarklessDecodeError("$what is missing \"$name\"")

fun Map<String, Json>.only(allowed: Set<String>, what: String) {
	for (k in keys) if (k !in allowed) throw MarklessDecodeError("$what has unknown field \"$k\"")
}

fun jsonString(value: String): String {
	val b = StringBuilder("\"")
	for (c in value) {
		when {
			c == '"' -> b.append("\\\"")
			c == '\\' -> b.append("\\\\")
			c == '\n' -> b.append("\\n")
			c == '\r' -> b.append("\\r")
			c == '\t' -> b.append("\\t")
			c == '\b' -> b.append("\\b")
			c == '\u000C' -> b.append("\\f")
			c < ' ' -> b.append("\\u").append(String.format("%04x", c.code))
			else -> b.append(c)
		}
	}
	return b.append('"').toString()
}

/** A JSON number's text: whole numbers without a fraction. */
fun jsonNumber(value: Double): String {
	if (value.isNaN() || value.isInfinite()) throw MarklessDecodeError("$value is not a JSON number")
	return if (value == Math.rint(value) && Math.abs(value) < 1e15) value.toLong().toString() else value.toString()
}

/** This value as JSON text. */
fun Json.text(): String = StringBuilder().also { write(this, it) }.toString()

private fun write(v: Json, out: StringBuilder) {
	when (v) {
		is Json.Obj -> {
			out.append('{')
			for ((n, e) in v.fields.entries.withIndex()) {
				if (n > 0) out.append(',')
				out.append(jsonString(e.key)).append(':')
				write(e.value, out)
			}
			out.append('}')
		}
		is Json.Arr -> {
			out.append('[')
			for ((n, x) in v.items.withIndex()) {
				if (n > 0) out.append(',')
				write(x, out)
			}
			out.append(']')
		}
		is Json.Str -> out.append(jsonString(v.value))
		is Json.Num -> out.append(jsonNumber(v.value))
		is Json.Bool -> out.append(v.value)
		Json.Null -> out.append("null")
	}
}
