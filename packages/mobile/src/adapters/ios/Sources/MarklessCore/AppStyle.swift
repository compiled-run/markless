import Foundation

/// An app's styles: the routes it styles, and each route's styles, decoded the first time a screen of the route asks for them.
public final class AppStyle {
	public let patterns: [String]
	private let decode: (String) throws -> StyleExport?
	private var decoded: [String: StyleExport] = [:]

	init(patterns: [String], decode: @escaping (String) throws -> StyleExport?) {
		self.patterns = patterns
		self.decode = decode
	}

	/// The route's styles; nil when the app style has none for it.
	public func route(_ pattern: String) throws -> StyleExport? {
		if let style = decoded[pattern] { return style }
		guard patterns.contains(pattern) else { return nil }
		WorkCounts.shared.count(.styleFiles)
		let style = try decode(pattern)
		decoded[pattern] = style
		return style
	}
}
