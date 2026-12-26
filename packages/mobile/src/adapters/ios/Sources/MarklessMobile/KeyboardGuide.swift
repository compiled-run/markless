#if canImport(UIKit)
import UIKit

/// Ends views at the keyboard's top through their screen's `keyboardLayoutGuide`, reading no guide on the launch path: a screen with
/// a guide makes UIKit load its keyboard tracking library as it joins the window, about 50 ms of a cold launch. Until the main thread
/// first idles after a frame, or a field is about to take focus, a pinned view ends where the guide sits with no keyboard up.
@MainActor
enum KeyboardGuide {
	private static var loaded = false
	private static var waiting: [() -> Void] = []
	private static let screens = NSHashTable<UIView>.weakObjects()
	private static var idle: CFRunLoopObserver?

	/// `overSafeArea`: with no keyboard up, the view ends at the screen's bottom rather than its safe area's.
	static func pin(_ view: UIView, in screen: UIView, overSafeArea: Bool) {
		guard !loaded else {
			attach(view, in: screen, overSafeArea: overSafeArea)
			return
		}
		let interim = view.bottomAnchor.constraint(equalTo: overSafeArea ? screen.bottomAnchor : screen.safeAreaLayoutGuide.bottomAnchor)
		interim.isActive = true
		screens.add(screen)
		waiting.append { [weak view, weak screen] in
			guard let view, let screen, interim.isActive else { return }
			interim.isActive = false
			attach(view, in: screen, overSafeArea: overSafeArea)
		}
		watchForIdle()
	}

	/// Attaches every waiting guide now; a field calls this before it takes focus, so its keyboard is tracked.
	static func load() {
		guard !loaded else { return }
		loaded = true
		if let idle { CFRunLoopObserverInvalidate(idle) }
		idle = nil
		screens.removeAllObjects()
		let attaching = waiting
		waiting = []
		for attach in attaching { attach() }
	}

	private static func attach(_ view: UIView, in screen: UIView, overSafeArea: Bool) {
		if overSafeArea { screen.keyboardLayoutGuide.usesBottomSafeArea = false }
		view.bottomAnchor.constraint(equalTo: screen.keyboardLayoutGuide.topAnchor).isActive = true
	}

	// Runs after Core Animation's commit (order 2000000) as the main thread goes idle, so a screen in a window has been shown.
	private static func watchForIdle() {
		guard idle == nil else { return }
		let observer = CFRunLoopObserverCreateWithHandler(nil, CFRunLoopActivity.beforeWaiting.rawValue, true, CFIndex.max) { _, _ in
			MainActor.assumeIsolated {
				guard !loaded, screens.allObjects.contains(where: { $0.window != nil }) else { return }
				DispatchQueue.main.async { load() }
			}
		}
		CFRunLoopAddObserver(CFRunLoopGetMain(), observer, .commonModes)
		idle = observer
	}
}
#endif
