import Foundation

/// The host's running totals since its process started: the work a phone app's speed budget limits, and the events that name
/// what a step of a journey did. The phone runner reads them after every step (`-markless-counts`).
public final class WorkCounts: @unchecked Sendable {
	public static let shared = WorkCounts()

	public enum Work: String, CaseIterable, Sendable {
		/// A call into Dragon's layout: of a page's entries, or of its rows.
		case dragonCalls
		/// A style entry resolved for the views.
		case entriesBuilt
		/// A layout line built for Dragon: an entry's plan, rows and texts as Dragon's layout reads them.
		case layoutLines
		/// A route's styles read and decoded: once per route while the app runs.
		case styleFiles
		/// A search of a page's assignments for the one its state values select.
		case assignmentSearches
	}

	public enum Event: String, CaseIterable, Sendable {
		/// A screen built for a route.
		case pages
		/// An answer arriving for a request the page made (a fetch, a device call).
		case data
	}

	private let lock = NSLock()
	private var work: [Work: Int] = [:]
	private var events: [Event: Int] = [:]

	public func count(_ kind: Work) { lock.withLock { work[kind, default: 0] += 1 } }

	public func saw(_ event: Event) { lock.withLock { events[event, default: 0] += 1 } }

	/// The totals as markless-counts.json holds them.
	public var json: JSONValue {
		lock.withLock {
			.object([
				("process", .number(Double(ProcessInfo.processInfo.processIdentifier))),
				("work", .object(Work.allCases.map { ($0.rawValue, .number(Double(work[$0] ?? 0))) })),
				("events", .object(Event.allCases.map { ($0.rawValue, .number(Double(events[$0] ?? 0))) })),
			])
		}
	}
}
