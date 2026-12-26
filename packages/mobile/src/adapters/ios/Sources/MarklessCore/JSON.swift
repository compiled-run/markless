import Foundation

/// A parsed JSON value that keeps object keys in source order and rejects duplicate keys.
public enum JSONValue: Equatable, Sendable {
	case null
	case bool(Bool)
	case number(Double)
	case string(String)
	case array([JSONValue])
	case object([(String, JSONValue)])

	public static func == (a: JSONValue, b: JSONValue) -> Bool {
		switch (a, b) {
		case (.null, .null): return true
		case let (.bool(x), .bool(y)): return x == y
		case let (.number(x), .number(y)): return x == y
		case let (.string(x), .string(y)): return x == y
		case let (.array(x), .array(y)): return x == y
		case let (.object(x), .object(y)):
			return x.count == y.count && zip(x, y).allSatisfy { $0.0 == $1.0 && $0.1 == $1.1 }
		default: return false
		}
	}

	public static func parse(_ data: Data) throws -> JSONValue { try parse(data, keeping: nil) }

	/// Parses `data`, except that an object or array under `key`, in an object that is an item of a list under one of `lists`,
	/// becomes a `.string` holding its text as the file wrote it. That text is checked as JSON, but no values are built for it.
	static func parse(_ data: Data, keepingTextOf key: String, inItemsOf lists: Set<String>) throws -> JSONValue {
		try parse(data, keeping: (key, lists))
	}

	private static func parse(_ data: Data, keeping: (key: String, lists: Set<String>)?) throws -> JSONValue {
		var parser = JSONParser(bytes: Array(data), keeping: keeping)
		parser.skipWhitespace()
		let value = try parser.value(depth: 0)
		parser.skipWhitespace()
		guard parser.index == parser.bytes.count else { throw parser.failure("trailing characters") }
		return value
	}

	/// The same text JavaScript's `JSON.stringify` writes for this value.
	public var jsonText: String {
		var out = ""
		write(into: &out)
		return out
	}

	private func write(into out: inout String) {
		switch self {
		case .null: out += "null"
		case let .bool(value): out += value ? "true" : "false"
		case let .number(value): out += value.isFinite ? formatJavaScriptNumber(value) : "null"
		case let .string(value): appendJavaScriptString(value, to: &out)
		case let .array(items):
			out += "["
			for (k, item) in items.enumerated() {
				if k > 0 { out += "," }
				item.write(into: &out)
			}
			out += "]"
		case let .object(fields):
			out += "{"
			for (k, field) in fields.enumerated() {
				if k > 0 { out += "," }
				appendJavaScriptString(field.0, to: &out)
				out += ":"
				field.1.write(into: &out)
			}
			out += "}"
		}
	}
}

public struct JSONSyntaxError: Error, CustomStringConvertible {
	public let offset: Int
	public let reason: String
	public var description: String { "invalid JSON at byte \(offset): \(reason)" }
}

private struct JSONParser {
	let bytes: [UInt8]
	let keeping: (key: String, lists: Set<String>)?
	var index = 0

	func failure(_ reason: String) -> JSONSyntaxError { JSONSyntaxError(offset: index, reason: reason) }

	mutating func skipWhitespace() {
		while index < bytes.count {
			switch bytes[index] {
			case 0x20, 0x09, 0x0A, 0x0D: index += 1
			default: return
			}
		}
	}

	mutating func expect(_ literal: String) throws {
		for byte in literal.utf8 {
			guard index < bytes.count, bytes[index] == byte else { throw failure("expected \(literal)") }
			index += 1
		}
	}

	/// `key` names the field this value is, `itemOf` the field of the list this value is an item of.
	mutating func value(depth: Int, key: String? = nil, itemOf: String? = nil) throws -> JSONValue {
		guard depth < 512 else { throw failure("nesting too deep") }
		guard index < bytes.count else { throw failure("unexpected end") }
		switch bytes[index] {
		case UInt8(ascii: "{"):
			index += 1
			let keptKey = keeping.flatMap { kept in itemOf.flatMap { kept.lists.contains($0) ? kept.key : nil } }
			var fields: [(String, JSONValue)] = []
			// Most objects have a few keys: a set is made only once one has more.
			var seen: Set<String>?
			skipWhitespace()
			if index < bytes.count, bytes[index] == UInt8(ascii: "}") { index += 1; return .object(fields) }
			while true {
				skipWhitespace()
				guard index < bytes.count, bytes[index] == UInt8(ascii: "\"") else { throw failure("expected a key") }
				let key = try string()
				if fields.count < 16 {
					guard !fields.contains(where: { $0.0 == key }) else { throw failure("duplicate key \"\(key)\"") }
				} else {
					if seen == nil { seen = Set(fields.map(\.0)) }
					guard seen!.insert(key).inserted else { throw failure("duplicate key \"\(key)\"") }
				}
				skipWhitespace()
				try expect(":")
				skipWhitespace()
				if key == keptKey, index < bytes.count, bytes[index] == UInt8(ascii: "{") || bytes[index] == UInt8(ascii: "[") {
					let start = index
					try skip(depth: depth + 1)
					guard let text = String(validating: bytes[start..<index], as: UTF8.self) else { throw JSONSyntaxError(offset: start, reason: "invalid UTF-8") }
					fields.append((key, .string(text)))
				} else {
					fields.append((key, try value(depth: depth + 1, key: key)))
				}
				skipWhitespace()
				guard index < bytes.count else { throw failure("unexpected end") }
				if bytes[index] == UInt8(ascii: ",") { index += 1; continue }
				if bytes[index] == UInt8(ascii: "}") { index += 1; return .object(fields) }
				throw failure("expected , or }")
			}
		case UInt8(ascii: "["):
			index += 1
			var items: [JSONValue] = []
			skipWhitespace()
			if index < bytes.count, bytes[index] == UInt8(ascii: "]") { index += 1; return .array(items) }
			while true {
				skipWhitespace()
				items.append(try value(depth: depth + 1, itemOf: key))
				skipWhitespace()
				guard index < bytes.count else { throw failure("unexpected end") }
				if bytes[index] == UInt8(ascii: ",") { index += 1; continue }
				if bytes[index] == UInt8(ascii: "]") { index += 1; return .array(items) }
				throw failure("expected , or ]")
			}
		case UInt8(ascii: "\""): return .string(try string())
		case UInt8(ascii: "t"): try expect("true"); return .bool(true)
		case UInt8(ascii: "f"): try expect("false"); return .bool(false)
		case UInt8(ascii: "n"): try expect("null"); return .null
		default: return .number(try number())
		}
	}

	/// Checks one value as `value` does, without building it; an object's keys are not checked for duplicates.
	mutating func skip(depth: Int) throws {
		guard depth < 512 else { throw failure("nesting too deep") }
		guard index < bytes.count else { throw failure("unexpected end") }
		switch bytes[index] {
		case UInt8(ascii: "{"), UInt8(ascii: "["):
			let close = bytes[index] == UInt8(ascii: "{") ? UInt8(ascii: "}") : UInt8(ascii: "]")
			index += 1
			skipWhitespace()
			if index < bytes.count, bytes[index] == close { index += 1; return }
			while true {
				skipWhitespace()
				if close == UInt8(ascii: "}") {
					guard index < bytes.count, bytes[index] == UInt8(ascii: "\"") else { throw failure("expected a key") }
					try skipString()
					skipWhitespace()
					try expect(":")
					skipWhitespace()
				}
				try skip(depth: depth + 1)
				skipWhitespace()
				guard index < bytes.count else { throw failure("unexpected end") }
				if bytes[index] == UInt8(ascii: ",") { index += 1; continue }
				if bytes[index] == close { index += 1; return }
				throw failure(close == UInt8(ascii: "}") ? "expected , or }" : "expected , or ]")
			}
		case UInt8(ascii: "\""): try skipString()
		case UInt8(ascii: "t"): try expect("true")
		case UInt8(ascii: "f"): try expect("false")
		case UInt8(ascii: "n"): try expect("null")
		default: _ = try number()
		}
	}

	/// Checks a string's escapes and control characters as `string` does; its UTF-8 is checked with the whole kept text.
	mutating func skipString() throws {
		index += 1
		while true {
			guard index < bytes.count else { throw failure("unterminated string") }
			let byte = bytes[index]
			if byte == UInt8(ascii: "\"") { index += 1; return }
			if byte < 0x20 { throw failure("control character in string") }
			index += 1
			guard byte == UInt8(ascii: "\\") else { continue }
			guard index < bytes.count else { throw failure("unterminated escape") }
			let escape = bytes[index]
			index += 1
			switch escape {
			case UInt8(ascii: "\""), UInt8(ascii: "\\"), UInt8(ascii: "/"), UInt8(ascii: "b"), UInt8(ascii: "f"), UInt8(ascii: "n"), UInt8(ascii: "r"), UInt8(ascii: "t"): break
			case UInt8(ascii: "u"):
				let code = try hex4()
				if (0xD800...0xDBFF).contains(code) {
					guard index + 1 < bytes.count, bytes[index] == UInt8(ascii: "\\"), bytes[index + 1] == UInt8(ascii: "u")
					else { throw failure("lone surrogate") }
					index += 2
					guard (0xDC00...0xDFFF).contains(try hex4()) else { throw failure("lone surrogate") }
				} else if (0xDC00...0xDFFF).contains(code) {
					throw failure("lone surrogate")
				}
			default: throw failure("bad escape")
			}
		}
	}

	mutating func number() throws -> Double {
		let start = index
		func digits(_ parser: inout JSONParser) -> Int {
			let from = parser.index
			while parser.index < parser.bytes.count, (0x30...0x39).contains(parser.bytes[parser.index]) { parser.index += 1 }
			return parser.index - from
		}
		let negative = index < bytes.count && bytes[index] == UInt8(ascii: "-")
		if negative { index += 1 }
		let integerStart = index
		let integerDigits = digits(&self)
		guard integerDigits > 0 else { throw failure("expected a value") }
		if integerDigits > 1, bytes[integerStart] == UInt8(ascii: "0") { throw failure("leading zero") }
		// An integer of at most 15 digits is exact in a Double, so it is read without making a string.
		let plain = index == bytes.count || (bytes[index] != UInt8(ascii: ".") && bytes[index] | 0x20 != UInt8(ascii: "e"))
		if plain, integerDigits <= 15 {
			var whole = 0
			for byte in bytes[integerStart..<index] { whole = whole * 10 + Int(byte - 0x30) }
			return negative ? -Double(whole) : Double(whole)
		}
		if index < bytes.count, bytes[index] == UInt8(ascii: ".") {
			index += 1
			guard digits(&self) > 0 else { throw failure("expected a fraction digit") }
		}
		if index < bytes.count, bytes[index] == UInt8(ascii: "e") || bytes[index] == UInt8(ascii: "E") {
			index += 1
			if index < bytes.count, bytes[index] == UInt8(ascii: "+") || bytes[index] == UInt8(ascii: "-") { index += 1 }
			guard digits(&self) > 0 else { throw failure("expected an exponent digit") }
		}
		guard let value = Double(String(decoding: bytes[start..<index], as: UTF8.self)), value.isFinite else {
			throw JSONSyntaxError(offset: start, reason: "number out of range")
		}
		return value
	}

	mutating func hex4() throws -> UInt32 {
		guard index + 4 <= bytes.count, let code = UInt32(String(decoding: bytes[index..<index + 4], as: UTF8.self), radix: 16)
		else { throw failure("bad \\u escape") }
		index += 4
		return code
	}

	mutating func string() throws -> String {
		index += 1
		var end = index
		while end < bytes.count, bytes[end] != UInt8(ascii: "\""), bytes[end] != UInt8(ascii: "\\"), bytes[end] >= 0x20 { end += 1 }
		if end < bytes.count, bytes[end] == UInt8(ascii: "\"") {
			let start = index
			index = end
			guard let text = String(validating: bytes[start..<end], as: UTF8.self) else { throw failure("invalid UTF-8") }
			index += 1
			return text
		}
		// A string with escapes is built as UTF-8 bytes and made a String once: a payload's script source is one, tens of KB long.
		var utf8: [UInt8] = []
		var runStart = index
		var runASCII = true
		while true {
			guard index < bytes.count else { throw failure("unterminated string") }
			let byte = bytes[index]
			if byte == UInt8(ascii: "\"") || byte == UInt8(ascii: "\\") {
				// Each run is checked where it ends, as before, so a bad byte fails at the same offset.
				if !runASCII, String(validating: bytes[runStart..<index], as: UTF8.self) == nil { throw failure("invalid UTF-8") }
				utf8.append(contentsOf: bytes[runStart..<index])
			}
			if byte == UInt8(ascii: "\"") {
				index += 1
				return String(decoding: utf8, as: UTF8.self)
			}
			if byte < 0x20 { throw failure("control character in string") }
			if byte != UInt8(ascii: "\\") {
				if byte >= 0x80 { runASCII = false }
				index += 1
				continue
			}
			index += 1
			guard index < bytes.count else { throw failure("unterminated escape") }
			let escape = bytes[index]
			index += 1
			switch escape {
			case UInt8(ascii: "\""): utf8.append(UInt8(ascii: "\""))
			case UInt8(ascii: "\\"): utf8.append(UInt8(ascii: "\\"))
			case UInt8(ascii: "/"): utf8.append(UInt8(ascii: "/"))
			case UInt8(ascii: "b"): utf8.append(0x08)
			case UInt8(ascii: "f"): utf8.append(0x0C)
			case UInt8(ascii: "n"): utf8.append(0x0A)
			case UInt8(ascii: "r"): utf8.append(0x0D)
			case UInt8(ascii: "t"): utf8.append(0x09)
			case UInt8(ascii: "u"):
				var code = try hex4()
				if (0xD800...0xDBFF).contains(code) {
					guard index + 1 < bytes.count, bytes[index] == UInt8(ascii: "\\"), bytes[index + 1] == UInt8(ascii: "u")
					else { throw failure("lone surrogate") }
					index += 2
					let low = try hex4()
					guard (0xDC00...0xDFFF).contains(low) else { throw failure("lone surrogate") }
					code = 0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00)
				} else if (0xDC00...0xDFFF).contains(code) {
					throw failure("lone surrogate")
				}
				guard let scalar = Unicode.Scalar(code) else { throw failure("bad \\u escape") }
				UTF8.encode(scalar) { utf8.append($0) }
			default: throw failure("bad escape")
			}
			runStart = index
			runASCII = true
		}
	}
}

/// JavaScript's `JSON.stringify` quoting for a string.
public func quoteJavaScriptString(_ value: String) -> String {
	var out = ""
	appendJavaScriptString(value, to: &out)
	return out
}

private func appendJavaScriptString(_ value: String, to out: inout String) {
	out += "\""
	if !value.utf8.contains(where: { $0 < 0x20 || $0 == UInt8(ascii: "\"") || $0 == UInt8(ascii: "\\") }) {
		out += value
		out += "\""
		return
	}
	for scalar in value.unicodeScalars {
		switch scalar {
		case "\"": out += "\\\""
		case "\\": out += "\\\\"
		case "\u{08}": out += "\\b"
		case "\u{0C}": out += "\\f"
		case "\n": out += "\\n"
		case "\r": out += "\\r"
		case "\t": out += "\\t"
		case _ where scalar.value < 0x20:
			let hex = String(scalar.value, radix: 16)
			out += "\\u" + String(repeating: "0", count: 4 - hex.count) + hex
		default: out.unicodeScalars.append(scalar)
		}
	}
	out += "\""
}
