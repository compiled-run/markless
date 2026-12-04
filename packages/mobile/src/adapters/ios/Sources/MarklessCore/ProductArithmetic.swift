import Foundation

/// The combination each state change reaches, by combination, state and value: a table the export stores, or a factored
/// page's product the build wrote as arithmetic.
public struct NextTable: RandomAccessCollection, ExpressibleByArrayLiteral, Sendable {
	private enum Store: Sendable {
		case rows([[[Int]]])
		case arithmetic(ProductArithmetic)
	}

	private let store: Store

	public init(_ rows: [[[Int]]]) { store = .rows(rows) }
	public init(arrayLiteral rows: [[Int]]...) { store = .rows(rows) }
	init(_ arithmetic: ProductArithmetic) { store = .arithmetic(arithmetic) }

	public var startIndex: Int { 0 }
	public var endIndex: Int {
		switch store {
		case let .rows(rows): rows.count
		case let .arithmetic(product): product.count
		}
	}

	public subscript(a: Int) -> [[Int]] {
		switch store {
		case let .rows(rows): rows[a]
		case let .arithmetic(product): product.row(a)
		}
	}
}

/// Each combination's entry per table: the export's stored list, or computed from a product written as arithmetic.
struct ProductTuples: RandomAccessCollection, Sendable {
	private let rows: [[Int]]?
	private let arithmetic: ProductArithmetic?

	init(_ rows: [[Int]]) {
		self.rows = rows
		arithmetic = nil
	}

	init(_ arithmetic: ProductArithmetic) {
		rows = nil
		self.arithmetic = arithmetic
	}

	var startIndex: Int { 0 }
	var endIndex: Int { rows?.count ?? arithmetic!.count }
	subscript(a: Int) -> [Int] { rows?[a] ?? arithmetic!.tuple(a) }
}

/// A factored page's product as the build writes it when it is arithmetic: combination a is a mixed-radix number of its
/// states' values (the first state's the most significant digit), so the combination a state change reaches is computed, and
/// each table's entry is looked up from the values of the states it depends on (`tables[k].states`, then `entries`).
struct ProductArithmetic: Sendable {
	let radix: [Int]
	let stride: [Int]
	let tables: [(states: [Int], entries: [Int])]
	let count: Int

	init(_ reader: Reader, radix: [Int], tableSizes: [Int]) throws {
		self.radix = radix
		var stride = Array(repeating: 1, count: radix.count)
		for s in radix.indices.reversed().dropFirst() { stride[s] = stride[s + 1] * radix[s + 1] }
		self.stride = stride
		count = radix.reduce(1, *)
		guard radix.allSatisfy({ $0 > 0 }) else { throw reader.fail("a state has no values") }
		let tables = try reader.array().map { table -> (states: [Int], entries: [Int]) in
			let t = try table.object(["states", "entries"])
			let states = try t["states"].array().map { Int(try $0.number()) }
			guard states.allSatisfy(radix.indices.contains), Set(states).count == states.count else { throw table.fail("names a state the product has not") }
			let entries = try t["entries"].array().map { Int(try $0.number()) }
			let size = states.reduce(1) { $0 * radix[$1] }
			guard entries.count == size else { throw table.fail("has \(entries.count) entries for its states' \(size) values") }
			return (states, entries)
		}
		guard tables.count == tableSizes.count else { throw reader.fail("\(tables.count) tables; the page has \(tableSizes.count)") }
		for (k, table) in tables.enumerated() where !table.entries.allSatisfy(tableSizes[k] > 0 ? (0..<tableSizes[k]).contains : { _ in false }) {
			throw reader.fail("table \(k) names an entry it does not have")
		}
		self.tables = tables
	}

	func digit(_ a: Int, _ s: Int) -> Int { a / stride[s] % radix[s] }

	/// Each table's entry for combination `a`.
	func tuple(_ a: Int) -> [Int] {
		tables.map { table in table.entries[table.states.reduce(0) { $0 * radix[$1] + digit(a, $1) }] }
	}

	/// The combination `a` reaches when state s takes each of its values.
	func row(_ a: Int) -> [[Int]] {
		radix.indices.map { s in (0..<radix[s]).map { v in a + (v - digit(a, s)) * stride[s] } }
	}
}
