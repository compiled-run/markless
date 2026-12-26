/// The values a row's `class` or `ui-*` binding can give, as the style input lists them (style-input.ts `rowAttributeOptions`):
/// literals chosen by conditions, or a field of the row's item whose values its list lists, in first-seen order; nil for any
/// other binding.
public func rowAttributeOptions(
	_ name: String, _ expr: NativeExpr, booleanCells: Set<String> = [], itemValues: (NativeExpr) -> [NativeValue]? = { _ in nil }
) -> [String?]? {
	if givesBoolean(expr, booleanCells) {
		let options = [marklessAttributeValue(name, .bool(true)), marklessAttributeValue(name, .bool(false))]
		return options[0] == options[1] ? [options[0]] : options
	}
	switch expr {
	case let .literal(value):
		return [marklessAttributeValue(name, value)]
	case let .conditional(_, whenTrue, whenFalse):
		guard let a = rowAttributeOptions(name, whenTrue, booleanCells: booleanCells, itemValues: itemValues),
			let b = rowAttributeOptions(name, whenFalse, booleanCells: booleanCells, itemValues: itemValues) else { return nil }
		var out: [String?] = []
		for value in a + b where !out.contains(where: { $0 == value }) { out.append(value) }
		return out
	default:
		guard let listed = itemValues(expr) else { return nil }
		var out: [String?] = []
		for value in listed.map({ marklessAttributeValue(name, $0) }) where !out.contains(where: { $0 == value }) { out.append(value) }
		return out
	}
}

/// Reads each repeat's `itemValues` for `rowAttributeOptions`: a field path read off a row's item.
public func itemValues(of payload: NativeViewPayload) -> (NativeExpr) -> [NativeValue]? {
	var lists: [String: [String: [NativeValue]]] = [:]
	for node in payload.nodes { if case let .repeat(_, _, _, values?) = node.kind { lists[node.id] = values } }
	return { expr in
		var path: [String] = []
		var at = expr
		while case let .member(object, property) = at {
			path.insert(property, at: 0)
			at = object
		}
		guard case let .item(list) = at, !path.isEmpty else { return nil }
		return lists[list]?[path.joined(separator: ".")]
	}
}

/// The payload's cells whose first value is true or false.
public func booleanCells(of payload: NativeViewPayload) -> Set<String> {
	Set(payload.cells.compactMap { cell in
		if case .bool = cell.initial { return cell.id }
		return nil
	})
}

/// Whether an expression's value is always true or false: a comparison, a negation, a boolean cell, or `&&`, `||` and `?:` of those.
private func givesBoolean(_ expr: NativeExpr, _ booleanCells: Set<String>) -> Bool {
	switch expr {
	case let .cell(id):
		return booleanCells.contains(id)
	case let .literal(value):
		if case .bool = value { return true }
		return false
	case let .unary(op, _):
		return op == "!"
	case let .binary(op, _, _):
		return ["===", "!==", "<", "<=", ">", ">="].contains(op)
	case let .logical(op, left, right):
		return op != "??" && givesBoolean(left, booleanCells) && givesBoolean(right, booleanCells)
	case let .conditional(_, whenTrue, whenFalse):
		return givesBoolean(whenTrue, booleanCells) && givesBoolean(whenFalse, booleanCells)
	default:
		return false
	}
}

/// Everything of the runtime a page's rows are laid out from: equal inputs give the same rows at every assignment.
public struct RowInputs: Equatable, Sendable {
	let texts: [String: String]
	let attributes: [String: String?]
	let lists: [String: [String]]
	let slots: [String: UInt64]

	public init(_ runtime: NativeRuntime) throws {
		texts = Dictionary(try runtime.texts().map { ($0.node, $0.text) }, uniquingKeysWith: { a, _ in a })
		attributes = Dictionary(try runtime.attributes().map { ("\($0.node)\u{0}\($0.name)", $0.value) }, uniquingKeysWith: { a, _ in a })
		lists = Dictionary(try runtime.rows().map { ($0.node, $0.keys) }, uniquingKeysWith: { a, _ in a })
		slots = Dictionary(try runtime.slots().map { ($0.slot, $0.value.bitPattern) }, uniquingKeysWith: { a, _ in a })
	}
}

extension StyleExport {
	public func shownRows(_ payload: NativeViewPayload, runtime: NativeRuntime) throws -> (Int) throws -> [String: [LaidOutRow]] {
		try shownRows(payload, inputs: RowInputs(runtime))
	}

	/// The rows each list of the page shows now, for laying the page out at assignment `k`: each row's key, the assignment its
	/// own states (the value its `class` or `ui-*` binding gives) reach from `k`, and its texts by the template's text node id.
	public func shownRows(_ payload: NativeViewPayload, inputs: RowInputs) throws -> (Int) throws -> [String: [LaidOutRow]] {
		let texts = inputs.texts
		let attributes = inputs.attributes
		let lists = inputs.lists
		let slotValues = inputs.slots.mapValues { Double(bitPattern: $0) }
		// Each row state of the export: its index, the template element and attribute it follows, and the values it lists.
		var rowStates: [(state: Int, node: String, attribute: String, options: [String?], list: String)] = []
		for (index, state) in states.enumerated() {
			guard let hash = state.key.lastIndex(of: "#") else { continue }
			let nodeId = String(state.key[..<hash])
			let attribute = String(state.key[state.key.index(after: hash)...])
			guard let node = payload.nodes.first(where: { $0.id == nodeId }), let list = node.row,
				case let .element(_, _, bindings) = node.kind,
				let binding = bindings.first(where: { !$0.isProperty && $0.name == attribute }),
				let options = rowAttributeOptions(attribute, binding.value, booleanCells: booleanCells(of: payload), itemValues: itemValues(of: payload))
			else { continue }
			rowStates.append((index, nodeId, attribute, options, list))
		}
		let rowTexts = payload.nodes.filter { node in
			if case .text = node.kind { return node.row != nil }
			return false
		}
		let repeatNodes = payload.nodes.filter { node in
			if case .repeat = node.kind { return true }
			return false
		}
		let outerOf = Dictionary(repeatNodes.map { ($0.id, $0.row) }, uniquingKeysWith: { a, _ in a })
		// Each shown copy of a list: the runtime's id for it (`<id>@<outer key>` inside an outer row) and the outer keys before
		// its rows' keys, each followed by `@`, as the runtime suffixes a row's nodes.
		func copies(_ list: String) -> [(id: String, prefix: String)] {
			guard let outer = outerOf[list] ?? nil else { return [(list, "")] }
			return copies(outer).flatMap { copy in
				(lists[copy.id] ?? []).map { key in ("\(list)@\(copy.prefix)\(key)", "\(copy.prefix)\(key)@") }
			}
		}
		return { k in
			var out: [String: [LaidOutRow]] = [:]
			for node in repeatNodes {
				for copy in copies(node.id) {
					out[copy.id] = try (lists[copy.id] ?? []).map { rowKey in
						let key = "\(copy.prefix)\(rowKey)"
						var reached = k
						for row in rowStates where row.list == node.id {
							let value = attributes["\(row.node)@\(key)\u{0}\(row.attribute)"] ?? nil
							guard let option = row.options.firstIndex(where: { $0 == value }) else {
								throw PayloadError(path: "rows", reason: "\(row.node)@\(key) has \(row.attribute) \(value ?? "absent"), which its style lists no state for")
							}
							guard let column = self.states[row.state].domain.firstIndex(where: { $0.strictlyEquals(.string(String(option))) }) else {
								throw PayloadError(path: "rows", reason: "the style state \(self.states[row.state].key) has no value \(option)")
							}
							reached = self.next[reached][row.state][column]
							guard reached >= 0 else { throw PayloadError(path: "rows", reason: "\(row.node)@\(key)'s style is unreachable") }
						}
						var own: [String: String] = [:]
						for text in rowTexts where text.row == node.id { own[text.id] = texts["\(text.id)@\(key)"] ?? "" }
						var ownSlots: [String: Double] = [:]
						for slot in payload.slots where slot.row == node.id { ownSlots[slot.id] = slotValues["\(slot.id)@\(key)"] }
						return LaidOutRow(key: rowKey, assignment: reached, texts: own, slots: ownSlots)
					}
				}
			}
			return out
		}
	}
}
