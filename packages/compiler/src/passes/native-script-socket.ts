// The web's WebSocket for a phone's script, text frames only: the host connects and reports opens, messages and closes.
// Runs inside the host services after the URL Standard's code, where `g` is the engine's global object.
export const NATIVE_SCRIPT_SOCKET = String.raw`if (!host.sockets) (function () {
	var sockets = host.sockets = {};
	var nextSocket = 1;
	var CONNECTING = 0, OPEN = 1, CLOSING = 2, CLOSED = 3;
	var output = function () {
		if (!host.out) throw new Error('a host service was used outside a handler');
		return host.out.sockets || (host.out.sockets = []);
	};
	var utf8Length = function (text) { return unescape(encodeURIComponent(text)).length; };
	var kind = function (name, fields) {
		var Kind = function (type, init) {
			g.Event.call(this, type, init);
			for (var field in fields) this[field] = init && init[field] !== undefined ? init[field] : fields[field];
		};
		Kind.prototype = Object.create(g.Event.prototype);
		Object.defineProperty(Kind, 'name', { value: name });
		return Kind;
	};
	g.MessageEvent = kind('MessageEvent', { data: null, origin: '', lastEventId: '', source: null, ports: [] });
	g.CloseEvent = kind('CloseEvent', { wasClean: false, code: 0, reason: '' });
	var TOKEN = /^[!#$%&'*+\-.^_\x60|~0-9A-Za-z]+$/;
	var WebSocket = function WebSocket(url, protocols) {
		var fail = function (message, name) { return new g.DOMException("Failed to construct 'WebSocket': " + message, name || 'SyntaxError'); };
		if (!(this instanceof WebSocket))
			throw new TypeError("Failed to construct 'WebSocket': Please use the 'new' operator, this DOM object constructor cannot be called as a function.");
		if (arguments.length === 0) throw new TypeError("Failed to construct 'WebSocket': 1 argument required, but only 0 present.");
		var parsed;
		try {
			parsed = host.origin ? new g.URL(String(url), host.origin) : new g.URL(String(url));
		} catch (error) {
			throw fail("The URL '" + String(url) + "' is invalid.");
		}
		var scheme = parsed.protocol;
		var href = parsed.href;
		if (scheme === 'http:' || scheme === 'https:') href = (scheme === 'http:' ? 'ws:' : 'wss:') + href.slice(scheme.length);
		else if (scheme !== 'ws:' && scheme !== 'wss:')
			throw fail("The URL's scheme must be either 'http', 'https', 'ws', or 'wss'. '" + scheme.slice(0, -1) + "' is not allowed.");
		if (parsed.hash || href.charAt(href.length - 1) === '#')
			throw fail("The URL contains a fragment identifier ('" + parsed.hash.slice(1) + "'). Fragment identifiers are not allowed in WebSocket URLs.");
		var offered = protocols === undefined ? [] : typeof protocols === 'string' || !protocols || typeof protocols[Symbol.iterator] !== 'function' ? [String(protocols)] : Array.from(protocols, String);
		var seen = {};
		offered.forEach(function (protocol) {
			if (!TOKEN.test(protocol)) throw fail("The subprotocol '" + protocol + "' is invalid.");
			if (seen[protocol]) throw fail("The subprotocol '" + protocol + "' is duplicated.");
			seen[protocol] = true;
		});
		var id = nextSocket++;
		var origin = (href.slice(0, 4) === 'wss:' ? 'wss://' : 'ws://') + parsed.host;
		Object.defineProperty(this, '__socket', { value: { id: id, state: CONNECTING, url: href, origin: origin, protocol: '', extensions: '', buffered: 0, failing: false, listeners: [], handlers: {} } });
		this.binaryType = 'blob';
		sockets[id] = { socket: this, screen: host.screen };
		output().push({ op: 'socket', id: id, url: href, protocols: offered });
	};
	var constants = { CONNECTING: CONNECTING, OPEN: OPEN, CLOSING: CLOSING, CLOSED: CLOSED };
	for (var constant in constants) {
		Object.defineProperty(WebSocket, constant, { value: constants[constant], enumerable: true });
		Object.defineProperty(WebSocket.prototype, constant, { value: constants[constant], enumerable: true });
	}
	var read = function (name, field) { Object.defineProperty(WebSocket.prototype, name, { get: function () { return this.__socket[field]; }, enumerable: true, configurable: true }); };
	read('url', 'url');
	read('readyState', 'state');
	read('protocol', 'protocol');
	read('extensions', 'extensions');
	read('bufferedAmount', 'buffered');
	['open', 'message', 'error', 'close'].forEach(function (type) {
		Object.defineProperty(WebSocket.prototype, 'on' + type, {
			get: function () { var slot = this.__socket.handlers[type]; return slot ? slot.fn : null; },
			set: function (fn) {
				var own = this.__socket;
				var value = typeof fn === 'function' || (fn !== null && typeof fn === 'object') ? fn : null;
				// The handler keeps the place it was first given among the listeners, as the web's event handler does.
				if (!own.handlers[type]) {
					if (value === null) return;
					own.handlers[type] = { type: type, fn: value, handler: true };
					own.listeners.push(own.handlers[type]);
				} else if (value === null) {
					own.handlers[type].removed = true;
					own.listeners = own.listeners.filter(function (one) { return one !== own.handlers[type]; });
					delete own.handlers[type];
				} else own.handlers[type].fn = value;
			},
			enumerable: true,
			configurable: true,
		});
	});
	WebSocket.prototype.addEventListener = function (type, fn, options) {
		if (fn === null || fn === undefined) return;
		var once = options !== null && typeof options === 'object' && options.once === true;
		var own = this.__socket;
		type = String(type);
		if (own.listeners.some(function (one) { return !one.handler && one.type === type && one.fn === fn; })) return;
		own.listeners.push({ type: type, fn: fn, once: once });
	};
	WebSocket.prototype.removeEventListener = function (type, fn) {
		var own = this.__socket;
		type = String(type);
		own.listeners = own.listeners.filter(function (one) { return one.handler || one.type !== type || one.fn !== fn ? true : ((one.removed = true), false); });
	};
	WebSocket.prototype.dispatchEvent = function (event) {
		var socket = this;
		var own = socket.__socket;
		event.target = event.currentTarget = socket;
		own.listeners.slice().forEach(function (one) {
			if (one.type !== event.type || one.removed) return;
			if (one.once) socket.removeEventListener(one.type, one.fn);
			try {
				if (typeof one.fn === 'function') one.fn.call(socket, event);
				else if (one.fn && typeof one.fn.handleEvent === 'function') one.fn.handleEvent(event);
			} catch (error) {
				host.out.logs.push(['error', error instanceof Error ? error.name + ': ' + error.message : String(error)]);
			}
		});
		return !event.defaultPrevented;
	};
	WebSocket.prototype.send = function (data) {
		var own = this.__socket;
		if (arguments.length === 0) throw new TypeError("Failed to execute 'send' on 'WebSocket': 1 argument required, but only 0 present.");
		if (own.state === CONNECTING) throw new g.DOMException("Failed to execute 'send' on 'WebSocket': Still in CONNECTING state.", 'InvalidStateError');
		if (data !== null && typeof data === 'object' && (data instanceof ArrayBuffer || ArrayBuffer.isView(data) || (typeof g.Blob === 'function' && data instanceof g.Blob)))
			throw new TypeError("Failed to execute 'send' on 'WebSocket': a phone's WebSocket sends text only");
		var text = String(data);
		if (own.state !== OPEN) {
			own.buffered += utf8Length(text);
			return;
		}
		output().push({ op: 'socketSend', id: own.id, data: text });
	};
	WebSocket.prototype.close = function (code, reason) {
		var own = this.__socket;
		if (code !== undefined) {
			code = Number(code) & 0xffff;
			if (code !== 1000 && (code < 3000 || code > 4999))
				throw new g.DOMException("Failed to execute 'close' on 'WebSocket': The close code must be either 1000, or between 3000 and 4999. " + code + ' is neither.', 'InvalidAccessError');
		}
		reason = reason === undefined ? undefined : String(reason);
		if (reason !== undefined && utf8Length(reason) > 123)
			throw new g.DOMException("Failed to execute 'close' on 'WebSocket': The close reason must not be greater than 123 UTF-8 bytes.", 'SyntaxError');
		if (own.state === CLOSING || own.state === CLOSED) return;
		// Closing before the handshake ends fails the connection: an error, then a close with 1006, as the web's.
		if (own.state === CONNECTING) own.failing = true;
		own.state = CLOSING;
		var op = { op: 'socketClose', id: own.id };
		if (code !== undefined) op.code = code;
		if (reason !== undefined) op.reason = reason;
		output().push(op);
	};
	g.WebSocket = WebSocket;
	var trusted = function (event) {
		event.isTrusted = true;
		return event;
	};
	// The host's reports, in order; one for a socket its page left, or one closed already, changes nothing.
	host.socketEntry = function (events) {
		events.forEach(function (event) {
			var held = sockets[event.id];
			if (!held) return;
			var socket = held.socket, own = socket.__socket;
			if (event.type === 'open') {
				if (own.state !== CONNECTING) return;
				own.state = OPEN;
				own.protocol = event.protocol;
				own.extensions = event.extensions;
				socket.dispatchEvent(trusted(new g.Event('open')));
			} else if (event.type === 'message') {
				if (own.state !== OPEN) return;
				socket.dispatchEvent(trusted(new g.MessageEvent('message', { data: event.data, origin: own.origin })));
			} else if (event.type === 'error') {
				if (!own.failing) socket.dispatchEvent(trusted(new g.Event('error')));
			} else if (event.type === 'close') {
				delete sockets[event.id];
				own.state = CLOSED;
				if (own.failing) socket.dispatchEvent(trusted(new g.Event('error')));
				var failed = own.failing;
				socket.dispatchEvent(trusted(new g.CloseEvent('close', { wasClean: failed ? false : event.wasClean, code: failed ? 1006 : event.code, reason: failed ? '' : event.reason })));
			}
		});
	};
	// A page that goes away for good closes its sockets, going away (1001); none of their events reach the script after.
	host.leaveSockets = function (screen) {
		for (var id in sockets) {
			if (sockets[id].screen !== screen) continue;
			sockets[id].socket.__socket.state = CLOSED;
			delete sockets[id];
			output().push({ op: 'socketClose', id: Number(id), code: 1001 });
		}
	};
})();`;
