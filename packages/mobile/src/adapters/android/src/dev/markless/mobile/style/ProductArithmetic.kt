package dev.markless.mobile.style

import dev.markless.mobile.core.Json
import dev.markless.mobile.core.MarklessDecodeError
import dev.markless.mobile.core.arr
import dev.markless.mobile.core.field
import dev.markless.mobile.core.num
import dev.markless.mobile.core.obj
import dev.markless.mobile.core.only

/**
 * A factored page's product as the build writes it when it is arithmetic: combination a is a mixed-radix number of its states'
 * values (the first state's the most significant digit), so the combination a state change reaches is computed, and each
 * table's entry is looked up from the values of the states it depends on.
 */
/** A `next` table whose combinations are numbered by their states' values: [combination] is the one at those value indices. */
interface NumberedCombinations {
	fun combination(digits: List<Int>): Int?
}

class ProductArithmetic private constructor(private val radix: IntArray, private val tables: List<Pair<IntArray, IntArray>>) {
	private val stride = IntArray(radix.size).also { s -> for (i in radix.indices.reversed()) s[i] = if (i == radix.size - 1) 1 else s[i + 1] * radix[i + 1] }
	val count = product(radix.asList())

	private fun digit(a: Int, s: Int) = a / stride[s] % radix[s]

	/** Each combination's entry of every table. */
	val tuples: List<List<Int>> = object : AbstractList<List<Int>>() {
		override val size get() = count

		override fun get(index: Int): List<Int> {
			if (index !in 0 until count) throw IndexOutOfBoundsException("combination $index of $count")
			return tables.map { (states, entries) -> entries[states.fold(0) { m, s -> m * radix[s] + digit(index, s) }] }
		}
	}

	/** The combination each state change reaches: combination a with state s taking value v. */
	val next: List<List<List<Int>>> = object : AbstractList<List<List<Int>>>(), NumberedCombinations {
		override fun combination(digits: List<Int>): Int? = if (digits.size != radix.size) null else digits.indices.sumOf { digits[it] * stride[it] }

		override val size get() = count

		override fun get(index: Int): List<List<Int>> {
			if (index !in 0 until count) throw IndexOutOfBoundsException("combination $index of $count")
			return radix.indices.map { s -> (0 until radix[s]).map { v -> index + (v - digit(index, s)) * stride[s] } }
		}
	}

	companion object {
		/** A product too large to number in an Int is refused, not wrapped around. */
		private fun product(factors: List<Int>): Int = factors.fold(1) { n, r ->
			try {
				Math.multiplyExact(n, r)
			} catch (_: ArithmeticException) {
				throw MarklessDecodeError("a factored page has more combinations than a phone can number")
			}
		}

		fun read(v: Json, radix: List<Int>, tableSizes: List<Int>, at: String): ProductArithmetic {
			if (radix.any { it < 1 }) throw MarklessDecodeError("$at: a state has no values")
			product(radix)
			val tables = v.arr("$at.tables").mapIndexed { k, t ->
				val what = "$at.tables[$k]"
				val o = t.obj(what)
				o.only(setOf("states", "entries"), what)
				val states = o.field("states", what).arr("$what.states").map { it.num("$what.states[]").toInt() }.toIntArray()
				if (states.any { it !in radix.indices } || states.toSet().size != states.size) throw MarklessDecodeError("$what.states names a state the product has not")
				val entries = o.field("entries", what).arr("$what.entries").map { it.num("$what.entries[]").toInt() }.toIntArray()
				val size = product(states.map { radix[it] })
				if (entries.size != size) throw MarklessDecodeError("$what has ${entries.size} entries for its states' $size values")
				if (k >= tableSizes.size || entries.any { it !in 0 until tableSizes[k] }) throw MarklessDecodeError("$what names an entry its table does not have")
				states to entries
			}
			if (tables.size != tableSizes.size) throw MarklessDecodeError("$at.tables has ${tables.size} tables; the page has ${tableSizes.size}")
			return ProductArithmetic(radix.toIntArray(), tables)
		}
	}
}
