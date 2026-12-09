import Foundation
import MarklessCore

/// One script WebSocket on `URLSessionWebSocketTask`, text frames only. What the connection reports is gathered off the
/// main thread and handed to `report` on the main thread in order; everything that arrived while the main thread was busy
/// goes in one call, so a burst of messages costs one script entry and one layout, not one each.
final class ScriptSocket: NSObject, URLSessionWebSocketDelegate, @unchecked Sendable {
	private let id: Int
	private let lock = NSLock()
	private var pending: [NativeSocketEvent] = []
	private var flushing = false
	private var finished = false
	private var dropped = false
	private var task: URLSessionWebSocketTask?
	private var session: URLSession?
	private var address: URL?
	private let report: @MainActor ([NativeSocketEvent]) -> Void

	@MainActor
	init(id: Int, url: String, protocols: [String], report: @escaping @MainActor ([NativeSocketEvent]) -> Void) {
		self.id = id
		self.report = report
		super.init()
		guard let address = URL(string: url) else {
			push([.error(id: id), .close(id: id, code: 1006, reason: "", wasClean: false)], finishing: true)
			return
		}
		let queue = OperationQueue()
		queue.maxConcurrentOperationCount = 1
		// The jar's cookies go in the handshake, and the ones its answer sets are kept (`didOpenWithProtocol`), as a browser does.
		let configuration = URLSessionConfiguration.ephemeral
		configuration.httpShouldSetCookies = false
		let session = URLSession(configuration: configuration, delegate: self, delegateQueue: queue)
		var handshake = URLRequest(url: address)
		if let cookie = ScriptCookies.header(for: address) { handshake.setValue(cookie, forHTTPHeaderField: "Cookie") }
		if !protocols.isEmpty { handshake.setValue(protocols.joined(separator: ", "), forHTTPHeaderField: "Sec-WebSocket-Protocol") }
		self.address = address
		let task = session.webSocketTask(with: handshake)
		self.session = session
		self.task = task
		task.resume()
	}

	@MainActor
	func send(_ text: String) {
		task?.send(.string(text)) { _ in }
	}

	/// The script's `close()`: the closing handshake, whose end reports the close. URLSession sends a close frame only with
	/// a status code, so a `close()` with none sends 1000.
	@MainActor
	func close(code: Int?, reason: String?) {
		task?.cancel(with: URLSessionWebSocketTask.CloseCode(rawValue: code ?? 1000) ?? .normalClosure, reason: reason.map { Data($0.utf8) })
	}

	/// The page went away for good: the socket closes going away (1001) and reports nothing more.
	@MainActor
	func drop() {
		lock.withLock { dropped = true }
		task?.cancel(with: .goingAway, reason: nil)
		session?.finishTasksAndInvalidate()
	}

	private func receive() {
		task?.receive { [weak self] result in
			guard let self else { return }
			switch result {
			case let .success(.string(text)):
				self.push([.message(id: self.id, data: text)])
				self.receive()
			case .success:
				self.task?.cancel(with: .unsupportedData, reason: Data("a phone's WebSocket takes text only".utf8))
				self.push([.error(id: self.id), .close(id: self.id, code: 1003, reason: "a phone's WebSocket takes text only", wasClean: false)], finishing: true)
			case .failure:
				break
			}
		}
	}

	private func push(_ events: [NativeSocketEvent], finishing: Bool = false) {
		let schedule: Bool = lock.withLock {
			guard !finished, !dropped else { return false }
			if finishing { finished = true }
			pending += events
			if flushing { return false }
			flushing = true
			return true
		}
		guard schedule else { return }
		DispatchQueue.main.async { [self] in
			let batch: [NativeSocketEvent] = lock.withLock {
				flushing = false
				if dropped { return [] }
				defer { pending = [] }
				return pending
			}
			if !batch.isEmpty { MainActor.assumeIsolated { report(batch) } }
			if lock.withLock({ finished }) { session?.finishTasksAndInvalidate() }
		}
	}

	func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didOpenWithProtocol chosen: String?) {
		let answer = webSocketTask.response as? HTTPURLResponse
		if let answer, let address { ScriptCookies.keep(answer, for: address) }
		let extensions = answer?.value(forHTTPHeaderField: "Sec-WebSocket-Extensions") ?? ""
		push([.open(id: id, protocol: chosen ?? "", extensions: extensions)])
		receive()
	}

	func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didCloseWith code: URLSessionWebSocketTask.CloseCode, reason: Data?) {
		let given = code == .invalid ? 1005 : code.rawValue
		push([.close(id: id, code: given, reason: reason.map { String(decoding: $0, as: UTF8.self) } ?? "", wasClean: true)], finishing: true)
	}

	func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
		// A handshake turned away, or a connection lost before a close frame: an error, then a close with 1006.
		push([.error(id: id), .close(id: id, code: 1006, reason: "", wasClean: false)], finishing: true)
	}
}
