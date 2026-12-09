import Foundation

/// The app's cookie jar, as a browser keeps one: fetch and every WebSocket handshake send its cookies and keep the ones a
/// response sets. Cookies with an expiry outlive the app, as they outlive a browser; session cookies end with it.
enum ScriptCookies {
	static let jar = HTTPCookieStorage.shared

	/// A session whose requests take part in the jar, each as its `httpShouldHandleCookies` says.
	static func configuration() -> URLSessionConfiguration {
		let configuration = URLSessionConfiguration.ephemeral
		configuration.httpCookieStorage = jar
		configuration.httpCookieAcceptPolicy = .always
		configuration.httpShouldSetCookies = true
		return configuration
	}

	/// The URL a cookie for a WebSocket's address is kept under: its http or https twin, as a browser matches it.
	static func cookieURL(_ url: URL) -> URL {
		guard var parts = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return url }
		if parts.scheme == "ws" { parts.scheme = "http" } else if parts.scheme == "wss" { parts.scheme = "https" }
		return parts.url ?? url
	}

	/// The `Cookie` header the jar sends to `url`, nil when it holds none for it.
	static func header(for url: URL) -> String? {
		HTTPCookie.requestHeaderFields(with: jar.cookies(for: cookieURL(url)) ?? [])["Cookie"]
	}

	/// Keeps the cookies a response to `url` sets.
	static func keep(_ response: HTTPURLResponse, for url: URL) {
		let fields = Dictionary(response.allHeaderFields.compactMap { name, value in (name as? String).map { ($0, "\(value)") } }, uniquingKeysWith: { a, _ in a })
		let address = cookieURL(url)
		jar.setCookies(HTTPCookie.cookies(withResponseHeaderFields: fields, for: address), for: address, mainDocumentURL: nil)
	}
}
