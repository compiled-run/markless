#if canImport(UIKit)
import Foundation
import MarklessCore

/// With the launch argument `-markless-counts`, the host's running totals are written to Documents/markless-counts.json each
/// time the main run loop goes idle after they changed.
@MainActor
enum WorkCountsFile {
	private static let observer: CFRunLoopObserver? = {
		guard ProcessInfo.processInfo.arguments.contains("-markless-counts"),
			let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
		else { return nil }
		let file = documents.appendingPathComponent("markless-counts.json")
		var written = ""
		let observer = CFRunLoopObserverCreateWithHandler(nil, CFRunLoopActivity.beforeWaiting.rawValue, true, 0) { _, _ in
			let text = WorkCounts.shared.json.jsonText
			guard text != written else { return }
			written = text
			try? Data(text.utf8).write(to: file, options: .atomic)
		}
		CFRunLoopAddObserver(CFRunLoopGetMain(), observer, .commonModes)
		return observer
	}()

	static func start() { _ = observer }
}
#endif
