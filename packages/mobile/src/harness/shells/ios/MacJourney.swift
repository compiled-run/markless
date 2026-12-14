#if targetEnvironment(macCatalyst)
import UIKit

/// `-markless-journey <steps.json> -markless-journey-report <report.json> -markless-journey-size <w>x<h>`: a Mac build sizes its
/// window, then plays the steps `mac-journey.ts` wrote: each step's action (a click with the Mac's own mouse events, typing into
/// the focused field as the keyboard does), then its looks, read from the accessibility elements on screen, polled until they hold
/// or the step's time runs out. It writes every outcome so far after each step, stops at the first that fails, and quits.
@MainActor
enum MacJourney {
	static func start(_ window: UIWindow) {
		let arguments = ProcessInfo.processInfo.arguments
		let value = { (name: String) in arguments.firstIndex(of: name).flatMap { $0 + 1 < arguments.count ? arguments[$0 + 1] : nil } }
		guard let stepsFile = value("-markless-journey"), let reportFile = value("-markless-journey-report") else { return }
		let size = (value("-markless-journey-size") ?? "").split(separator: "x").compactMap { Double($0) }
		let systemMinimum = window.windowScene?.sizeRestrictions?.minimumSize
		Task {
			var reports: [Report] = []
			let write = {
				let lines = reports.map { "{\"step\":\($0.step),\"passed\":\($0.passed),\"failures\":\(json($0.failures))}" }
				try? Data("[\(lines.joined(separator: ","))]".utf8).write(to: URL(fileURLWithPath: reportFile))
			}
			let steps: [Step]
			do {
				steps = try JSONDecoder().decode([Step].self, from: Data(contentsOf: URL(fileURLWithPath: stepsFile)))
			} catch {
				reports.append(Report(step: 0, passed: false, failures: ["the journey's steps did not read: \(error)"]))
				write()
				exit(0)
			}
			if size.count == 2 { await resize(window, width: size[0], height: size[1], systemMinimum: systemMinimum) }
			for (index, step) in steps.enumerated() {
				let deadline = Date().addingTimeInterval(step.timeout / 1000)
				var failures: [String] = []
				if let action = step.action { failures = await perform(action, in: window, until: deadline) }
				if failures.isEmpty {
					failures = misses(step.checks, in: window)
					while !failures.isEmpty && Date() < deadline {
						try? await Task.sleep(for: .milliseconds(200))
						failures = misses(step.checks, in: window)
					}
				}
				if !failures.isEmpty { failures.append(sight(of: window)) }
				reports.append(Report(step: index, passed: failures.isEmpty, failures: failures))
				write()
				if !failures.isEmpty { break }
			}
			exit(0)
		}
	}

	/// Sizes the window's content to `width` x `height` points: the frame asked for holds the title bar too, so the content's shortfall
	/// is asked for again. An app whose styles set no reach keeps Mac Catalyst's own minimum window (500 wide), so the journey lowers it
	/// to the size asked for; a reach the app's styles set stays.
	private static func resize(_ window: UIWindow, width: Double, height: Double, systemMinimum: CGSize?) async {
		if let restrictions = window.windowScene?.sizeRestrictions, restrictions.minimumSize == systemMinimum {
			restrictions.minimumSize = CGSize(width: min(width, restrictions.minimumSize.width), height: min(height, restrictions.minimumSize.height))
		}
		var frame = CGRect(x: 40, y: 40, width: width, height: height)
		for _ in 0..<2 {
			window.windowScene?.requestGeometryUpdate(.Mac(systemFrame: frame))
			try? await Task.sleep(for: .seconds(1))
			let short = CGSize(width: width - window.bounds.width, height: height - window.bounds.height)
			if short == .zero { break }
			frame.size.width += short.width
			frame.size.height += short.height
		}
		NSLog("markless-journey: window %@", NSCoder.string(for: window.bounds.size))
	}

	// MARK: Actions

	private static func perform(_ action: Action, in window: UIWindow, until deadline: Date) async -> [String] {
		if let text = action.tap {
			guard let target = await found(text, in: window, until: deadline) else { return ["\(text.described) is not on screen to tap"] }
			return await click(target)
		}
		if let typed = action.type {
			guard let field = await focused(typed.field, in: window, until: deadline) else { return notFocused(typed.field, in: window) }
			moveCaretToEnd(field)
			if !typed.append { while field.hasText { field.deleteBackward() } }
			for character in typed.text {
				field.insertText(String(character))
				try? await Task.sleep(for: .milliseconds(15))
			}
			return []
		}
		if let name = action.submit {
			guard let field = await focused(name, in: window, until: deadline) else { return notFocused(name, in: window) }
			field.insertText("\n")
			return []
		}
		if let name = action.erase {
			guard let field = await focused(name, in: window, until: deadline) else { return notFocused(name, in: window) }
			moveCaretToEnd(field)
			field.deleteBackward()
			return []
		}
		return ["the step's action is not one the Mac journey plays"]
	}

	private static func notFocused(_ name: String, in window: UIWindow) -> [String] {
		let shown = elements(of: window)
		let holder = shown.first { $0.view?.isFirstResponder == true }
		let focus = holder.map { "\($0.texts.map(JSON.quote).joined(separator: "/")) has it" } ?? "no field has it"
		let touches = lastClick.touches.map { touch in
			"\(NSCoder.string(for: touch.point)) on \(touch.view.map { described($0, among: shown) } ?? "no view")"
		}
		let reached = touches.isEmpty ? "UIKit saw no touch" : "UIKit saw it at \(touches.joined(separator: ", then "))"
		return ["the text field \(JSON.quote(name)) did not take focus from a click at \(NSCoder.string(for: lastClick.at)); \(reached); \(focus)"]
	}

	/// A view's class, and the element it is or sits inside.
	private static func described(_ view: UIView, among shown: [Shown]) -> String {
		var inside: UIView? = view
		while let candidate = inside, !shown.contains(where: { $0.view === candidate }) { inside = candidate.superview }
		let element = inside.flatMap { candidate in shown.first { $0.view === candidate } }
		return "\(type(of: view))" + (element.map { " in \($0.texts.map(JSON.quote).joined(separator: "/"))" } ?? "")
	}

	private static var lastClick = (at: CGPoint.zero, touches: [ClickWitness.Touch]())

	private static func click(_ element: Shown) async -> [String] {
		let at = CGPoint(x: element.frame.midX, y: element.frame.midY)
		let witness = ClickWitness(on: element.view?.window)
		defer { lastClick = (at, witness.stop()) }
		return await RealPointer.press(at: at) ? [] : ["the pointer library did not load or found no window"]
	}

	/// Records where UIKit delivers each touch that begins in a window, and its view, without taking part in handling it.
	private final class ClickWitness: NSObject, UIGestureRecognizerDelegate {
		struct Touch { let point: CGPoint; let view: UIView? }
		private var touches: [Touch] = []
		private let recognizer = UIGestureRecognizer()

		init(on window: UIWindow?) {
			super.init()
			recognizer.delegate = self
			recognizer.cancelsTouchesInView = false
			recognizer.delaysTouchesEnded = false
			window?.addGestureRecognizer(recognizer)
		}

		func stop() -> [Touch] {
			recognizer.view?.removeGestureRecognizer(recognizer)
			return touches
		}

		func gestureRecognizer(_ recognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
			touches.append(Touch(point: touch.location(in: recognizer.view), view: touch.view))
			return false
		}
	}

	/// The text field with this accessible name, clicked as a person does, once it has taken focus.
	private static func focused(_ name: String, in window: UIWindow, until deadline: Date) async -> (UIView & UIKeyInput)? {
		let text = Text.whole(name)
		guard let target = await found(text, in: window, until: deadline, where: { $0.view is UIKeyInput }) else { return nil }
		guard await click(target).isEmpty, let field = target.view as? UIView & UIKeyInput else { return nil }
		while !field.isFirstResponder && Date() < deadline { try? await Task.sleep(for: .milliseconds(50)) }
		return field.isFirstResponder ? field : nil
	}

	private static func moveCaretToEnd(_ field: UIKeyInput) {
		guard let input = field as? UITextInput else { return }
		input.selectedTextRange = input.textRange(from: input.endOfDocument, to: input.endOfDocument)
	}

	private static func found(
		_ text: Text, in window: UIWindow, until deadline: Date, where accepted: (Shown) -> Bool = { _ in true }
	) async -> Shown? {
		while true {
			if let element = onScreen(text, in: window).first(where: accepted) { return element }
			if Date() >= deadline { return nil }
			try? await Task.sleep(for: .milliseconds(200))
		}
	}

	// MARK: Looks

	private static func misses(_ checks: [Check], in window: UIWindow) -> [String] {
		let shown = elements(of: window)
		let on = { (text: Text) in shown.filter { $0.isOnScreen && $0.texts.contains(where: text.reads) } }
		return checks.compactMap { check in
			if let text = check.visible { return on(text).isEmpty ? "\(text.described) is not on screen" : nil }
			if let text = check.absent { return on(text).isEmpty ? nil : "\(text.described) is on screen" }
			if let text = check.disabled {
				let matches = on(text)
				if matches.isEmpty { return "\(text.described) is not on screen" }
				return matches.contains { !$0.enabled } ? nil : "\(text.described) can be activated"
			}
			if let text = check.below, let above = check.under {
				guard let lower = on(text).first, let upper = on(above).first else {
					return "\(text.described) and \(above.described) are not both on screen"
				}
				return lower.frame.minY > upper.frame.minY ? nil : "\(text.described) is not below \(above.described)"
			}
			if let name = check.field, let value = check.value {
				let fields = on(.whole(name)).compactMap { $0.view.flatMap(fieldValue) }
				if fields.isEmpty { return "the text field \(JSON.quote(name)) is not on screen" }
				return fields.contains(value) ? nil : "the text field \(JSON.quote(name)) holds \(fields.map(JSON.quote).joined(separator: ", ")), not \(JSON.quote(value))"
			}
			if let text = check.clearOfWindowControls {
				guard let element = on(.whole(text)).first else { return "\(JSON.quote(text)) is not on screen" }
				guard let buttons = RealPointer.windowButtons() else { return "the pointer library did not load, so the window buttons were not read" }
				let seen = buttons.map { NSCoder.string(for: $0) }.joined(separator: ", ")
				guard let band = buttons.reduce(nil, { (union: CGRect?, frame) in union?.union(frame) ?? frame }), band.minY >= 0 else {
					return "the window buttons are not over the content (read: \(seen.isEmpty ? "none" : seen)), so the title bar is not hidden"
				}
				if element.frame.maxY <= band.minY || element.frame.minY >= band.maxY {
					return "\(JSON.quote(text)) at \(NSCoder.string(for: element.frame)) is not beside the window buttons at \(seen)"
				}
				return buttons.contains(where: element.frame.intersects)
					? "\(JSON.quote(text)) at \(NSCoder.string(for: element.frame)) is under the window buttons at \(seen)" : nil
			}
			if let id = check.label, let text = check.text {
				let labels = shown.filter { $0.identifier == id }
				if labels.isEmpty { return "the test label \(id) is not on screen" }
				return labels.contains { $0.texts.contains(text) } ? nil : "the test label \(id) reads \(labels.flatMap(\.texts).map(JSON.quote).joined(separator: ", ")), not \(JSON.quote(text))"
			}
			return "a look the Mac journey does not check"
		}
	}

	/// What the walk read when a step failed: the window, its scene's state and the elements' texts and frames, so a failure tells
	/// a page that never laid out from text that is somewhere else.
	private static func sight(of window: UIWindow) -> String {
		let state = switch window.windowScene?.activationState {
		case .foregroundActive: "foreground active"
		case .foregroundInactive: "foreground inactive"
		case .background: "background"
		case .unattached, nil: "unattached"
		@unknown default: "unknown"
		}
		let shown = elements(of: window)
		let read = shown.prefix(12).map { "\($0.texts.map(JSON.quote).joined(separator: "/")) at \(NSCoder.string(for: $0.frame))" }
		return "seen: window \(NSCoder.string(for: window.bounds.size)), scene \(state), \(shown.count) elements"
			+ (read.isEmpty ? "" : ": \(read.joined(separator: ", "))")
	}

	private static func fieldValue(_ view: UIView) -> String? {
		(view as? UITextField)?.text ?? (view as? UITextView)?.text
	}

	private static func onScreen(_ text: Text, in window: UIWindow) -> [Shown] {
		elements(of: window).filter { $0.isOnScreen && $0.texts.contains(where: text.reads) }
	}

	/// The accessibility elements under `window`, as a UI test reads them: an element's own texts (label, value, a field's
	/// placeholder) and the part of its frame no clipping box cuts away, in window points.
	private static func elements(of window: UIWindow) -> [Shown] {
		var shown: [Shown] = []
		func visit(_ view: UIView, clip: CGRect) {
			if view.isHidden || view.alpha < 0.01 || view.accessibilityElementsHidden { return }
			let frame = view.convert(view.bounds, to: window)
			if isElement(view) {
				shown.append(Shown(view: view, object: view, frame: frame.intersection(clip)))
				return
			}
			let inner = view.clipsToBounds ? clip.intersection(frame) : clip
			if let items = view.accessibilityElements, !items.isEmpty {
				for item in items {
					if let child = item as? UIView { visit(child, clip: inner); continue }
					guard let element = item as? UIAccessibilityElement, element.isAccessibilityElement else { continue }
					let screen = window.screen.coordinateSpace.convert(element.accessibilityFrame, to: window)
					shown.append(Shown(view: nil, object: element, frame: screen.intersection(inner)))
				}
				return
			}
			for child in view.subviews { visit(child, clip: inner) }
		}
		visit(window, clip: window.bounds)
		return shown
	}

	/// UIKit's own defaults (a label with text, a text field and a text view are elements) load only once an accessibility client
	/// such as a UI test connects; without one the walk applies them, as such a client would see them.
	private static let defaultsLoaded: Bool = {
		let label = UILabel()
		label.text = "x"
		return label.isAccessibilityElement
	}()

	private static func isElement(_ view: UIView) -> Bool {
		if view.isAccessibilityElement || defaultsLoaded { return view.isAccessibilityElement }
		if let label = view as? UILabel { return !(label.text ?? "").isEmpty }
		return view is UITextField || view is UITextView
	}

	private struct Shown {
		let view: UIView?
		let texts: [String]
		let frame: CGRect
		let enabled: Bool
		let identifier: String?

		@MainActor init(view: UIView?, object: NSObject, frame: CGRect) {
			self.view = view
			let field = view as? UITextField
			let label = object.accessibilityLabel ?? (view as? UILabel)?.text
			let value = object.accessibilityValue ?? view.flatMap(MacJourney.fieldValue)
			texts = [label, value, field?.placeholder].compactMap { $0 }.filter { !$0.isEmpty }
			self.frame = frame
			enabled = !object.accessibilityTraits.contains(.notEnabled) && (view as? UIControl)?.isEnabled != false
			identifier = (object as? UIAccessibilityIdentification)?.accessibilityIdentifier
		}

		var isOnScreen: Bool { !frame.isNull && frame.width * frame.height > 0 }
	}

	// MARK: The steps file, as mac-journey.ts writes it

	private enum Text: Decodable {
		case whole(String), start(String), part(String)

		private enum Keys: String, CodingKey { case startsWith, contains }

		init(from decoder: Decoder) throws {
			if let whole = try? decoder.singleValueContainer().decode(String.self) {
				self = .whole(whole)
				return
			}
			let keyed = try decoder.container(keyedBy: Keys.self)
			if let start = try keyed.decodeIfPresent(String.self, forKey: .startsWith) { self = .start(start) } else {
				self = .part(try keyed.decode(String.self, forKey: .contains))
			}
		}

		func reads(_ shown: String) -> Bool {
			switch self {
			case let .whole(text): shown == text
			case let .start(text): shown.hasPrefix(text)
			case let .part(text): shown.contains(text)
			}
		}

		var described: String {
			switch self {
			case let .whole(text): JSON.quote(text)
			case let .start(text): "\(JSON.quote(text).dropLast())…\""
			case let .part(text): "\"…\(JSON.quote(text).dropFirst().dropLast())…\""
			}
		}
	}

	private struct Typed: Decodable {
		let field: String
		let text: String
		let append: Bool
	}

	private struct Action: Decodable {
		let tap: Text?
		let type: Typed?
		let submit: String?
		let erase: String?
	}

	private struct Check: Decodable {
		let visible: Text?
		let absent: Text?
		let disabled: Text?
		let below: Text?
		let under: Text?
		let clearOfWindowControls: String?
		let field: String?
		let value: String?
		let label: String?
		let text: String?
	}

	private struct Step: Decodable {
		let action: Action?
		let checks: [Check]
		let timeout: Double

		private enum CodingKeys: String, CodingKey {
			case action = "do"
			case checks, timeout
		}
	}

	private struct Report {
		let step: Int
		let passed: Bool
		let failures: [String]
	}

	private static func json(_ texts: [String]) -> String { "[\(texts.map(JSON.quote).joined(separator: ","))]" }

	private enum JSON {
		static func quote(_ text: String) -> String {
			let data = try? JSONSerialization.data(withJSONObject: text, options: [.fragmentsAllowed, .withoutEscapingSlashes])
			return data.map { String(decoding: $0, as: UTF8.self) } ?? "\"\""
		}
	}
}
#endif
