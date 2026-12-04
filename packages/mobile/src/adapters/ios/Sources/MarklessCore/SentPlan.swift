import Foundation

/// A page's layout plan as Dragon's layout is sent it: once, as JSON text, which the layout reads the first time and keeps, so
/// each later layout sends only its own fields. Every copy of the export it belongs to shares it.
public final class SentPlan: @unchecked Sendable {
	/// The plan's JSON text: a factored page's holds every plan entry, and each layout names the ones it lays out from.
	public let text: String
	private let lock = NSLock()
	private var kept: AnyObject?

	public init(text: String) {
		self.text = text
	}

	/// What `read` made of `text` the first time this plan was laid out.
	public func kept(_ read: (String) -> AnyObject) -> AnyObject {
		lock.lock()
		defer { lock.unlock() }
		if let kept { return kept }
		let made = read(text)
		kept = made
		return made
	}
}

/// Where an export keeps its `SentPlan`, made the first time the export is laid out; a new plan or grouped plan starts a new one.
final class SentPlanCell: @unchecked Sendable {
	private let lock = NSLock()
	private var made: SentPlan?

	func plan(_ text: () -> String) -> SentPlan {
		lock.lock()
		defer { lock.unlock() }
		if let made { return made }
		let plan = SentPlan(text: text())
		made = plan
		return plan
	}
}
