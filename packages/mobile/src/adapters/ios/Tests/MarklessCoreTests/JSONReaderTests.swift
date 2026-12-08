import Foundation
@testable import MarklessCore
import Testing

private func parse(_ text: String) throws -> JSONValue { try JSONValue.parse(Data(text.utf8)) }

private func syntaxError(_ text: String) -> String? {
	do { _ = try parse(text); return nil } catch { return "\(error)" }
}

@Test(arguments: [
	("0", 0.0), ("7", 7.0), ("-12", -12.0), ("123456789012345", 123456789012345.0), ("999999999999999", 999999999999999.0),
	("9007199254740993", 9007199254740992.0), ("12345678901234567890", 12345678901234567890.0), ("1.5", 1.5), ("1e2", 100.0),
	("-2.5E-3", -0.0025), ("0.1", 0.1), ("4096", 4096.0),
])
func readsANumberAsJavaScriptDoes(text: String, expected: Double) throws {
	#expect(try parse(text) == .number(expected))
}

@Test func keepsTheSignOfNegativeZero() throws {
	guard case let .number(zero) = try parse("-0") else { Issue.record("not a number"); return }
	#expect(zero == 0 && zero.sign == .minus)
}

@Test(arguments: [
	("\"plain\"", "plain"), ("\"\"", ""), ("\"é漢字🙂\"", "é漢字🙂"), ("\"a\\nb\"", "a\nb"), ("\"\\u00e9\"", "é"),
	("\"\\ud83d\\ude42 x\"", "🙂 x"), ("\"q\\\"q\\\\\"", "q\"q\\"), ("\"tab\\tend\"", "tab\tend"),
])
func readsAString(text: String, expected: String) throws {
	#expect(try parse(text) == .string(expected))
}

@Test(arguments: [
	("01", "invalid JSON at byte 2: leading zero"), ("-", "invalid JSON at byte 1: expected a value"), ("1.", "invalid JSON at byte 2: expected a fraction digit"),
	("1e", "invalid JSON at byte 2: expected an exponent digit"), ("1e999", "invalid JSON at byte 0: number out of range"),
	("{\"a\":1,\"a\":2}", "invalid JSON at byte 10: duplicate key \"a\""), ("\"a\u{01}\"", "invalid JSON at byte 2: control character in string"),
	("\"abc", "invalid JSON at byte 4: unterminated string"), ("\"\\x\"", "invalid JSON at byte 3: bad escape"),
	("\"\\udc00\"", "invalid JSON at byte 7: lone surrogate"), ("[1,]", "invalid JSON at byte 3: expected a value"), ("[1] 2", "invalid JSON at byte 4: trailing characters"),
])
func rejectsWhatItRejectedBefore(text: String, message: String) {
	#expect(syntaxError(text) == message)
}

@Test func rejectsInvalidUTF8InAString() {
	#expect((try? JSONValue.parse(Data([0x22, 0x61, 0xFF, 0x22]))) == nil)
}

private func kept(_ text: String) throws -> JSONValue {
	try JSONValue.parse(Data(text.utf8), keepingTextOf: "tables", inItemsOf: ["levels", "pool"])
}

@Test func keepsATablesTextAsTheFileWroteIt() throws {
	let tables = #"{"a":[1,-0.5,1.5e-7,{"s":"q\"\\ \u0001 é 🙂"}],"e":{},"l":[],"n":null,"t":true}"#
	let text = #"{"levels":[{"tables":\#(tables),"n":1}],"product":{"tables":[2],"pool":[{"tables":[3]}]},"tables":[4],"x":{"tables":[5]}}"#
	let read = try Reader(try kept(text), at: "route", keptText: true)
	#expect(try read.field("levels").array()[0].field("tables").jsonText() == tables)
	#expect(try read.field("product").field("pool").array()[0].field("tables").jsonText() == "[3]")
	// Only in an item of a named list: a product's own tables, the root's and an object's are parsed.
	#expect(try read.field("product").field("tables").value == .array([.number(2)]))
	#expect(try read.field("tables").value == .array([.number(4)]))
	#expect(try read.field("x").field("tables").value == .array([.number(5)]))
	#expect(try read.field("levels").array()[0].field("n").number() == 1)
	// The same text as the parsed value written again, for text JavaScript wrote.
	#expect(try Reader(try parse(text), at: "route").field("levels").array()[0].field("tables").jsonText() == tables)
}

@Test(arguments: [
	("[01]", "leading zero"), ("[-]", "expected a value"), ("[1e999]", "number out of range"), ("[\"a\u{01}\"]", "control character in string"),
	("[\"abc", "unterminated string"), ("[\"\\x\"]", "bad escape"), ("[\"\\udc00\"]", "lone surrogate"), ("[1,]", "expected a value"),
	("{\"a\" 1}", "expected :"), ("{1:2}", "expected a key"), ("[1 2]", "expected , or ]"), ("{\"a\":1]", "expected , or }"), ("[tru]", "expected true"),
])
func checksAKeptTextAsJSON(tables: String, reason: String) {
	let failure: String? = { do { _ = try kept("{\"levels\":[{\"tables\":\(tables)}]}"); return nil } catch { return "\(error)" } }()
	#expect(failure?.hasSuffix(": \(reason)") == true, "\(failure ?? "no failure")")
	#expect((try? JSONValue.parse(Data(#"{"levels":[{"tables":["a"#.utf8 + [0xFF] + #""]}]}"#.utf8), keepingTextOf: "tables", inItemsOf: ["levels"])) == nil)
}

@Test func findsADuplicateKeyInALargeObject() {
	let keys = (0..<40).map { "\"k\($0)\":\($0)" }.joined(separator: ",")
	#expect(syntaxError("{\(keys),\"k3\":0}")?.hasSuffix("duplicate key \"k3\"") == true)
	#expect(syntaxError("{\(keys)}") == nil)
}

@Test func namesTheFailingValueByItsPath() throws {
	let root = try Reader(try parse("{\"a\":[0,1,[true,{\"b\":[\"x\",5]}]]}"), at: "style")
	let b = try root.field("a").array()[2].array()[1].field("b").array()
	#expect(try b[0].string() == "x")
	#expect(b[1].path == "style.a[2][1].b[1]")
	#expect(throws: PayloadError(path: "style.a[2][1].b[1]", reason: "expected a string")) { try b[1].string() }
	#expect(throws: PayloadError(path: "style.a[2][1]", reason: "missing \"c\"")) { try root.field("a").array()[2].array()[1].field("c") }
	#expect(try Reader(.null, at: "page.x").path == "page.x")
}

@Test func writesTheTextJavaScriptWrites() throws {
	let source = #"{"a":[1,-0,1.5e-7,1e21,123456789012345678,0.1,-2.5],"s":"q\"\\ \n\t\u0001 é 漢 🙂  ","o":{"x":null,"y":true,"z":false,"e":{},"l":[]},"k\u0007":"v"}"#
	let written = #"{"a":[1,0,1.5e-7,1e+21,123456789012345680,0.1,-2.5],"s":"q\"\\ \n\t\u0001 é 漢 🙂  ","o":{"x":null,"y":true,"z":false,"e":{},"l":[]},"k\u0007":"v"}"#
	#expect(try parse(source).jsonText == written)
	#expect(JSONValue.number(.infinity).jsonText == "null")
}
