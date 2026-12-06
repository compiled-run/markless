import Foundation

/// A page's layout plan as Dragon's layout is sent it: once, as JSON text, which the layout reads the first time and keeps, so
/// each later layout sends only its own fields. Every copy of the export it belongs to shares it.
public final class SentPlan: @unchecked Sendable {
	/// The plan's JSON text: a factored page's holds every plan entry, and each layout names the ones it lays out from.
	public let text: String
	/// `text` as Dragon's build read it, when the build wrote that file: Dragon reads it instead of the text.
	public let scan: PlanScan?
	private let lock = NSLock()
	private var kept: AnyObject?

	public init(text: String, scan: PlanScan? = nil) {
		self.text = text
		self.scan = scan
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

	func plan(_ text: () -> String, scan: PlanScan?) -> SentPlan {
		lock.lock()
		defer { lock.unlock() }
		if let made { return made }
		let plan = SentPlan(text: text(), scan: scan)
		made = plan
		return plan
	}
}

/// A plan file as Dragon's build read it (`N.plan.scan`): the file's name in the app, for errors, and its bytes.
public struct PlanScan: Sendable {
	public let name: String
	public let bytes: Data
}
