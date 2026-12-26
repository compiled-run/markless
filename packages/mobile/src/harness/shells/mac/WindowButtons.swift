import AppKit

/// Writes the frames of the window's close, minimise and zoom buttons into `frames` (x, y, width, height each, in points from the
/// content's top left, as UIKit reads its window) and returns how many it wrote; a hidden button is left out.
@_cdecl("markless_window_buttons")
public func marklessWindowButtons(_ frames: UnsafeMutablePointer<Double>) -> Int32 {
	guard let window = NSApp.windows.first(where: { $0.isVisible }), let content = window.contentView else { return 0 }
	var count: Int32 = 0
	for kind in [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton] {
		guard let button = window.standardWindowButton(kind), !button.isHiddenOrHasHiddenAncestor else { continue }
		let frame = content.convert(button.bounds, from: button)
		let at = frames + Int(count) * 4
		at[0] = frame.minX
		at[1] = content.isFlipped ? frame.minY : content.frame.height - frame.maxY
		at[2] = frame.width
		at[3] = frame.height
		count += 1
	}
	return count
}

/// Writes the part of a hidden title bar the window buttons leave free (x, y, width, height, in points from the content's top left)
/// and returns true; false when the title bar shows, the window is full screen, or the buttons are hidden.
@_cdecl("markless_titlebar_area")
public func marklessTitlebarArea(_ area: UnsafeMutablePointer<Double>) -> Bool {
	guard let window = NSApp.windows.first(where: { $0.isVisible }), let content = window.contentView,
		window.titleVisibility == .hidden, !window.styleMask.contains(.fullScreen)
	else { return false }
	var frames = [Double](repeating: 0, count: 12)
	let count = Int(frames.withUnsafeMutableBufferPointer { marklessWindowButtons($0.baseAddress!) })
	guard count > 0 else { return false }
	let buttons = (0..<count).map { CGRect(x: frames[$0 * 4], y: frames[$0 * 4 + 1], width: frames[$0 * 4 + 2], height: frames[$0 * 4 + 3]) }
	let left = buttons.map(\.minX).min()!, right = buttons.map(\.maxX).max()!
	let bar = content.frame.height - window.contentLayoutRect.height
	// Without a reported bar, the buttons sit in its middle.
	let height = bar > 0 ? bar : buttons.map(\.maxY).max()! + buttons.map(\.minY).min()!
	// The free part starts as far past the last button as the first one sits from the edge.
	let x = right + left
	area[0] = x
	area[1] = 0
	area[2] = max(content.frame.width - x, 0)
	area[3] = height
	return true
}
