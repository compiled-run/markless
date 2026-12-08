#if canImport(UIKit)
import Foundation
@testable import MarklessCore
@testable import MarklessMobile
import Testing
import UIKit

private let mobilePackage: URL = {
	var url = URL(fileURLWithPath: #filePath)
	for _ in 0..<6 { url.deleteLastPathComponent() }
	return url
}()

private func counterPayload() throws -> Data { try vectorPayload("counter") }

private func vectorPayload(_ name: String) throws -> Data {
	guard case let .object(fields) = try JSONValue.parse(ConformanceEngine.vectorData(mobilePackage.appendingPathComponent("conformance/\(name).json"))),
		let payload = fields.first(where: { $0.0 == "payload" })?.1
	else { throw HostError("no payload in the counter vector") }
	return Data(payload.jsonText.utf8)
}

private let styleFixture = mobilePackage.appendingPathComponent("src/adapters/ios/Tests/MarklessCoreTests/Fixtures/counter.native-style.json")

/// Inter from a Dragon checkout (`MARKLESS_DRAGON_DIR`, passed to the simulator as `TEST_RUNNER_MARKLESS_DRAGON_DIR`).
private func dragonFonts(for style: Data) throws -> [String: Data] {
	let dragon = try #require(ProcessInfo.processInfo.environment["MARKLESS_DRAGON_DIR"], "set TEST_RUNNER_MARKLESS_DRAGON_DIR")
	let export = try StyleExport.decode(style)
	return try Dictionary(uniqueKeysWithValues: export.fonts.map { ($0.id, try Data(contentsOf: URL(fileURLWithPath: dragon).appendingPathComponent($0.file))) })
}

@MainActor
private func tree(_ controller: MarklessViewController) throws -> ViewTree {
	controller.loadViewIfNeeded()
	return try #require(controller.tree)
}

@MainActor @Test func buildsTheCounterWithTraitsAndAppliesItsJournal() throws {
	let controller = try MarklessViewController(payload: counterPayload())
	let views = try tree(controller)
	let button = try #require(views.elements["h2"] as? UIButton)
	#expect(button.accessibilityTraits.contains(.button))
	#expect(button.accessibilityLabel == "Count 0")
	#expect(button.accessibilityIdentifier == "h2")
	let heading = try #require(views.labels["h1:text0"])
	#expect(heading.accessibilityTraits.contains(.header))
	#expect(heading.text == "Counter")
	let count = try #require(views.labels["h2:text0"])
	#expect(!count.isAccessibilityElement)
	#expect(!count.isUserInteractionEnabled)
	#expect(count.superview === button)
	#expect(count.textColor == .label)

	button.sendActions(for: .touchUpInside)
	#expect(count.text == "Count 1")
	#expect(button.accessibilityLabel == "Count 1")
	controller.perform(NativeAction(event: .activate, host: "h2"))
	#expect(count.text == "Count 2")
	#expect(heading.text == "Counter")
}

@MainActor @Test func attributesFollowStateAsPlatformState() throws {
	let controller = try MarklessViewController(payload: vectorPayload("attributes"))
	let views = try tree(controller)
	let heart = try #require(views.elements["h2"] as? UIButton)
	let clear = try #require(views.elements["h3"] as? UIButton)
	#expect(heart.accessibilityLabel == "Like")
	#expect(!heart.accessibilityTraits.contains(.selected))
	#expect(!clear.isEnabled)
	#expect(clear.accessibilityTraits.contains(.notEnabled))
	heart.sendActions(for: .touchUpInside)
	#expect(heart.accessibilityLabel == "Unlike")
	#expect(heart.accessibilityTraits.contains(.selected))
	#expect(clear.isEnabled)
	#expect(!clear.accessibilityTraits.contains(.notEnabled))
	clear.sendActions(for: .touchUpInside)
	#expect(heart.accessibilityLabel == "Like")
	#expect(!clear.isEnabled)
}

@MainActor @Test func armsAreBuiltAndRemovedInPlace() throws {
	let controller = try MarklessViewController(payload: vectorPayload("if"))
	let views = try tree(controller)
	let main = try #require(views.elements["h0"])
	let visible = { main.subviews.filter { !$0.isHidden }.map { $0.accessibilityIdentifier ?? "" } }
	#expect(visible() == ["h1", "h2", "h4"])
	#expect(views.labels["h3:text0"] == nil)
	controller.perform(NativeAction(event: .activate, host: "h2"))
	#expect(visible() == ["h1", "h2", "h3"])
	#expect(views.labels["h3:text0"]?.text == "The details are here")
	#expect(views.labels["h4:text0"] == nil)
	#expect(views.labels["h2:text0"]?.text == "Hide details")
	controller.perform(NativeAction(event: .activate, host: "h2"))
	#expect(visible() == ["h1", "h2", "h4"])
	#expect(throws: HostError.self) { try views.apply([.text(node: "h3:text0", value: "gone")]) }
}

@MainActor @Test func aHiddenElementInsideAControlTakesItsPlaceAndNameOnlyWhileShown() throws {
	let controller = try MarklessViewController(payload: vectorPayload("hidden-in-control"), store: MemoryStore())
	let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 402, height: 778))
	window.rootViewController = controller
	window.makeKeyAndVisible()
	let views = try tree(controller)
	let add = try #require(views.elements["h1"] as? UIButton)
	let count = try #require(views.elements["h2"])
	let link = try #require(views.elements["h4"] as? UIButton)
	let badge = try #require(views.elements["h6"])
	let width = { (view: UIView) -> CGFloat in
		controller.view.layoutIfNeeded()
		return view.frame.width
	}
	#expect(count.isHidden && badge.isHidden)
	#expect(add.accessibilityLabel == "Add")
	#expect(link.accessibilityLabel == "Cart")

	add.sendActions(for: .touchUpInside)
	#expect(!count.isHidden && !badge.isHidden)
	#expect(width(count) > 0 && width(badge) > 0)
	#expect(add.accessibilityLabel == "Add (1)")
	#expect(link.accessibilityLabel == "Cart 1 in cart")

	controller.perform(NativeAction(event: .activate, host: "h3"))
	#expect(count.isHidden && badge.isHidden)
	#expect(add.accessibilityLabel == "Add")
	#expect(link.accessibilityLabel == "Cart")
}

@Test func userDefaultsKeepEachValueAsItsOwnType() throws {
	let defaults = try #require(UserDefaults(suiteName: "markless-ios-host-tests"))
	defaults.removePersistentDomain(forName: "markless-ios-host-tests")
	let store = UserDefaultsStore(defaults)
	for value: NativeValue in [
		.string("1"), .number(1), .bool(true), .number(-2.5), .string(""),
		.array([.null, .number(1), .object([(key: "b", value: .string("x")), (key: "a", value: .bool(false))])]),
	] {
		store.write("k", value)
		#expect(store.read("k") == value)
	}
	store.write("k", .null)
	#expect(store.read("k") == nil)
}

@MainActor @Test func aLiveRegionAnnouncesItsChangeOnceAJournalIsApplied() throws {
	var spoken: [(text: String, assertive: Bool)] = []
	let controller = try MarklessViewController(payload: vectorPayload("live"), store: MemoryStore())
	let views = try tree(controller)
	views.announce = { spoken.append(($0, $1)) }
	// An atomic region (an <output>) is read whole; a polite region without aria-atomic reads only what changed.
	try views.apply([
		.text(node: "h2:text0", value: "1 in basket"),
		.text(node: "h5:text0", value: "Added 1"),
	])
	#expect(spoken.map(\.text) == ["1 in basket", "Added 1"])
	#expect(spoken.allSatisfy { !$0.assertive })
	spoken = []
	try views.apply([.text(node: "h3:text0", value: "Too many")])
	#expect(spoken.map(\.text) == ["Too many"])
	#expect(spoken.first?.assertive == true)
	spoken = []
	try views.apply([.text(node: "h7:text0", value: "Panel shown")])
	#expect(spoken.isEmpty)
}

@MainActor @Test func aTextareaSendsEachEditAndTakesWritesFromOtherHandlers() throws {
	var sent: [NativeAction] = []
	let controller = try MarklessViewController(payload: vectorPayload("notes"), store: MemoryStore())
	let views = try tree(controller)
	let area = try #require(views.elements["h1"] as? TextArea)
	#expect(area.text == "First line")
	#expect(area.accessibilityLabel == "Notes")
	#expect(area.isEditable)
	controller.view.frame = CGRect(x: 0, y: 0, width: 402, height: 874)
	controller.view.layoutIfNeeded()
	// Two lines tall, as Chrome's default rows="2".
	#expect(area.frame.height > 2 * (area.font?.lineHeight ?? 17))
	area.onChange.append { sent.append(NativeAction(event: .input, host: "h1", value: $0)) }
	area.text = "First line\nSecond line"
	area.delegate?.textViewDidChange?(area)
	#expect(sent.last?.value == "First line\nSecond line")
	try views.apply([.property(node: "h1", name: "value", value: "")])
	#expect(area.text == "")
}

@MainActor @Test func aFieldsKeysAndPasteRunItsHandlersAndPreventDefaultLeavesOutWhatTheyDo() throws {
	let controller = try MarklessViewController(payload: vectorPayload("text-keys"), store: MemoryStore())
	let views = try tree(controller)
	let field = try #require(views.elements["h1"] as? TextField)
	let area = try #require(views.elements["h2"] as? TextArea)
	let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 402, height: 874))
	window.rootViewController = controller
	window.makeKeyAndVisible()
	#expect(field.becomeFirstResponder())
	field.insertText("a")
	#expect(field.text == "a")
	field.sendActions(for: .editingChanged)
	#expect(field.delegate?.textFieldShouldReturn?(field) == false)
	#expect(field.text == "")
	#expect(views.labels["h3:text0"]?.text == "1 tags: a; 0 removed; last key Enter")
	// Backspace in the empty field: the handler takes it, and there was nothing to delete anyway.
	field.deleteBackward()
	#expect(views.labels["h3:text0"]?.text == "1 tags: a; 1 removed; last key Backspace")
	// The menu's Paste runs the handler, which prevents it, so nothing goes in (a test may not read the pasteboard).
	field.paste(nil)
	#expect(field.text == "")
	_ = field.onPaste?("x,y")
	#expect(views.labels["h4:text0"]?.text == "pasted x,y; sent")
	#expect(area.becomeFirstResponder())
	area.insertText("hi")
	area.delegate?.textViewDidChange?(area)
	area.insertText("\n")
	#expect(area.text == "")
	#expect(views.labels["h4:text0"]?.text == "pasted x,y; sent hi")
	// With the textarea empty, Enter is not prevented and breaks the line.
	area.insertText("\n")
	#expect(area.text == "\n")
}

@MainActor @Test func aTextFieldSendsItsTextAndTakesWritesFromOtherHandlers() throws {
	let controller = try MarklessViewController(payload: vectorPayload("input"), store: MemoryStore())
	let views = try tree(controller)
	let field = try #require(views.elements["h2"] as? UITextField)
	#expect(field.text == "Sam")
	#expect(field.accessibilityLabel == "Name")
	controller.view.frame = CGRect(x: 0, y: 0, width: 402, height: 874)
	controller.view.layoutIfNeeded()
	#expect(field.frame.height > 20)
	let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 402, height: 874))
	window.rootViewController = controller
	window.makeKeyAndVisible()
	#expect(field.becomeFirstResponder())
	field.sendActions(for: .editingDidEndOnExit)
	#expect(!field.isFirstResponder)
	#expect(field.becomeFirstResponder())
	// A tap outside the field blurs it, as on the web; a drag scrolls the page and keeps the keyboard up.
	let gestures = views.page.gestureRecognizers?.filter { $0 is UITapGestureRecognizer } ?? []
	#expect(gestures.count == 1 && gestures.allSatisfy { !$0.cancelsTouchesInView })
	#expect(views.root.gestureRecognizers?.isEmpty ?? true)
	views.keyboard.dismiss()
	#expect(!field.isFirstResponder)
	field.text = "Samantha"
	field.sendActions(for: .editingChanged)
	#expect(views.labels["h3:text0"]?.text == "Hello Samantha")
	#expect(field.text == "Samantha")
	try #require(views.elements["h4"] as? UIButton).sendActions(for: .touchUpInside)
	#expect(field.text == "Bo")
	#expect(views.labels["h3:text0"]?.text == "Hello Bo")
}

@MainActor @Test func aRangeIsASliderOnItsStepsThatSendsTheValueItLandsOn() throws {
	let controller = try MarklessViewController(payload: vectorPayload("range"), store: MemoryStore())
	let views = try tree(controller)
	let built = views.elements["h2"]
	let slider = try #require(built as? RangeSlider, "h2 is \(String(describing: built.map { type(of: $0) }))")
	controller.view.frame = CGRect(x: 0, y: 0, width: 402, height: 874)
	controller.view.layoutIfNeeded()
	#expect(slider.frame.width >= 129, "frame \(slider.frame)")
	#expect(slider.frame.height >= 31, "frame \(slider.frame)")
	#expect(slider.number == 5)
	#expect(slider.accessibilityLabel == "Volume")
	#expect(slider.accessibilityValue == "5")
	var sent: [String] = []
	slider.onInput = { sent.append($0) }
	slider.accessibilityIncrement()
	slider.accessibilityIncrement()
	#expect(slider.number == 7)
	#expect(sent == ["6", "7"])
}

@MainActor @Test func rowsAreBuiltRemovedAndMovedNotRebuilt() throws {
	let controller = try MarklessViewController(payload: vectorPayload("list"), store: MemoryStore())
	let views = try tree(controller)
	let list = try #require(views.elements["h5"])
	let rows = { list.subviews.filter { !$0.isHidden }.compactMap(\.accessibilityIdentifier) }
	#expect(rows() == ["h6@apple", "h6@pear"])
	let pear = try #require(views.labels["h6:text0@pear"])
	controller.perform(NativeAction(event: .activate, host: "h2"))
	#expect(rows() == ["h6@apple", "h6@pear", "h6@plum"])
	#expect(views.labels["h6:text0@plum"]?.text == "Plum")
	controller.perform(NativeAction(event: .activate, host: "h3"))
	#expect(rows() == ["h6@pear", "h6@plum"])
	#expect(views.labels["h6:text0@apple"] == nil)
	controller.perform(NativeAction(event: .activate, host: "h4"))
	#expect(rows() == ["h6@plum", "h6@pear"])
	#expect(views.labels["h6:text0@pear"] === pear)
}

// The stacking layout knows views by address, and a view allocated later at a removed marker's address was never laid out.
@MainActor @Test func aRemovedRowsMarkerIsForgottenByTheStackingLayout() throws {
	let controller = try MarklessViewController(payload: vectorPayload("list"), store: MemoryStore())
	let views = try tree(controller)
	let apple = try #require(views.elements["h6@apple"])
	let marker = try #require(apple.subviews.first { views.decorations.contains(ObjectIdentifier($0)) })
	controller.perform(NativeAction(event: .activate, host: "h3"))
	#expect(views.elements["h6@apple"] == nil)
	#expect(!views.decorations.contains(ObjectIdentifier(marker)))
}

@MainActor @Test func aRowsArmIsBuiltFromItsRowAndRebuiltAlone() throws {
	let controller = try MarklessViewController(payload: vectorPayload("script-async-rows"), store: MemoryStore())
	let views = try tree(controller)
	let list = try #require(views.elements["h8"])
	let rows = { list.subviews.filter { !$0.isHidden }.compactMap(\.accessibilityIdentifier) }
	#expect(rows() == ["component-edge:0/h2@apple", "component-edge:0/h2@missing"])
	#expect(views.labels["component-edge:0/h2:text0@missing"]?.text == "Looking up missing")
	controller.perform(NativeAction(event: .activate, host: "h6"))
	#expect(rows() == ["component-edge:0/h2@apple", "component-edge:0/h2@missing", "component-edge:0/h2@cherry"])
	let apple = try #require(views.elements["component-edge:0/h2@apple"])
	try views.apply([.arm(node: "component-edge:0/boundary:0@missing", index: nil)])
	#expect(rows() == ["component-edge:0/h2@apple", "component-edge:0/h2@cherry"])
	try views.apply([.arm(node: "component-edge:0/boundary:0@missing", index: 1)])
	#expect(rows() == ["component-edge:0/h2@apple", "component-edge:0/h2@missing", "component-edge:0/h2@cherry"])
	#expect(views.elements["component-edge:0/h2@apple"] === apple)
	try views.apply([.rows(node: "repeat:0", keys: ["cherry", "missing", "apple"])])
	#expect(rows() == ["component-edge:0/h2@cherry", "component-edge:0/h2@missing", "component-edge:0/h2@apple"])
	controller.perform(NativeAction(event: .activate, host: "h7"))
	#expect(rows() == ["component-edge:0/h2@apple"])
	#expect(views.labels["component-edge:0/h2:text0@missing"] == nil)
}

@MainActor @Test func aPageOpensAtItsRouteAndNavigatesFromScratch() throws {
	let controller = try MarklessViewController(payload: vectorPayload("route"), store: MemoryStore(), route: "/apple")
	let before = try tree(controller)
	#expect(before.labels["h1:text0"]?.text == "Fruit apple")
	let link = try #require(before.elements["component-edge:1"] as? UIButton)
	#expect(link.accessibilityTraits.contains(.link))
	#expect(link.accessibilityLabel == "Go to pear")
	link.sendActions(for: .touchUpInside)
	let after = try #require(controller.tree)
	#expect(after !== before)
	#expect(after.labels["h1:text0"]?.text == "Fruit pear")
	#expect(after.page.superview === controller.view)
	#expect(before.page.superview == nil)
	#expect(throws: HostError.self) { try MarklessViewController(payload: vectorPayload("route"), store: MemoryStore(), route: "/apple/seeds") }
}

/// The attributes rung's payload with a `/1` export written from it: two assignments that differ in the heart's background.
private func toggleExport(initial: Int = 0) throws -> (NativeViewPayload, Data) {
	var url = URL(fileURLWithPath: #filePath)
	for _ in 0..<6 { url.deleteLastPathComponent() }
	guard case let .object(fields) = try JSONValue.parse(ConformanceEngine.vectorData(url.appendingPathComponent("conformance/attributes.json"))),
		let json = fields.first(where: { $0.0 == "payload" })?.1
	else { throw PayloadError(path: "vector", reason: "no payload") }
	let payload = try NativeViewPayload.decode(json)
	let texts = Dictionary(uniqueKeysWithValues: try NativeRuntime(payload: payload).texts().map { ($0.node, $0.text) })
	func nodes(_ red: Int) -> String {
		payload.nodes.map { node in
			let text = node.isText ? "\"\(texts[node.id]!)\"" : "null"
			let writes = node.isText ? "" : #"{"kind":"background-color","color":{"r":\#(node.id == "h2" ? red : 0),"g":0,"b":0,"alpha":255},"key":"backgroundColor"}"#
			return #"{"id":"\#(node.id)","parent":\#(node.parent.map { "\"\($0)\"" } ?? "null"),"kind":"\#(node.isText ? "text" : "element")","native":"\#(node.isText ? "DragonTextView" : "DragonBoxView")","text":\#(text),"frame":{"x":0,"y":0,"width":30,"height":30},"borderWidths":\#(node.isText ? "null" : #"{"top":0,"right":0,"bottom":0,"left":0}"#),"writes":[\#(writes)]}"#
		}.joined(separator: ",")
	}
	let export = #"""
		{"schema":"dragon.native-style-export/1","units":"device px; frames relative to the parent box","fonts":[],"targets":{"ios":{"backend":"uikit","viewport":{"width":402,"height":778},"dpr":3,
		"states":[{"key":"doc/app#state:liked","domain":[false,true]}],"initial":\#(initial),
		"assignments":[{"values":{"doc/app#state:liked":false},"nodes":[\#(nodes(10))]},{"values":{"doc/app#state:liked":true},"nodes":[\#(nodes(200))]}],
		"next":[[[0,1]],[[0,1]]]}}}
		"""#
	return (payload, Data(export.utf8))
}

@MainActor @Test func aStyledCellMovesEveryViewToTheNextAssignment() throws {
	let (_, export) = try toggleExport()
	let controller = try MarklessViewController(payload: vectorPayload("attributes"), style: export, store: MemoryStore())
	let views = try tree(controller)
	let heart = try #require(views.elements["h2"] as? UIButton)
	var red: CGFloat = 0
	heart.backgroundColor?.getRed(&red, green: nil, blue: nil, alpha: nil)
	#expect(Int((red * 255).rounded()) == 10)
	heart.sendActions(for: .touchUpInside)
	heart.backgroundColor?.getRed(&red, green: nil, blue: nil, alpha: nil)
	#expect(Int((red * 255).rounded()) == 200)
	#expect(heart.accessibilityLabel == "Unlike")
}

@MainActor @Test func aStateChangePlacesOnlyTheViewsWhoseStyleItChanged() throws {
	let (_, export) = try toggleExport()
	let controller = try MarklessViewController(payload: vectorPayload("attributes"), style: export, store: MemoryStore())
	let views = try tree(controller)
	let heart = try #require(views.elements["h2"] as? UIButton)
	// Every other box keeps its style across the toggle: a mark left on one shows whether it was placed again.
	let (id, other) = try #require(views.elements.first { $0.key != "h2" && $0.value.backgroundColor != nil })
	other.backgroundColor = .blue
	var red: CGFloat = 0
	for expected in [200, 10] {
		heart.sendActions(for: .touchUpInside)
		heart.backgroundColor?.getRed(&red, green: nil, blue: nil, alpha: nil)
		#expect(Int((red * 255).rounded()) == expected)
		#expect(other.backgroundColor == .blue, "\(id) was placed again with the style it already had")
	}
}

@MainActor @Test func aModalOverlayLiftsIntoItsTopLayerAndReturns() throws {
	let controller = try MarklessViewController(payload: vectorPayload("overlay"), store: MemoryStore())
	let views = try tree(controller)
	#expect(controller.view.gestureRecognizers?.contains { $0 is PointerObserver && !$0.cancelsTouchesInView } == true)
	let overlay = try #require(views.elements["component-edge:2/h2"] as? OverlayElementView)
	let home = try #require(overlay.superview)
	#expect(overlay.isHidden)
	try #require(views.elements["component-edge:1/h1"] as? UIButton).sendActions(for: .touchUpInside)
	let layer = try #require(controller.view.subviews.last as? OverlayLayerView)
	#expect(layer.node == "component-edge:2/h2")
	#expect(overlay.isDescendant(of: layer))
	#expect(!overlay.isHidden)
	#expect(layer.accessibilityViewIsModal)
	#expect(views.root.accessibilityElementsHidden)
	controller.perform(NativeAction(event: .pointerdown, host: "component-edge:2/h2"))
	controller.perform(NativeAction(event: .pointerup, host: "component-edge:2/h2"))
	#expect(overlay.superview === home)
	#expect(overlay.isHidden)
	#expect(layer.superview == nil)
	#expect(!views.root.accessibilityElementsHidden)
	try #require(views.elements["component-edge:1/h1"] as? UIButton).sendActions(for: .touchUpInside)
	let again = try #require(controller.view.subviews.last as? OverlayLayerView)
	#expect(again.accessibilityPerformEscape())
	#expect(overlay.superview === home)
	#expect(again.superview == nil)
}

@MainActor @Test func touchesAreNumberedPerScreenAndAScrollTakingOneCancelsIt() throws {
	let controller = try MarklessViewController(payload: vectorPayload("touch"), store: MemoryStore())
	let views = try tree(controller)
	#expect(controller.view.gestureRecognizers?.contains { $0 is PointerObserver && !$0.cancelsTouchesInView } == true)
	let host = try #require(views.overlays)
	let log = { views.labels["h1:text0"]?.text ?? "" }
	let knob = try #require(views.elements["h3"])
	let other = try #require(views.elements["h4"])
	let now = ProcessInfo.processInfo.systemUptime
	let (first, second, third) = (NSObject(), NSObject(), NSObject())
	host.touch(.pointerdown, ObjectIdentifier(first), under: knob, at: CGPoint(x: 40, y: 120), time: now)
	#expect(log().contains(" down:pad/touch/1/0/1/40,120/true/"))
	host.touch(.pointermove, ObjectIdentifier(first), under: other, at: CGPoint(x: 64.5, y: 190), time: now)
	host.touch(.pointerup, ObjectIdentifier(first), under: other, at: CGPoint(x: 64.5, y: 190), time: now)
	#expect(log().hasSuffix(" move:pad/-1/1/64.5 up:pad/0/0 out:pad/none leave:pad leave:main"))
	host.touch(.pointerdown, ObjectIdentifier(second), under: other, at: CGPoint(x: 40, y: 190), time: now)
	#expect(log().hasSuffix(" over:other enter:main enter:other"))
	host.scrollBegan(ObjectIdentifier(UIScrollView()))
	#expect(log().hasSuffix(" over:other enter:main enter:other"))
	host.scrollBegan(ObjectIdentifier(views.page))
	#expect(log().hasSuffix(" cancel:other out:other leave:other leave:main"))
	host.touch(.pointermove, ObjectIdentifier(second), under: other, at: CGPoint(x: 40, y: 150), time: now)
	host.touch(.pointerup, ObjectIdentifier(second), under: other, at: CGPoint(x: 40, y: 150), time: now)
	#expect(log().hasSuffix(" cancel:other out:other leave:other leave:main"))
	host.touch(.pointerdown, ObjectIdentifier(third), under: knob, at: CGPoint(x: 1, y: 2), time: now)
	#expect(log().hasSuffix(" down:pad/touch/3/0/1/1,2/true/\(formatJavaScriptNumber((now - host.timeOrigin) * 1000))"))
}

@MainActor @Test func journalNamingAnUnknownNodeIsAnError() throws {
	let controller = try MarklessViewController(payload: counterPayload())
	let views = try tree(controller)
	#expect(throws: HostError.self) { try views.apply([.text(node: "h9:text0", value: "x")]) }
}

@MainActor @Test func paintsDragonsExport() throws {
	let style = try Data(contentsOf: styleFixture)
	let controller = try MarklessViewController(payload: counterPayload(), style: style, fonts: dragonFonts(for: style))
	let views = try tree(controller)
	let button = try #require(views.elements["h2"] as? UIButton)
	#expect(button.frame == CGRect(x: 424.453125 / 3, y: 101, width: 357.09375 / 3, height: 52))
	#expect(button.layer.borderWidth == 2)
	#expect(button.layer.cornerRadius == 12)
	#expect(button.backgroundColor == UIColor(red: 37 / 255, green: 99 / 255, blue: 235 / 255, alpha: 1))
	let count = try #require(views.labels["h2:text0"])
	#expect(count.font.pointSize == 20)
	#expect(count.font.fontName == "Inter-Regular")
	#expect(views.labels["h1:text0"]?.font.fontName == "Inter-Bold")
	var rgba: (CGFloat, CGFloat, CGFloat, CGFloat) = (0, 0, 0, 0)
	#expect(count.textColor.getRed(&rgba.0, green: &rgba.1, blue: &rgba.2, alpha: &rgba.3))
	#expect([rgba.0, rgba.1, rgba.2, rgba.3] == [1, 1, 1, 1])
	#expect(count.frame == CGRect(x: 22, y: 14, width: 225.09375 / 3, height: 24))
}

@MainActor @Test func refusesMissingOrWrongFonts() throws {
	let style = try Data(contentsOf: styleFixture)
	#expect(throws: HostError.self) { try MarklessViewController(payload: counterPayload(), style: style) }
	let fonts = try dragonFonts(for: style)
	let swapped = Dictionary(uniqueKeysWithValues: zip(fonts.keys, fonts.values.reversed()))
	#expect(throws: HostError.self) { try MarklessViewController(payload: counterPayload(), style: style, fonts: swapped) }
}

@MainActor @Test func aSystemSheetKeepsItsContentOffThePageAndPresentsAPageSheet() throws {
	let controller = try MarklessViewController(payload: vectorPayload("sheet"), store: MemoryStore())
	let views = try tree(controller)
	let sheet = try #require(views.sheets["sheet:component-edge:0"])
	let field = try #require(views.elements["h5"] as? UITextField)
	#expect(field.isDescendant(of: sheet.content))
	#expect(!sheet.content.isDescendant(of: views.root))
	#expect(views.labels["h11:text0"]?.text == "Osaka")

	let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 402, height: 874))
	window.rootViewController = controller
	window.makeKeyAndVisible()
	try #require(views.elements["h3"] as? UIButton).sendActions(for: .touchUpInside)
	guard case let .shown(presented) = sheet.state else { Issue.record("the sheet did not present"); return }
	#expect(controller.presentedViewController === presented)
	#expect(presented.modalPresentationStyle == .pageSheet)
	#expect(!presented.isModalInPresentation)
	let presentation = try #require(presented.sheetPresentationController)
	#expect(presentation.detents.map(\.identifier) == [.medium, .large])
	#expect(presentation.selectedDetentIdentifier == .medium)
	#expect(presentation.prefersGrabberVisible)
	#expect(presentation.largestUndimmedDetentIdentifier == nil)
	presented.loadViewIfNeeded()
	#expect(sheet.content.isDescendant(of: presented.view))

	// Stands in for the person's swipe: UIKit calls this after the sheet has gone.
	sheet.presentationControllerDidDismiss(presentation)
	guard case .closed = sheet.state else { Issue.record("the sheet is not closed after the platform dismissed it"); return }

	field.text = "Porto"
	field.sendActions(for: .editingChanged)
	#expect(views.labels["h6:text0"]?.text == "Use Porto")
	try #require(views.elements["h6"] as? UIButton).sendActions(for: .touchUpInside)
	#expect(views.labels["h2:text0"]?.text == "Ship to Porto")
}

@MainActor @Test func aButtonPressedInASheetTakesFocusFromTheSheetsField() throws {
	let controller = try MarklessViewController(payload: vectorPayload("sheet"), store: MemoryStore())
	let views = try tree(controller)
	let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 402, height: 874))
	window.rootViewController = controller
	window.makeKeyAndVisible()
	try #require(views.elements["h3"] as? UIButton).sendActions(for: .touchUpInside)
	guard case let .shown(presented) = try #require(views.sheets["sheet:component-edge:0"]).state else {
		Issue.record("the sheet did not present")
		return
	}
	// The presentation animates in; its view goes into the window now, outside the page as a shown sheet's is.
	window.addSubview(presented.view)
	let field = try #require(views.elements["h5"] as? UITextField)
	#expect(!field.isDescendant(of: views.page))
	#expect(field.becomeFirstResponder())
	try #require(views.elements["h6"] as? UIButton).sendActions(for: .touchUpInside)
	#expect(!field.isFirstResponder)
}

@MainActor @Test func aSheetOpenAtMountWaitsForThePageToBeOnScreen() throws {
	let payload = try JSONValue.parse(vectorPayload("sheet"))
	guard case var .object(fields) = payload, let cells = fields.firstIndex(where: { $0.0 == "cells" }) else { throw HostError("no cells") }
	fields[cells].1 = .array([
		.object([("id", .string("state:picking")), ("name", .string("picking")), ("initial", .bool(true))]),
		.object([("id", .string("state:city")), ("name", .string("city")), ("initial", .string(""))]),
		.object([("id", .string("state:shipTo")), ("name", .string("shipTo")), ("initial", .string("nowhere yet"))]),
	])
	let controller = try MarklessViewController(payload: Data(JSONValue.object(fields).jsonText.utf8), store: MemoryStore())
	let sheet = try #require(try tree(controller).sheets["sheet:component-edge:0"])
	guard case .waitingForWindow = sheet.state else { Issue.record("an open sheet presented before its page was on screen"); return }
	let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 402, height: 874))
	window.rootViewController = controller
	window.makeKeyAndVisible()
	controller.viewDidAppear(false)
	guard case .shown = sheet.state else { Issue.record("the sheet did not present when its page appeared"); return }
}

/// The counter's payload in a styled export where its main is a 200 point tall scroll container, its button 300 points
/// down inside it, and the page 1000 points taller than the screen.
private func scrollingCounterExport() throws -> Data {
	let node = { (id: String, parent: String?, text: String?, y: Int, height: Int, extra: String) in
		#"{"id":"\#(id)","parent":\#(parent.map { "\"\($0)\"" } ?? "null"),"kind":"\#(text == nil ? "element" : "text")","native":"\#(text == nil ? "DragonBoxView" : "DragonTextView")","text":\#(text.map { "\"\($0)\"" } ?? "null"),"frame":{"x":0,"y":\#(y),"width":\#(id == "h0" ? 1206 : 300),"height":\#(height)},"borderWidths":\#(text == nil ? #"{"top":0,"right":0,"bottom":0,"left":0}"# : "null"),"writes":[],\#(extra)}"#
			.replacingOccurrences(of: ",}", with: "}")
	}
	let scroller = #""writes":[{"kind":"scroll-container","x":true,"y":true,"key":"dragonScroll.range"}],"scrollRange":{"minX":0,"maxX":0,"minY":0,"maxY":600}"#
	let nodes = [
		node("h0", nil, nil, 0, 600, "").replacingOccurrences(of: #""writes":[]"#, with: scroller),
		node("h1", "h0", nil, 0, 60, ""), node("h1:text0", "h1", "Counter", 0, 60, ""),
		node("h2", "h0", nil, 900, 60, ""), node("h2:text0", "h2", "Count 0", 0, 60, ""),
	].joined(separator: ",")
	return Data(#"""
		{"schema":"dragon.native-style-export/1","units":"device px; frames relative to the parent box","fonts":[],"targets":{"ios":{"backend":"uikit","viewport":{"width":402,"height":778},"dpr":3,
		"states":[],"initial":0,"assignments":[{"values":{},"pageScroll":{"minX":0,"maxX":0,"minY":0,"maxY":3000},"nodes":[\#(nodes)]}],"next":[[]]}}}
		"""#.utf8)
}

@MainActor @Test func aScrollContainerAndThePageScrollAndBringAnElementIntoView() throws {
	let controller = try MarklessViewController(payload: counterPayload(), style: try scrollingCounterExport(), store: MemoryStore())
	let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 402, height: 778))
	window.rootViewController = controller
	window.makeKeyAndVisible()
	controller.view.layoutIfNeeded()
	let views = try tree(controller)
	#expect(views.page.contentSize == CGSize(width: 402, height: 778 + 1000))
	let box = try #require(views.elements["h0"]?.subviews.compactMap { $0 as? UIScrollView }.first)
	#expect(box.frame == CGRect(x: 0, y: 0, width: 402, height: 200))
	#expect(box.contentSize == CGSize(width: 402, height: 400))
	let button = try #require(views.elements["h2"])
	#expect(button.superview === box)
	#expect(button.frame == CGRect(x: 0, y: 300, width: 100, height: 20))
	let inset = views.page.adjustedContentInset.top
	// scrollIntoView(): the box scrolls to its end (200), and the page brings the button, now 100 points down, to the top.
	views.bringIntoView(button, block: scrollIntoViewAlign.block, inline: scrollIntoViewAlign.inline)
	#expect(box.contentOffset.y == 200)
	#expect(views.page.contentOffset.y + inset == 100)
	// focus() on a fully shown element scrolls nothing.
	views.bringIntoView(button, block: focusIntoViewAlign.block, inline: focusIntoViewAlign.inline)
	#expect(box.contentOffset.y == 200)
	#expect(views.page.contentOffset.y + inset == 100)
}

/// The counter's payload in a styled export where its button clips its children inside a 3 device px border, as a card link
/// with `overflow: hidden` and a border does.
private func clippingButtonCounterExport() throws -> Data {
	let side = #"{"r":0,"g":0,"b":0,"alpha":255}"#
	let border = #""borderWidths":{"top":3,"right":3,"bottom":3,"left":3},"writes":[{"kind":"padding-box-clip","key":"dragonClip.frame"},{"kind":"border-widths","key":"dragonBorder.widths"},{"kind":"border-styles","styles":["solid","solid","solid","solid"],"key":"dragonBorder.styles"},{"kind":"border-colors","colors":[\#(side),\#(side),\#(side),\#(side)],"key":"dragonBorder.colors"}]"#
	let none = #""borderWidths":{"top":0,"right":0,"bottom":0,"left":0},"writes":[]"#
	let nodes = [
		#"{"id":"h0","parent":null,"kind":"element","native":"DragonBoxView","text":null,"frame":{"x":0,"y":0,"width":1206,"height":600},\#(none)}"#,
		#"{"id":"h1","parent":"h0","kind":"element","native":"DragonBoxView","text":null,"frame":{"x":0,"y":0,"width":1206,"height":60},\#(none)}"#,
		#"{"id":"h1:text0","parent":"h1","kind":"text","native":"DragonTextView","text":"Counter","frame":{"x":0,"y":0,"width":300,"height":60},"borderWidths":null,"writes":[]}"#,
		#"{"id":"h2","parent":"h0","kind":"element","native":"DragonBoxView","text":null,"frame":{"x":0,"y":300,"width":600,"height":120},\#(border)}"#,
		#"{"id":"h2:text0","parent":"h2","kind":"text","native":"DragonTextView","text":"Count 0","frame":{"x":3,"y":3,"width":300,"height":60},"borderWidths":null,"writes":[]}"#,
	].joined(separator: ",")
	return Data(#"""
		{"schema":"dragon.native-style-export/1","units":"device px; frames relative to the parent box","fonts":[],"targets":{"ios":{"backend":"uikit","viewport":{"width":402,"height":778},"dpr":3,
		"states":[],"initial":0,"assignments":[{"values":{},"pageScroll":{"minX":0,"maxX":0,"minY":0,"maxY":0},"nodes":[\#(nodes)]}],"next":[[]]}}}
		"""#.utf8)
}

@MainActor @Test func aButtonThatClipsItsChildrenTakesATouchAnywhereInIt() throws {
	let controller = try MarklessViewController(payload: counterPayload(), style: try clippingButtonCounterExport(), store: MemoryStore())
	let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 402, height: 778))
	window.rootViewController = controller
	window.makeKeyAndVisible()
	controller.view.layoutIfNeeded()
	let views = try tree(controller)
	let button = try #require(views.elements["h2"] as? UIButton)
	#expect(button.subviews.contains { $0 is PaddingClipView })
	for point in [CGPoint(x: 100, y: 20), CGPoint(x: 10, y: 10), CGPoint(x: 190, y: 30)] {
		#expect(window.hitTest(button.convert(point, to: window), with: nil) === button, "\(point)")
	}
}

@MainActor @Test func aLiveRegionWhoseAttributesFollowStateSpeaksAsTheyReadNow() throws {
	var spoken: [(text: String, assertive: Bool)] = []
	let controller = try MarklessViewController(payload: vectorPayload("live-follows"), store: MemoryStore())
	let views = try tree(controller)
	views.announce = { spoken.append(($0, $1)) }
	// aria-live="polite" while playing: the next slide is read.
	controller.perform(NativeAction(event: .activate, host: "h3"))
	#expect(spoken.map(\.text) == ["Slide 2"])
	#expect(spoken.first?.assertive == false)
	// aria-live="off" once paused: nothing is read.
	spoken = []
	controller.perform(NativeAction(event: .activate, host: "h4"))
	controller.perform(NativeAction(event: .activate, host: "h3"))
	#expect(spoken.isEmpty)
	// role="alert" once it fails: read at once, whole.
	controller.perform(NativeAction(event: .activate, host: "h5"))
	#expect(spoken.map(\.text) == ["Upload failed"])
	#expect(spoken.first?.assertive == true)
}
@MainActor @Test func aRowsLiveRegionSpeaksByItsOwnRowsRule() throws {
	var spoken: [(text: String, assertive: Bool)] = []
	let controller = try MarklessViewController(payload: vectorPayload("row-live"), store: MemoryStore())
	let views = try tree(controller)
	views.announce = { spoken.append(($0, $1)) }
	// The report's row turns role="alert": its own change is read at once.
	controller.perform(NativeAction(event: .activate, host: "h4"))
	#expect(spoken.map(\.text) == ["Report failed"], "\(spoken)")
	#expect(spoken.first?.assertive == true)
	// Back to role="status": read politely; the photo's row, unchanged, says nothing.
	spoken = []
	controller.perform(NativeAction(event: .activate, host: "h4"))
	#expect(spoken.map(\.text) == ["Report saved"], "\(spoken)")
	#expect(spoken.first?.assertive == false)
}

/// Which rows and which columns of a field hold dark pixels once it is drawn, holding `text`.
@MainActor private func inked(_ field: UITextField, _ text: String) throws -> (rows: [Int], columns: [Int]) {
	let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 354, height: 42))
	field.frame = window.bounds
	field.backgroundColor = .white
	window.addSubview(field)
	window.isHidden = false
	field.text = text
	field.layoutIfNeeded()
	func display(_ layer: CALayer) {
		layer.layoutIfNeeded()
		layer.setNeedsDisplay()
		layer.displayIfNeeded()
		for sub in layer.sublayers ?? [] { display(sub) }
	}
	display(field.layer)
	let format = UIGraphicsImageRendererFormat()
	format.scale = 1
	let image = UIGraphicsImageRenderer(bounds: field.bounds, format: format).image { field.layer.render(in: $0.cgContext) }
	let cg = try #require(image.cgImage)
	let pixels = try #require(cg.dataProvider?.data as Data?)
	let dark = { (x: Int, y: Int) in pixels[y * cg.bytesPerRow + x * 4] < 128 }
	return ((0..<42).filter { y in (0..<354).contains { dark($0, y) } }, (0..<354).filter { x in (0..<42).contains { dark(x, $0) } })
}

/// A styled field draws the value it holds in Dragon's editor box, in the editor's font: Ahem inks each character as a 1em box.
@MainActor @Test func aStyledTextFieldDrawsItsValueInItsEditorBox() throws {
	let dragon = try #require(ProcessInfo.processInfo.environment["MARKLESS_DRAGON_DIR"], "set TEST_RUNNER_MARKLESS_DRAGON_DIR")
	let ahem = try Data(contentsOf: URL(fileURLWithPath: dragon).appendingPathComponent("vendor/fonts/Ahem.ttf"))
	let face = try #require(CTFontManagerCreateFontDescriptorFromData(ahem as CFData)) as UIFontDescriptor
	let field = TextField()
	try field.paint(
		.init(editor: Frame(x: 17, y: 13, width: 309, height: 16), fontFamily: "Ahem", fontSize: 16, color: RGBA(r: 0, g: 0, b: 0, alpha: 255), placeholder: nil),
		faces: ["Ahem": face])
	let ink = try inked(field, "milk")
	#expect(ink.rows.first.map { (12...14).contains($0) } == true, "\(ink.rows)")
	#expect(ink.rows.last.map { (27...29).contains($0) } == true, "\(ink.rows)")
	#expect(ink.columns.first.map { (16...18).contains($0) } == true, "\(ink.columns)")
	#expect(ink.columns.last.map { (79...81).contains($0) } == true, "\(ink.columns)")
}

/// A styled search field's clear button sits in Dragon's cancel box, shows while editing, and empties the field as typing does.
@MainActor @Test func aStyledSearchFieldsClearButtonEmptiesItAsTypingDoes() throws {
	let field = TextField(frame: CGRect(x: 0, y: 0, width: 354, height: 42))
	let font = UIFont.systemFont(ofSize: 16).fontDescriptor
	try field.paint(
		.init(editor: Frame(x: 17, y: 13, width: 309, height: 16), fontFamily: "s", fontSize: 16, color: nil, placeholder: nil, clear: Frame(x: 327, y: 17.5, width: 7, height: 7)),
		faces: ["s": font])
	#expect(field.clearButtonMode == .whileEditing)
	#expect(field.clearButtonRect(forBounds: field.bounds) == CGRect(x: 327, y: 17.5, width: 7, height: 7))
	var sent: [String] = []
	field.addAction(UIAction { [weak field] _ in sent.append(field?.text ?? "-") }, for: .editingChanged)
	field.text = "milk"
	#expect(field.delegate?.textFieldShouldClear?(field) == false)
	#expect(field.text == "")
	#expect(sent == [""])
	try field.paint(.init(editor: Frame(x: 17, y: 13, width: 309, height: 16), fontFamily: "s", fontSize: 16, color: nil, placeholder: nil), faces: ["s": font])
	#expect(field.clearButtonMode == .never)
}
#endif
