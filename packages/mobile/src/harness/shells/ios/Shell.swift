import AVFoundation
import MarklessCore
import MarklessMobile
import UIKit

/// The proof build's device: the phone's own, except that it lists every call it receives in the label
/// `markless-device-calls`, a `markless-proof://device/<value>?value=<json>` link sets a live value (the simulator shares
/// the Mac's network, so it cannot go offline by itself), and its camera is a test double: the simulator has none. The
/// camera permission prompt and the preview view class are the host's real ones; the frames are a drawn test pattern,
/// and a photo is that pattern written to a file. Its recorder is a test double too: the Mac running the simulator may
/// have no microphone. The microphone prompt and `recorder.access` are real; while recording, seconds tick from a timer,
/// and the clip is a generated tone written to a file the real player plays. `markless-microphone` shows whether one records.
/// `markless-engine-starts` shows how many times the app started its script engine.
@MainActor
final class ProofDevice: NativeDevice {
	static let shared = ProofDevice()
	let platform = PlatformDevice()
	let label = UILabel()
	let cameraLabel = UILabel()
	let microphoneLabel = UILabel()
	let engineLabel = UILabel()
	private var calls: [String] = []
	private var faked: [String: NativeValue] = [:]
	private var watchers: [String: [@MainActor (NativeValue) -> Void]] = [:]
	private var cameraReady: [String: Bool] = [:]
	private var cameraFacing: [String: String] = [:]
	private var waitingForReady: [String: [() -> Void]] = [:]
	private var recording: [String: Int] = [:]
	private var recorderFields: [String: [String: NativeValue]] = [:]
	private var ticking: Timer?

	init() {
		for (view, id, text) in [(label, "markless-device-calls", "calls: none"), (cameraLabel, "markless-camera", "camera off"), (microphoneLabel, "markless-microphone", "microphone off"), (engineLabel, "markless-engine-starts", "engine starts: 0")] {
			view.accessibilityIdentifier = id
			view.font = .systemFont(ofSize: 12)
			view.textColor = .secondaryLabel
			view.text = text
		}
		MarklessScripting.shared.engineStarted = { [engineLabel] starts in engineLabel.text = "engine starts: \(starts)" }
	}

	private func key(_ name: String, _ object: String?) -> String { object.map { "\($0)#\(name)" } ?? name }

	private func emit(_ name: String, _ object: String?, _ value: NativeValue) {
		for changed in watchers[key(name, object)] ?? [] { changed(value) }
	}

	func read(_ name: String, object: String?) throws -> NativeValue {
		if let object, name.hasPrefix("recorder.") { return recorderField(object, name) }
		if let object, name == "camera.ready" { return .bool(cameraReady[object] ?? false) }
		if let object, name == "camera.facing" { return .string(cameraFacing[object] ?? "back") }
		return try faked[name] ?? platform.read(name, object: object)
	}

	func watch(_ name: String, object: String?, _ changed: @escaping @MainActor (NativeValue) -> Void) throws {
		watchers[key(name, object), default: []].append(changed)
		if object != nil, name.hasPrefix("camera.") || name.hasPrefix("recorder.") { return }
		try platform.watch(name, object: object) { [weak self] value in if self?.faked[name] == nil { changed(value) } }
	}

	func call(_ name: String, object: String?, _ arguments: [NativeValue], settle: (@MainActor (DeviceOutcome) -> Void)?) throws {
		calls.append(name)
		label.text = "calls: " + calls.joined(separator: ", ")
		// The browser would cover the app the flow reads: the call is listed and goes no further.
		if name == "browser.open" { return settle?(.value(.null)) ?? () }
		if let object, name == "recorder.active" { return record(object, arguments.first == .bool(true)) }
		guard let object, name.hasPrefix("camera.") else { return try platform.call(name, object: object, arguments, settle: settle) }
		switch name {
		case "camera.facing":
			if case let .string(facing)? = arguments.first { cameraFacing[object] = facing }
		case "camera.takePhoto":
			if cameraRefused() {
				settle?(.error(name: "NotAllowedError", message: "The camera was refused"))
				return
			}
			let take: () -> Void = { _ = settle?(ProofDevice.photo()) }
			if cameraReady[object] == true { take() } else { waitingForReady[object, default: []].append(take) }
		default:
			throw HostError("the test camera has no call \(name)")
		}
	}

	func release(_ object: String) {
		platform.release(object)
		if recorderFields[object] != nil {
			recording[object] = nil
			setRecorder(object, "recorder.active", .bool(false))
			setRecorder(object, "recorder.seconds", .number(0))
			setRecorder(object, "recorder.clip", .null)
		}
		if cameraReady[object] != nil { setReady(object, false) }
	}

	private func recorderField(_ object: String, _ name: String) -> NativeValue {
		recorderFields[object]?[name] ?? (name == "recorder.active" ? .bool(false) : name == "recorder.seconds" ? .number(0) : .null)
	}

	private func setRecorder(_ object: String, _ name: String, _ value: NativeValue) {
		recorderFields[object, default: [:]][name] = value
		microphoneLabel.text = recording.isEmpty ? "microphone off" : "microphone on"
		emit(name, object, value)
	}

	/// The microphone is asked for for real; a refusal snaps `active` back as the host's recorder does.
	private func record(_ object: String, _ on: Bool) {
		guard on else {
			guard let seconds = recording.removeValue(forKey: object) else { return }
			setRecorder(object, "recorder.active", .bool(false))
			setRecorder(object, "recorder.clip", ProofDevice.tone(seconds: max(seconds, 1)))
			return
		}
		guard recording[object] == nil else { return }
		Task {
			let granted = await AVAudioApplication.requestRecordPermission()
			self.emit("recorder.access", nil, try! self.platform.read("recorder.access", object: nil))
			guard granted else { return self.setRecorder(object, "recorder.active", .bool(false)) }
			self.recording[object] = 0
			self.setRecorder(object, "recorder.active", .bool(true))
			self.setRecorder(object, "recorder.seconds", .number(0))
			self.tick()
		}
	}

	private func tick() {
		guard ticking == nil else { return }
		ticking = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { _ in
			Task { @MainActor in
				guard !self.recording.isEmpty else {
					self.ticking?.invalidate()
					self.ticking = nil
					return
				}
				for (object, seconds) in self.recording {
					self.recording[object] = seconds + 1
					self.setRecorder(object, "recorder.seconds", .number(Double(seconds + 1)))
				}
			}
		}
	}

	/// A quiet 440 Hz tone as long as the recording, written as AAC: the clip the real player plays.
	private static func tone(seconds: Int) -> NativeValue {
		let url = FileManager.default.temporaryDirectory.appending(path: "markless-clip-\(UUID().uuidString).m4a")
		let rate = 44_100.0
		guard let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1),
			let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(rate * Double(seconds))),
			let file = try? AVAudioFile(forWriting: url, settings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: rate, AVNumberOfChannelsKey: 1])
		else { return .null }
		buffer.frameLength = buffer.frameCapacity
		for frame in 0..<Int(buffer.frameLength) { buffer.floatChannelData![0][frame] = Float(0.1 * sin(2 * .pi * 440 * Double(frame) / rate)) }
		guard (try? file.write(from: buffer)) != nil else { return .null }
		return .string(url.absoluteString)
	}

	func view(for object: String, device: String) throws -> UIView {
		guard device == "camera" else { return try platform.view(for: object, device: device) }
		let view = CameraPreviewView()
		let pattern = UIImageView(image: ProofDevice.pattern())
		pattern.contentMode = .scaleAspectFill
		pattern.frame = view.bounds
		pattern.autoresizingMask = [.flexibleWidth, .flexibleHeight]
		view.addSubview(pattern)
		view.onWindow = { [weak self] inWindow in self?.camera(object, running: inWindow) }
		return view
	}

	private func camera(_ object: String, running: Bool) {
		guard running else { return setReady(object, false) }
		AVCaptureDevice.requestAccess(for: .video) { granted in
			Task { @MainActor in
				self.emit("camera.access", nil, try! self.platform.read("camera.access", object: nil))
				if granted { self.setReady(object, true) }
			}
		}
	}

	private func setReady(_ object: String, _ ready: Bool) {
		cameraReady[object] = ready
		cameraLabel.text = ready ? "camera on" : "camera off"
		emit("camera.ready", object, .bool(ready))
		if ready { for take in waitingForReady.removeValue(forKey: object) ?? [] { take() } }
	}

	private static func pattern() -> UIImage {
		UIGraphicsImageRenderer(size: CGSize(width: 320, height: 240)).image { context in
			UIColor.systemTeal.setFill()
			context.fill(CGRect(x: 0, y: 0, width: 320, height: 240))
			UIColor.systemOrange.setFill()
			context.fill(CGRect(x: 110, y: 70, width: 100, height: 100))
		}
	}

	private static func photo() -> DeviceOutcome {
		let image = pattern()
		guard let data = image.jpegData(compressionQuality: 0.8) else { return .error(name: "Error", message: "no test photo") }
		return savePhoto(data, size: image.size)
	}

	func open(_ url: URL) {
		guard url.scheme == "markless-proof", url.host == "device",
			let value = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "value" })?.value,
			let json = try? JSONValue.parse(Data(value.utf8))
		else { return NSLog("markless-shell: ignored link %@", url.absoluteString) }
		let name = String(url.path.dropFirst())
		faked[name] = NativeValue(json: json)
		emit(name, nil, NativeValue(json: json))
	}
}

@main
final class ShellDelegate: UIResponder, UIApplicationDelegate {
	func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
		let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
		configuration.delegateClass = ShellSceneDelegate.self
		return configuration
	}
}

final class ShellSceneDelegate: UIResponder, UIWindowSceneDelegate {
	var window: UIWindow?

	func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
		guard let scene = scene as? UIWindowScene else { return }
		#if targetEnvironment(macCatalyst)
		TitlebarArea.reader = { MainActor.assumeIsolated { RealPointer.titlebarArea() } }
		#endif
		let window = UIWindow(windowScene: scene)
		// `markless-proof://app/<path>` opens the app at a route; `markless-proof://device/...` sets a test device value.
		window.rootViewController = Self.root(path: options.urlContexts.first { $0.url.host == "app" }.map { MarklessRoot.path(of: $0.url) })
		window.makeKeyAndVisible()
		self.window = window
		for context in options.urlContexts where context.url.host == "device" { ProofDevice.shared.open(context.url) }
		#if targetEnvironment(macCatalyst)
		WindowShots.start(window)
		ResizeSweep.start(window)
		MacJourney.start(window)
		#endif
		// The labels cover the app's own controls, so only a build whose flow reads them shows them (`markless/test-labels`).
		guard FileManager.default.fileExists(atPath: Bundle.main.resourceURL!.appending(path: "markless/test-labels").path) else { return }
		let label = ProofDevice.shared.label
		let cameraLabel = ProofDevice.shared.cameraLabel
		let microphoneLabel = ProofDevice.shared.microphoneLabel
		let engineLabel = ProofDevice.shared.engineLabel
		for view in [label, cameraLabel, microphoneLabel, engineLabel] {
			view.translatesAutoresizingMaskIntoConstraints = false
			window.addSubview(view)
		}
		NSLayoutConstraint.activate([
			label.leadingAnchor.constraint(equalTo: window.safeAreaLayoutGuide.leadingAnchor, constant: 16),
			label.bottomAnchor.constraint(equalTo: window.safeAreaLayoutGuide.bottomAnchor, constant: -8),
			cameraLabel.leadingAnchor.constraint(equalTo: label.leadingAnchor),
			cameraLabel.bottomAnchor.constraint(equalTo: label.topAnchor, constant: -4),
			microphoneLabel.leadingAnchor.constraint(equalTo: label.leadingAnchor),
			microphoneLabel.bottomAnchor.constraint(equalTo: cameraLabel.topAnchor, constant: -4),
			engineLabel.leadingAnchor.constraint(equalTo: label.leadingAnchor),
			engineLabel.bottomAnchor.constraint(equalTo: microphoneLabel.topAnchor, constant: -4),
		])
	}

	func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
		for context in contexts {
			if context.url.host == "device" { ProofDevice.shared.open(context.url); continue }
			guard let root = window?.rootViewController else { return }
			do {
				try MarklessRoot.open(MarklessRoot.path(of: context.url), in: root)
			} catch {
				NSLog("markless-shell: %@", "\(error)")
			}
		}
	}

	@MainActor
	private static func root(path: String?) -> UIViewController {
		do {
			let bundle = Bundle.main.resourceURL!
			let payload = try Data(contentsOf: bundle.appending(path: "markless/payload.json"))
			let style = try? Data(contentsOf: bundle.appending(path: "markless/style.json"))
			var fonts: [String: Data] = [:]
			let fontFolder = bundle.appending(path: "markless-fonts")
			for file in (try? FileManager.default.contentsOfDirectory(at: fontFolder, includingPropertiesForKeys: nil)) ?? [] {
				let name = file.deletingPathExtension().lastPathComponent
				fonts[name.count == 64 && name.allSatisfy(\.isHexDigit) ? "sha256:" + name : name] = try Data(contentsOf: file)
			}
			return try MarklessRoot.controller(
				payload: payload, style: style, styleFile: { try Data(contentsOf: bundle.appending(path: $0)) }, fonts: fonts,
				images: NativeImageAsset.bundled(in: bundle), path: path, device: ProofDevice.shared)
		} catch {
			NSLog("markless-shell: %@", "\(error)")
			let controller = UIViewController()
			let label = UILabel()
			label.numberOfLines = 0
			label.text = "markless-shell error: \(error)"
			label.frame = CGRect(x: 16, y: 80, width: 360, height: 400)
			controller.view.backgroundColor = .white
			controller.view.addSubview(label)
			return controller
		}
	}
}

#if targetEnvironment(macCatalyst)
/// `-markless-shots <dir> -markless-sizes <w>x<h>,... [-markless-hover <x>,<y>] [-markless-click <x>,<y>]`: a Mac build sizes its
/// window to each size in turn and draws it into `<dir>/<w>x<h>.png`; with the Mac's mouse moved to x,y into `<w>x<h>-hover.png`,
/// and after a left click at x,y into `<w>x<h>-click.png`; then quits. The window draws itself, so no screen recording is needed.
@MainActor
enum WindowShots {
	static func start(_ window: UIWindow) {
		let arguments = ProcessInfo.processInfo.arguments
		let value = { (name: String) in arguments.firstIndex(of: name).flatMap { $0 + 1 < arguments.count ? arguments[$0 + 1] : nil } }
		guard let dir = value("-markless-shots") else { return }
		let numbers = { (text: Substring, by: Character) in text.split(separator: by).compactMap { Double($0) } }
		let sizes = (value("-markless-sizes") ?? "").split(separator: ",").map { numbers($0, "x") }.filter { $0.count == 2 }
		let point = { (name: String) in value(name).map { numbers(Substring($0), ",") }.flatMap { $0.count == 2 ? CGPoint(x: $0[0], y: $0[1]) : nil } }
		let hover = point("-markless-hover"), click = point("-markless-click")
		Task {
			try? await Task.sleep(for: .seconds(2))
			for size in sizes {
				window.windowScene?.requestGeometryUpdate(.Mac(systemFrame: CGRect(x: 40, y: 40, width: size[0], height: size[1])))
				try? await Task.sleep(for: .seconds(2))
				let name = "\(dir)/\(Int(size[0]))x\(Int(size[1]))"
				draw(window, to: name + ".png")
				for (at, shot, act) in [(hover, "hover", RealPointer.move(to:)), (click, "click", RealPointer.click(at:))] {
					guard let at else { continue }
					guard act(at) else {
						NSLog("markless-shot: the pointer library did not load or found no window")
						exit(4)
					}
					try? await Task.sleep(for: .seconds(1))
					draw(window, to: "\(name)-\(shot).png")
				}
				_ = RealPointer.move(to: CGPoint(x: -20, y: -20))
			}
			exit(0)
		}
	}

	private static func draw(_ window: UIWindow, to path: String) {
		let image = UIGraphicsImageRenderer(bounds: window.bounds).image { _ in _ = window.drawHierarchy(in: window.bounds, afterScreenUpdates: true) }
		try? image.pngData()?.write(to: URL(fileURLWithPath: path))
		NSLog("markless-shot: %@ window %@ at %@x", path, NSCoder.string(for: window.bounds.size), "\(window.screen.scale)")
	}
}
/// The Mac's own mouse events, from the AppKit library beside the shell (`shells/mac/Pointer.swift`).
@MainActor
enum RealPointer {
	private typealias Act = @convention(c) (Double, Double) -> Bool
	private static let library = dlopen(Bundle.main.bundlePath + "/Contents/Frameworks/MarklessPointer.dylib", RTLD_NOW)
	private static func act(_ name: String, _ point: CGPoint) -> Bool {
		guard let library, let symbol = dlsym(library, name) else { return false }
		return unsafeBitCast(symbol, to: Act.self)(point.x, point.y)
	}
	static func move(to point: CGPoint) -> Bool { act("markless_pointer_move", point) }
	static func click(at point: CGPoint) -> Bool { act("markless_pointer_click", point) }

	private static var released: ContinuousClock.Instant?

	/// Presses the left button at `point`, holds it as a person's click does, then releases it. A press waits out the Mac's
	/// double-click interval from the last release, since UIKit counts a quicker one as a second click, and a second click on a
	/// field that holds text and has no focus selects in it instead of focusing it.
	static func press(at point: CGPoint) async -> Bool {
		typealias Press = @convention(c) (Double, Double, Bool) -> Bool
		typealias Interval = @convention(c) () -> Double
		guard let library, let symbol = dlsym(library, "markless_pointer_press"), let interval = dlsym(library, "markless_double_click_interval")
		else { return false }
		let press = unsafeBitCast(symbol, to: Press.self)
		if let released { try? await Task.sleep(until: released + .seconds(unsafeBitCast(interval, to: Interval.self)()), clock: .continuous) }
		guard press(point.x, point.y, true) else { return false }
		try? await Task.sleep(for: .milliseconds(80))
		defer { released = .now }
		return press(point.x, point.y, false)
	}

	/// The frames of the window's close, minimise and zoom buttons in window points; nil when the library did not load.
	static func windowButtons() -> [CGRect]? {
		typealias Read = @convention(c) (UnsafeMutablePointer<Double>) -> Int32
		guard let library, let symbol = dlsym(library, "markless_window_buttons") else { return nil }
		var frames = [Double](repeating: 0, count: 12)
		let count = Int(unsafeBitCast(symbol, to: Read.self)(&frames))
		return (0..<count).map { CGRect(x: frames[$0 * 4], y: frames[$0 * 4 + 1], width: frames[$0 * 4 + 2], height: frames[$0 * 4 + 3]) }
	}

	/// The part of a hidden title bar the window buttons leave free, in window points; nil when the title bar shows, in full screen,
	/// or when the library did not load.
	static func titlebarArea() -> TitlebarArea? {
		typealias Read = @convention(c) (UnsafeMutablePointer<Double>) -> Bool
		guard let library, let symbol = dlsym(library, "markless_titlebar_area") else { return nil }
		var area = [Double](repeating: 0, count: 4)
		guard unsafeBitCast(symbol, to: Read.self)(&area) else { return nil }
		return TitlebarArea(x: area[0], y: area[1], width: area[2], height: area[3])
	}
}

/// `-markless-sweep <out.jsonl> -markless-sweep-from <w>x<h>,... [-markless-sweep-px <n>] [-markless-sweep-runs <n>]`: a Mac build
/// steps its window one point wider per layout from each size, n points up then down, and writes one line per layout: the
/// host's split, and the time until the run loop idles after it (the turn's Core Animation commit included), then quits.
@MainActor
enum ResizeSweep {
	static func start(_ window: UIWindow) {
		let arguments = ProcessInfo.processInfo.arguments
		let value = { (name: String) in arguments.firstIndex(of: name).flatMap { $0 + 1 < arguments.count ? arguments[$0 + 1] : nil } }
		guard let out = value("-markless-sweep") else { return }
		let froms = (value("-markless-sweep-from") ?? "").split(separator: ",").map { $0.split(separator: "x").compactMap { Double($0) } }.filter { $0.count == 2 }
		let px = Int(value("-markless-sweep-px") ?? "") ?? 60
		let runs = Int(value("-markless-sweep-runs") ?? "") ?? 3
		var lines: [String] = []
		var pending: (MarklessViewController.LayoutTiming, CFAbsoluteTime)?
		let idle = CFRunLoopObserverCreateWithHandler(nil, CFRunLoopActivity.beforeWaiting.rawValue, true, Int.max) { _, _ in
			MainActor.assumeIsolated {
				guard let (t, at) = pending else { return }
				pending = nil
				let laid = t.prepare + t.dragon + t.resolve + t.views
				let total = laid + (CFAbsoluteTimeGetCurrent() - at) * 1000
				lines.append(String(format: "{\"width\":%.0f,\"height\":%.0f,\"entries\":%d,\"prepare\":%.3f,\"dragon\":%.3f,\"resolve\":%.3f,\"views\":%.3f,\"layout\":%.3f,\"untilIdle\":%.3f}",
					t.width, t.height, t.entries, t.prepare, t.dragon, t.resolve, t.views, laid, total))
			}
		}
		CFRunLoopAddObserver(CFRunLoopGetMain(), idle, .commonModes)
		Task {
			try? await Task.sleep(for: .seconds(2))
			guard let page = (window.rootViewController as? UINavigationController)?.topViewController as? MarklessViewController else { exit(3) }
			var laid: CheckedContinuation<Void, Never>?
			var token = 0
			page.onLayout = { t in
				pending = (t, CFAbsoluteTimeGetCurrent())
				laid?.resume()
				laid = nil
			}
			let frame = { (w: Double, h: Double) in
				window.windowScene?.requestGeometryUpdate(.Mac(systemFrame: CGRect(x: 40, y: 40, width: w, height: h)))
			}
			for from in froms {
				frame(from[0], from[1])
				try? await Task.sleep(for: .seconds(2))
				for _ in 0..<runs {
					for step in Array(1...px) + Array((0..<px).reversed()) {
						token += 1
						let mine = token
						await withCheckedContinuation { c in
							laid = c
							frame(from[0] + Double(step), from[1])
							Task {
								try? await Task.sleep(for: .seconds(1))
								guard token == mine else { return }
								laid?.resume()
								laid = nil
							}
						}
						try? await Task.sleep(for: .milliseconds(16))
					}
				}
			}
			try? lines.joined(separator: "\n").write(toFile: out, atomically: true, encoding: .utf8)
			exit(0)
		}
	}
}
#endif
