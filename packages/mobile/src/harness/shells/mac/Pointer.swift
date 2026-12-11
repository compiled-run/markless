// Without the window server only one route reaches UIKit: the mouse methods of the view under the point.
import AppKit

private var eventNumber = 0

private func window() -> NSWindow? { NSApp.windows.first { $0.isVisible } }

private func mouse(_ type: NSEvent.EventType, _ window: NSWindow, _ x: Double, _ y: Double) -> NSEvent? {
	eventNumber += 1
	let at = NSPoint(x: x, y: (window.contentView?.frame.height ?? 0) - y)
	return NSEvent.mouseEvent(
		with: type, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
		context: nil, eventNumber: eventNumber, clickCount: 1, pressure: type == .leftMouseDown ? 1 : 0)
}

private var over: NSView?

private func crossing(_ type: NSEvent.EventType, _ window: NSWindow, _ at: NSPoint) -> NSEvent? {
	NSEvent.enterExitEvent(
		with: type, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
		context: nil, eventNumber: 0, trackingNumber: 0, userData: nil)
}

/// Moves the pointer to x,y in the window's content, in points from its top left; outside the content, it leaves the window.
@_cdecl("markless_pointer_move")
public func marklessPointerMove(_ x: Double, _ y: Double) -> Bool {
	guard let window = window(), let content = window.contentView, let moved = mouse(.mouseMoved, window, x, y) else { return false }
	let at = NSPoint(x: x, y: content.frame.height - y)
	let view = content.frame.contains(at) ? content.hitTest(at) : nil
	if view !== over {
		if let over, let exit = crossing(.mouseExited, window, at) { over.mouseExited(with: exit) }
		if let view, let enter = crossing(.mouseEntered, window, at) { view.mouseEntered(with: enter) }
		over = view
	}
	view?.mouseMoved(with: moved)
	return true
}

private var pressed: NSView?

/// Presses the left button at x,y (`down`), or releases it there, to the view the press went to, as AppKit sends a release.
@_cdecl("markless_pointer_press")
public func marklessPointerPress(_ x: Double, _ y: Double, _ down: Bool) -> Bool {
	guard let window = window(), let content = window.contentView else { return false }
	if down {
		guard let view = content.hitTest(NSPoint(x: x, y: content.frame.height - y)), let event = mouse(.leftMouseDown, window, x, y) else { return false }
		pressed = view
		view.mouseDown(with: event)
		return true
	}
	defer { pressed = nil }
	guard let view = pressed, let event = mouse(.leftMouseUp, window, x, y) else { return false }
	view.mouseUp(with: event)
	return true
}

/// The longest gap, in seconds, between two clicks that the Mac counts as one double-click.
@_cdecl("markless_double_click_interval")
public func marklessDoubleClickInterval() -> Double { NSEvent.doubleClickInterval }

/// Presses and releases the left button at x,y.
@_cdecl("markless_pointer_click")
public func marklessPointerClick(_ x: Double, _ y: Double) -> Bool {
	guard let window = window(), let content = window.contentView,
		let view = content.hitTest(NSPoint(x: x, y: content.frame.height - y)),
		let down = mouse(.leftMouseDown, window, x, y), let up = mouse(.leftMouseUp, window, x, y)
	else { return false }
	view.mouseDown(with: down)
	view.mouseUp(with: up)
	return true
}
