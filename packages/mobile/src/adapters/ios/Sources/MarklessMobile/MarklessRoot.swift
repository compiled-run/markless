#if canImport(UIKit)
import Foundation
import MarklessCore
import UIKit

/// What a shell shows for the bytes it was built with: one page, or an app of several routes in a navigation stack.
@MainActor
public enum MarklessRoot {
	/// `path`: a deep link's path, else the `-route` launch argument, else `/` (an app) or the page's own route.
	/// `styleFile` reads a file the app style's index names: one route's styles, when a screen of that route opens.
	public static func controller(
		payload: Data, style: Data?, styleFile: @escaping (String) throws -> Data = noStyleFile, fonts: [String: Data],
		images: [String: NativeImageAsset] = [:], path: String?, device: NativeDevice? = nil
	) throws -> UIViewController {
		let opened = path ?? MarklessViewController.launchRoute()
		switch try NativePayload.decode(payload) {
		case let .app(app):
			return try MarklessNavigationController(
				decoded: app, style: style, styleFile: styleFile, fonts: fonts, images: images, path: opened, store: UserDefaultsStore(), device: device)
		case let .page(page):
			return try MarklessViewController(
				decoded: page, style: style, fonts: fonts, images: images, store: UserDefaultsStore(), device: device, route: opened)
		}
	}

	/// A deep link while the app runs: the stack becomes the one its path opens.
	public static func open(_ path: String, in root: UIViewController) throws {
		guard let stack = root as? MarklessNavigationController else { throw HostError("opened at \(path), but this app is one page") }
		try stack.open(path)
	}

	/// The reader of an app whose style index names no files.
	public nonisolated static func noStyleFile(_ file: String) throws -> Data {
		throw HostError("this app carries no style file \(file)")
	}

	/// The path a deep link names: `markless-proof://app/orders/42` opens `/orders/42`.
	public static func path(of url: URL) -> String { url.path.isEmpty ? "/" : url.path }
}
#endif
