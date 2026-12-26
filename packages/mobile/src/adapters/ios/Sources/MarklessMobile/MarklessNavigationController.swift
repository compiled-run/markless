#if canImport(UIKit)
import Foundation
import MarklessCore
import UIKit

/// Shows a Markless app of several routes as a UIKit stack: one `MarklessViewController` per screen, the page's
/// `<title>` in the navigation bar, and the system back button and edge-swipe gesture popping a screen that kept its views.
@MainActor
public final class MarklessNavigationController: UINavigationController {
	private let app: NativeAppPayload
	private let store: NativeStore
	private let styles: AppStyle?
	private let fonts: [String: Data]
	private let images: [String: NativeImageAsset]
	private let device: NativeDevice

	/// `path`: where the app opens; the stack holds every route above it (`/`, `/orders`, `/orders/42`).
	/// `style`: the app's `markless.native-app-style/0` index; `styleFile` reads a route's styles file it names, when a screen of the
	/// route opens. `fonts`: the faces it names, by id.
	public convenience init(app: Data, style: Data? = nil, styleFile: @escaping (String) throws -> Data = MarklessRoot.noStyleFile, fonts: [String: Data] = [:],
		images: [String: NativeImageAsset] = [:], path: String? = nil, store: NativeStore = UserDefaultsStore(), device: NativeDevice? = nil
	) throws {
		try self.init(decoded: try NativeAppPayload.decode(app), style: style, styleFile: styleFile, fonts: fonts, images: images, path: path, store: store, device: device)
	}

	/// As `init(app:)`, from an app payload already decoded.
	init(decoded: NativeAppPayload, style: Data?, styleFile: @escaping (String) throws -> Data, fonts: [String: Data],
		images: [String: NativeImageAsset], path: String?, store: NativeStore, device: NativeDevice?
	) throws {
		self.app = decoded
		self.store = store
		styles = try style.map { try StyleExport.openApp($0, read: styleFile) }
		self.fonts = fonts
		self.images = images
		self.device = device ?? PlatformDevice()
		if let unknown = styles?.patterns.first(where: { pattern in !decoded.routes.contains { $0.pattern == pattern } }) {
			throw HostError("the app style has a route \(unknown) that the app does not")
		}
		super.init(nibName: nil, bundle: nil)
		if !decoded.navigationBar { setNavigationBarHidden(true, animated: false) }
		try open(path ?? "/")
	}

	public override func viewDidLoad() {
		super.viewDidLoad()
		// UIKit's back swipes stop with a hidden bar unless the stack itself decides when they may begin.
		guard !app.navigationBar else { return }
		interactivePopGestureRecognizer?.delegate = self
		#if compiler(>=6.2)
		if #available(iOS 26, *) { interactiveContentPopGestureRecognizer?.delegate = self }
		#endif
	}

	/// A Mac window stays inside the page sizes its plans reach (Mac Catalyst); a phone's scene has no size restrictions. An app
	/// with `titlebar: "hiddenInset"` hides the Mac window's title bar: its content reaches the window's top, under the window buttons.
	public override func viewDidAppear(_ animated: Bool) {
		super.viewDidAppear(animated)
		#if targetEnvironment(macCatalyst)
		if app.hiddenTitlebar, let titlebar = view.window?.windowScene?.titlebar {
			titlebar.titleVisibility = .hidden
			titlebar.toolbar = nil
			titlebar.separatorStyle = .none
		}
		#endif
		guard let reach = styles?.reach, let window = view.window, let restrictions = window.windowScene?.sizeRestrictions else { return }
		let bar = (app.hiddenTitlebar ? 0 : window.safeAreaInsets.top) + window.safeAreaInsets.bottom
		restrictions.minimumSize = CGSize(width: reach.widths.lowerBound, height: reach.heights.lowerBound + bar)
		restrictions.maximumSize = CGSize(width: reach.widths.upperBound, height: reach.heights.upperBound)
	}

	/// A hidden title bar still counts as unsafe on a Mac; the page reaches the window's top anyway, as the web's does.
	public override func viewSafeAreaInsetsDidChange() {
		super.viewSafeAreaInsetsDidChange()
		#if targetEnvironment(macCatalyst)
		guard app.hiddenTitlebar else { return }
		let inherited = view.safeAreaInsets.top - additionalSafeAreaInsets.top
		if additionalSafeAreaInsets.top != -inherited { additionalSafeAreaInsets.top = -inherited }
		#endif
	}

	@available(*, unavailable)
	required init?(coder: NSCoder) { fatalError("MarklessNavigationController is created from a payload") }

	/// Replaces the whole stack with the one `path` opens: a deep link while the app runs.
	public func open(_ path: String) throws {
		setViewControllers(
			try app.backStack(path).map { prefix in
				guard let (route, params) = app.match(prefix) else { throw HostError("\(prefix) is not a route of this app") }
				return try screen(route.pattern, params)
			}, animated: false)
	}

	private func screen(_ route: String, _ params: [NativeRouteParam], _ search: String = "") throws -> MarklessViewController {
		guard let entry = app.routes.first(where: { $0.pattern == route }) else { throw HostError("no page for \(route)") }
		let controller = try MarklessViewController(
			page: entry.page, params: params, search: search, store: store, style: try styles?.route(route), fonts: fonts, images: images, device: device)
		controller.navigator = { [weak self] route, params, search, replace in
			guard let self else { return }
			let next = try self.screen(route, params, search)
			if replace {
				self.setViewControllers(Array(self.viewControllers.dropLast()) + [next], animated: true)
			} else {
				self.pushViewController(next, animated: true)
			}
		}
		return controller
	}
}

extension MarklessNavigationController: UIGestureRecognizerDelegate {
	public func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
		viewControllers.count > 1 && transitionCoordinator == nil
	}
}
#endif
