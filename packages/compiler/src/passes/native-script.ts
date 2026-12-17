import type { NativeScript, NativeScriptPart, NativeScriptService, NativeScriptStandard } from '@markless/serializer';
import { analyzeModule, type AnalyzedModule } from '../js-ast.ts';
import { DEVICE_CALLS } from '@markless/serializer/native-device';
import {
	NATIVE_SCRIPT_DOM_CLASSES,
	NATIVE_SCRIPT_CLICK_FIELDS,
	NATIVE_SCRIPT_KEY_FIELDS,
	NATIVE_SCRIPT_POINTER_ELEMENT_FIELDS,
	NATIVE_DOCUMENT_BODY,
	NATIVE_SCRIPT_POINTER_FIELDS,
	NATIVE_SCRIPT_ATTACHED_ELEMENT,
	NATIVE_SCRIPT_SUBMITTED_FORM,
	NATIVE_UNBOUND_HANDLE,
} from '@markless/serializer/native-view';
import { NATIVE_SCRIPT_ABORT } from './native-script-abort.ts';
import { NATIVE_SCRIPT_ENCODING } from './native-script-encoding.ts';
import { NATIVE_SCRIPT_SOCKET } from './native-script-socket.ts';
import { NATIVE_SCRIPT_URL } from './native-script-url.ts';
import { SVG_GEOMETRY_SOURCE } from './native-svg-geometry.ts';

/** One module of a payload's script: its own code, the modules its `__i` slots name, and the functions defined in it. */
export type NativeScriptModuleInput = {
	readonly code: string;
	/**
	 * The module each `__i` slot loads, or null for a slot nothing the script keeps reads; `{ asset }` for an asset import,
	 * a module whose default export is the asset's URL.
	 */
	readonly imports: ReadonlyArray<number | null | { readonly asset: string }>;
	readonly functions: ReadonlyArray<{ readonly id: string; readonly code: string }>;
};

// Installed once per engine and shared by every payload's script; each entry's output buffer is the running script's.
const HOST_SERVICES = String.raw`var host = g.__marklessHost;
if (!host) {
	host = g.__marklessHost = { out: null, timers: {}, nextTimer: 1, requests: {}, nextRequest: 1, nextRun: 1, seed: null, counter: 0 };
	var output = function () {
		if (!host.out) throw new Error('a host service was used outside a handler');
		return host.out;
	};
	var format = function (value) {
		if (typeof value === 'string') return value;
		if (value instanceof Error) return value.name + ': ' + value.message;
		if (value === null || typeof value !== 'object') return String(value);
		try { return JSON.stringify(value); } catch (error) { return String(value); }
	};
	var log = function (level) {
		return function () {
			var parts = [];
			for (var index = 0; index < arguments.length; index++) parts.push(format(arguments[index]));
			output().logs.push([level, parts.join(' ')]);
		};
	};
	g.console = { log: log('log'), info: log('info'), warn: log('warn'), error: log('error'), debug: log('debug') };
	var timer = function (repeat) {
		return function (fn, ms) {
			var args = Array.prototype.slice.call(arguments, 2);
			var id = host.nextTimer++;
			var wait = Math.max(0, Number(ms) || 0);
			host.timers[id] = { fn: fn, args: args, ms: wait, repeat: repeat };
			output().timers.push([id, wait]);
			return id;
		};
	};
	g.setTimeout = timer(false);
	g.setInterval = timer(true);
	g.clearTimeout = g.clearInterval = function (id) {
		if (!host.timers[id]) return;
		delete host.timers[id];
		var out = output();
		var set = out.timers.filter(function (timer) { return timer[0] !== id; });
		// A timer set (or set again) in this same entry never reached the host: dropping it is the whole clear.
		if (set.length !== out.timers.length) out.timers = set;
		else out.clears.push(id);
	};
	// The signal an async value's run gets, as the web's computed(async ({ signal }) => ...) does; not a global.
	var Signal = function () { this.aborted = false; this.reason = undefined; this.onabort = null; this.listeners = []; };
	Signal.prototype.addEventListener = function (type, fn) { if (type === 'abort') this.listeners.push(fn); };
	Signal.prototype.removeEventListener = function (type, fn) { this.listeners = this.listeners.filter(function (other) { return other !== fn; }); };
	Signal.prototype.throwIfAborted = function () { if (this.aborted) throw this.reason; };
	host.signal = function () { return new Signal(); };
	host.abort = function (signal, given) {
		if (signal.aborted) return;
		var reason = given;
		if (reason === undefined) {
			reason = new Error('signal is aborted without reason');
			reason.name = 'AbortError';
		}
		signal.aborted = true;
		signal.reason = reason;
		var event = { type: 'abort', target: signal };
		if (typeof signal.onabort === 'function') signal.onabort(event);
		signal.listeners.slice().forEach(function (fn) { fn.call(signal, event); });
	};
	if (typeof g.queueMicrotask !== 'function') g.queueMicrotask = function (fn) { Promise.resolve().then(fn); };
	// Events a script makes and dispatches on an element: the host raises them on that element once the script returns.
	var EventBase = function (type, init) {
		init = init || {};
		this.type = String(type);
		this.bubbles = init.bubbles === true;
		this.cancelable = init.cancelable === true;
		this.defaultPrevented = false;
		this.isTrusted = false;
		this.target = null;
		this.currentTarget = null;
	};
	EventBase.prototype.preventDefault = function () { if (this.cancelable) this.defaultPrevented = true; };
	EventBase.prototype.stopPropagation = function () {};
	var eventKind = function (parent, fields) {
		var Kind = function (type, init) {
			parent.call(this, type, init);
			for (var name in fields) this[name] = init && init[name] !== undefined ? init[name] : fields[name];
		};
		Kind.prototype = Object.create(parent.prototype);
		return Kind;
	};
	g.Event = EventBase;
	g.CustomEvent = eventKind(EventBase, { detail: null });
	g.MouseEvent = eventKind(EventBase, { detail: 0, button: 0, buttons: 0, clientX: 0, clientY: 0, relatedTarget: null });
	g.PointerEvent = eventKind(g.MouseEvent, { pointerId: 0, pointerType: '', isPrimary: false, pressure: 0 });
	g.KeyboardEvent = eventKind(EventBase, { key: '', code: '', repeat: false, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false });
	// The DOM's interfaces, so an element proxy answers instanceof as the browser's element does; none can be constructed.
	var domClasses = ${JSON.stringify(NATIVE_SCRIPT_DOM_CLASSES)};
	var defineClass = function (name) {
		if (Object.prototype.hasOwnProperty.call(g, name) && g[name].__dom) return g[name];
		var parent = domClasses[name] ? defineClass(domClasses[name]) : null;
		var Class = function () { throw new TypeError('Illegal constructor'); };
		if (parent) Class.prototype = Object.create(parent.prototype);
		Object.defineProperty(Class, '__dom', { value: true });
		Object.defineProperty(Class, 'name', { value: name });
		g[name] = Class;
		return Class;
	};
	for (var domName in domClasses) defineClass(domName);
	if (typeof g.performance !== 'object' || typeof g.performance.now !== 'function') {
		var origin = Date.now(), last = 0;
		// Date.now() can step back when the device clock is set; elapsed time never does.
		g.performance = { timeOrigin: origin, now: function () { return (last = Math.max(last, Date.now() - origin)); } };
	}
	if (typeof g.DOMException !== 'function') {
		g.DOMException = function DOMException(message, name) {
			this.message = message === undefined ? '' : String(message);
			this.name = name === undefined ? 'Error' : String(name);
		};
		g.DOMException.prototype = Object.create(Error.prototype, { constructor: { value: g.DOMException, writable: true, configurable: true } });
	}
	// Files as a page holds them: a File's name, size, type and lastModified, a FileList, and a DataTransfer to build one.
	var utf8Length = function (text) { return unescape(encodeURIComponent(text)).length; };
	if (typeof g.File !== 'function') {
		g.File = function File(bits, name, options) {
			this.name = String(name);
			this.type = options && options.type !== undefined ? String(options.type).toLowerCase() : '';
			this.lastModified = options && options.lastModified !== undefined ? Number(options.lastModified) : Date.now();
			var size = 0, text = '', known = true;
			(bits || []).forEach(function (part) {
				size += typeof part === 'string' ? utf8Length(part) : part && typeof part.size === 'number' ? part.size : 0;
				if (typeof part === 'string') text += part;
				else if (part && typeof part.__text === 'string') text += part.__text;
				else known = false;
			});
			this.size = size;
			// What a request sends of it: the text it was made of, or the chosen file the host reads.
			if (known) Object.defineProperty(this, '__text', { value: text });
		};
	}
	// A file a request can send: its name and type, and its text or the host's reference to the chosen file.
	host.filePart = function (file) {
		var part = { name: String(file.name), type: String(file.type) };
		if (typeof file.__ref === 'string') part.ref = file.__ref;
		else if (typeof file.__text === 'string') part.text = file.__text;
		else throw new TypeError('a phone sends only a file a picker chose or one made from text');
		return part;
	};
	host.fileListOf = function (files) {
		var list = files.slice();
		list.item = function (index) { return list[index] || null; };
		return list;
	};
	if (typeof g.DataTransfer !== 'function') {
		g.DataTransfer = function DataTransfer() {
			var held = [];
			this.items = {
				add: function (file) { held.push(file); return { kind: 'file', type: file.type }; },
				remove: function (index) { held.splice(index, 1); },
				clear: function () { held.length = 0; },
			};
			Object.defineProperty(this.items, 'length', { get: function () { return held.length; } });
			Object.defineProperty(this, 'files', { get: function () { return host.fileListOf(held); } });
		};
	}
	var Headers = function (pairs) {
		this.get = function (name) {
			var key = String(name).toLowerCase(), found = [];
			for (var index = 0; index < pairs.length; index++) if (pairs[index][0].toLowerCase() === key) found.push(pairs[index][1]);
			return found.length > 0 ? found.join(', ') : null;
		};
		this.has = function (name) { return this.get(name) !== null; };
		this.forEach = function (fn) { for (var index = 0; index < pairs.length; index++) fn(pairs[index][1], pairs[index][0].toLowerCase()); };
		// As the web iterates: each name once, lower case and sorted, with its values joined.
		var names = function () {
			var found = [];
			for (var index = 0; index < pairs.length; index++) {
				var key = pairs[index][0].toLowerCase();
				if (found.indexOf(key) < 0) found.push(key);
			}
			return found.sort();
		};
		var self = this;
		this.keys = function () { return names()[Symbol.iterator](); };
		this.values = function () { return names().map(function (name) { return self.get(name); })[Symbol.iterator](); };
		this.entries = function () { return names().map(function (name) { return [name, self.get(name)]; })[Symbol.iterator](); };
		this[Symbol.iterator] = this.entries;
	};
	var utf8Bytes = function (text) {
		var bytes = [];
		for (var index = 0; index < text.length; index++) {
			var code = text.codePointAt(index);
			if (code > 0xffff) index++;
			else if (code >= 0xd800 && code <= 0xdfff) code = 0xfffd;
			if (code < 0x80) bytes.push(code);
			else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 63));
			else if (code < 0x10000) bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
			else bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
		}
		return new Uint8Array(bytes);
	};
	// The bytes as UTF-8 text, or null when they are not text.
	var utf8Text = function (bytes) {
		var out = '';
		var index = 0;
		while (index < bytes.length) {
			var first = bytes[index++];
			if (first < 0x80) {
				out += String.fromCharCode(first);
				continue;
			}
			var need = first >= 0xc2 && first <= 0xdf ? 1 : first >= 0xe0 && first <= 0xef ? 2 : first >= 0xf0 && first <= 0xf4 ? 3 : 0;
			if (need === 0 || index + need > bytes.length) return null;
			var code = first & (0x3f >> need);
			for (var part = 0; part < need; part++) {
				var next = bytes[index++];
				if ((next & 0xc0) !== 0x80) return null;
				code = (code << 6) | (next & 0x3f);
			}
			if ((need === 2 && (code < 0x800 || (code >= 0xd800 && code <= 0xdfff))) || (need === 3 && (code < 0x10000 || code > 0x10ffff))) return null;
			out += String.fromCodePoint(code);
		}
		return out;
	};
	var Response = function (answer, url) {
		var body = answer.body;
		this.status = answer.status;
		this.statusText = answer.statusText;
		this.ok = answer.status >= 200 && answer.status < 300;
		this.url = url;
		this.headers = new Headers(answer.headers);
		this.text = function () { return Promise.resolve(body); };
		this.json = function () { return Promise.resolve().then(function () { return JSON.parse(body); }); };
		this.arrayBuffer = function () { return Promise.resolve().then(function () { return utf8Bytes(body).buffer; }); };
	};
	// A URL's origin as the web compares it: scheme and host lowercased, a scheme's default port dropped.
	var originOf = function (url) {
		var found = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([^\/?#]*)/.exec(url);
		if (!found) return null;
		var scheme = found[1].toLowerCase();
		var authority = found[2].slice(found[2].lastIndexOf('@') + 1).toLowerCase();
		if ((scheme === 'http' && /:80$/.test(authority)) || (scheme === 'https' && /:443$/.test(authority))) authority = authority.slice(0, authority.lastIndexOf(':'));
		return scheme + '://' + authority;
	};
	g.fetch = function (input, init) {
		return new Promise(function (resolve, reject) {
			var url = typeof input === 'string' ? input : input && (input.href || input.url);
			// A URL from the root reaches the app's site, as the web's reaches the page's origin; the phone shows no page URL.
			if (typeof url === 'string' && host.origin && url.charAt(0) === '/')
				url = url.charAt(1) === '/' ? host.origin.slice(0, host.origin.indexOf(':') + 1) + url : host.origin + url;
			if (typeof url !== 'string' || !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)) {
				reject(new TypeError('Failed to parse URL from ' + String(url) + (host.origin ? '' : ": a phone resolves a URL from the root ('/…') only against the app's origin (app.json \"origin\")")));
				return;
			}
			var options = init || {};
			var headers = [];
			var given = options.headers;
			if (given && typeof given.forEach === 'function' && !Array.isArray(given)) given.forEach(function (value, name) { headers.push([String(name), String(value)]); });
			else if (Array.isArray(given)) for (var index = 0; index < given.length; index++) headers.push([String(given[index][0]), String(given[index][1])]);
			else if (given) for (var name in given) headers.push([name, String(given[name])]);
			var body = options.body === undefined || options.body === null ? null : options.body;
			// A FormData goes as multipart/form-data: its text entries, and its files, which the host reads and encodes.
			if (body !== null && typeof g.FormData === 'function' && body instanceof g.FormData) {
				try {
					body = { form: body.list.map(function (entry) { return [entry[0], typeof entry[1] === 'string' ? entry[1] : host.filePart(entry[1])]; }) };
				} catch (error) {
					reject(error);
					return;
				}
			} else if (body !== null && typeof body !== 'string') {
				var text = body instanceof ArrayBuffer ? utf8Text(new Uint8Array(body)) : ArrayBuffer.isView(body) ? utf8Text(new Uint8Array(body.buffer, body.byteOffset, body.byteLength)) : null;
				if (text === null) {
					reject(new TypeError('a phone sends a text body (a string, or bytes that are UTF-8 text) or a FormData only'));
					return;
				}
				body = text;
			}
			var signal = options.signal;
			if (signal && signal.aborted) {
				reject(signal.reason);
				return;
			}
			var id = host.nextRequest++;
			host.requests[id] = { resolve: resolve, reject: reject, url: url };
			// The cookie jar takes part as the web's credentials mode says: always, never, or for the app's own origin only.
			var credentials = options.credentials === 'include' || options.credentials === 'omit' ? options.credentials : 'same-origin';
			var cookies = credentials === 'include' || (credentials === 'same-origin' && !!host.origin && originOf(url) === originOf(host.origin));
			output().requests.push({ id: id, request: { url: url, method: String(options.method || 'GET').toUpperCase(), headers: headers, body: body, cookies: cookies } });
			if (signal && typeof signal.addEventListener === 'function')
				signal.addEventListener('abort', function () {
					if (!host.requests[id]) return;
					delete host.requests[id];
					output().aborts.push(id);
					reject(signal.reason);
				});
		});
	};
	var rotate = function (value, bits) { return (value << bits) | (value >>> (32 - bits)); };
	var block = function (key, counter) {
		var state = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574].concat(key, [counter, 0, 0, 0]);
		var x = state.slice();
		var quarter = function (a, b, c, d) {
			x[a] = (x[a] + x[b]) | 0; x[d] = rotate(x[d] ^ x[a], 16);
			x[c] = (x[c] + x[d]) | 0; x[b] = rotate(x[b] ^ x[c], 12);
			x[a] = (x[a] + x[b]) | 0; x[d] = rotate(x[d] ^ x[a], 8);
			x[c] = (x[c] + x[d]) | 0; x[b] = rotate(x[b] ^ x[c], 7);
		};
		for (var round = 0; round < 10; round++) {
			quarter(0, 4, 8, 12); quarter(1, 5, 9, 13); quarter(2, 6, 10, 14); quarter(3, 7, 11, 15);
			quarter(0, 5, 10, 15); quarter(1, 6, 11, 12); quarter(2, 7, 8, 13); quarter(3, 4, 9, 14);
		}
		var bytes = [];
		for (var word = 0; word < 16; word++) {
			var value = (x[word] + state[word]) | 0;
			bytes.push(value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255);
		}
		return bytes;
	};
	var randomBytes = function (count) {
		if (!host.seed) throw new Error('crypto was used outside a handler');
		var key = [];
		for (var word = 0; word < 8; word++) key.push(parseInt(host.seed.slice(word * 8, word * 8 + 8), 16) | 0);
		var bytes = [];
		while (bytes.length < count) bytes = bytes.concat(block(key, host.counter++));
		return bytes.slice(0, count);
	};
	g.crypto = {
		getRandomValues: function (array) {
			var bytes = randomBytes(array.byteLength);
			new Uint8Array(array.buffer, array.byteOffset, array.byteLength).set(bytes);
			return array;
		},
		randomUUID: function () {
			var bytes = randomBytes(16);
			bytes[6] = (bytes[6] & 15) | 64;
			bytes[8] = (bytes[8] & 63) | 128;
			var hex = bytes.map(function (byte) { return (byte < 16 ? '0' : '') + byte.toString(16); }).join('');
			return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
		},
	};
	// The web's URL parser for a path (WHATWG): dot segments removed, the path percent-encode set encoded.
	var encodePath = function (path) {
		var out = '';
		for (var index = 0; index < path.length; index++) {
			var code = path.charCodeAt(index);
			var char = path.charAt(index);
			if (code >= 0xd800 && code <= 0xdbff && index + 1 < path.length) {
				var low = path.charCodeAt(index + 1);
				if (low >= 0xdc00 && low <= 0xdfff) {
					out += encodeURIComponent(char + path.charAt(++index));
					continue;
				}
			}
			if (code >= 0xd800 && code <= 0xdfff) out += '%EF%BF%BD';
			else if (code <= 0x20 || code >= 0x7f || '"<>^\x60{}'.indexOf(char) >= 0) out += encodeURIComponent(char);
			else out += char;
		}
		return out;
	};
	var resolvePath = function (text, here) {
		var path = text === '' ? here : text.charAt(0) === '/' ? text : here.slice(0, here.lastIndexOf('/') + 1) + text;
		var segments = path.split('/');
		var kept = [];
		for (var index = 1; index < segments.length; index++) {
			var segment = segments[index];
			var lower = segment.toLowerCase();
			var last = index === segments.length - 1;
			if (segment === '..' || lower === '.%2e' || lower === '%2e.' || lower === '%2e%2e') {
				kept.pop();
				if (last) kept.push('');
			} else if (segment === '.' || lower === '%2e') {
				if (last) kept.push('');
			} else kept.push(segment);
		}
		return encodePath('/' + kept.join('/'));
	};
	var decodeSegment = function (segment) {
		try { return decodeURIComponent(segment); } catch (error) { return segment; }
	};
	// The router's match: routes in its order, a [param] takes one segment (URL-decoded, as a phone keeps params), a [...rest] the rest.
	var matchRoute = function (path, routes) {
		var request = path.length > 1 && path.charAt(path.length - 1) === '/' ? path.slice(0, -1) : path;
		var parts = request === '/' ? [] : request.slice(1).split('/');
		for (var index = 0; index < routes.length; index++) {
			var pattern = routes[index];
			var segments = pattern === '/' ? [] : pattern.slice(1).split('/');
			var rest = -1;
			for (var at = 0; at < segments.length; at++) if (segments[at].indexOf('[...') === 0) rest = at;
			if (rest < 0 ? segments.length !== parts.length : parts.length <= rest) continue;
			var params = {};
			var matched = true;
			for (var at = 0; at < segments.length && matched; at++) {
				var segment = segments[at];
				if (at === rest) break;
				if (segment.charAt(0) === '[') params[segment.slice(1, -1)] = decodeSegment(parts[at]);
				else if (segment !== decodeSegment(parts[at])) matched = false;
			}
			if (matched) return { route: pattern, params: params };
		}
		return null;
	};
	host.navigate = function (href, options) {
		var place = host.place;
		if (!place || !host.out) throw new Error('navigate() runs in an event handler');
		var given = String(href);
		var text = given.replace(/^[\u0000- ]+|[\u0000- ]+$/g, '').replace(/[\t\n\r]/g, '').replace(/\\/g, '/');
		if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(text) || text.slice(0, 2) === '//')
			return Promise.reject(new Error('navigate() to ' + given + ' leaves the app, and a phone app has no browser to load it in'));
		var hash = '';
		var search = '';
		var at = text.indexOf('#');
		if (at >= 0) { hash = text.slice(at); text = text.slice(0, at); }
		at = text.indexOf('?');
		if (at >= 0) { search = text.slice(at); text = text.slice(0, at); }
		if (search === '?') search = '';
		var path = resolvePath(text, place.path);
		// The router keeps the page shown for its own path and query; a '#/' hash names a client route.
		var same = function (a, b) { return a.split('/').map(decodeSegment).join('/') === b.split('/').map(decodeSegment).join('/'); };
		if (same(path, place.path) && search === '' && hash.slice(0, 2) !== '#/') return Promise.resolve();
		var match = matchRoute(path, place.routes);
		if (!match) return Promise.reject(new Error('navigate() to ' + given + ': ' + path + ' is not a page of this app'));
		if (match.route.indexOf('[...') >= 0)
			return Promise.reject(new Error('navigate() to ' + given + ' opens ' + match.route + ', a catch-all page, which a phone does not open yet'));
		host.out.navigate = { route: match.route, params: match.params, replace: !!(options && options.replace) };
		if (search) host.out.navigate.search = search;
		return Promise.resolve();
	};
	// A device call is a call entry the host makes; one that gives a value waits for the host's answer to its id.
	var deviceCalls = ${JSON.stringify(DEVICE_CALLS)};
	var answers = {};
	var nextCall = 1;
	host.device = function (call, object, args) {
		var out = output();
		var given = [];
		for (var index = 0; index < args.length; index++) given.push(args[index] === undefined ? null : JSON.parse(JSON.stringify(args[index])));
		var entry = { call: call, arguments: given };
		if (object) entry.object = object;
		if (!deviceCalls[call].async) {
			out.calls.push(entry);
			return undefined;
		}
		entry.id = nextCall++;
		out.calls.push(entry);
		return new Promise(function (resolve, reject) { answers[entry.id] = { resolve: resolve, reject: reject }; });
	};
	host.answer = function (id, answer) {
		var waiting = answers[id];
		delete answers[id];
		if (!waiting) return;
		if (!('error' in answer)) return waiting.resolve(answer.value);
		var error = new Error(answer.error.message);
		error.name = answer.error.name;
		waiting.reject(error);
	};
	var callsOn = function (device, object) {
		var made = {};
		Object.keys(deviceCalls).forEach(function (call) {
			var dot = call.indexOf('.');
			if (call.slice(0, dot) !== device || !deviceCalls[call].object !== !object) return;
			made[call.slice(dot + 1)] = function () { return host.device(call, object, Array.prototype.slice.call(arguments)); };
		});
		return made;
	};
	host.devices = {};
	Object.keys(deviceCalls).forEach(function (call) {
		var device = call.slice(0, call.indexOf('.'));
		if (!deviceCalls[call].object) host.devices[device] = callsOn(device, null);
	});
	host.deviceObject = callsOn;
	g.getComputedStyle = function (element) {
		if (!element || typeof element.__style !== 'function') throw new TypeError('getComputedStyle() takes an element');
		return element.__style();
	};
	// A media query, answered from the device's settings in the entry it is read in; a feature a phone has no value for throws.
	var mediaFeature = function (text, query) {
		var colon = text.indexOf(':');
		var name = (colon < 0 ? text : text.slice(0, colon)).trim();
		if (!host.media || !Object.prototype.hasOwnProperty.call(host.media, name))
			throw new TypeError('matchMedia on a phone answers prefers-reduced-motion and prefers-color-scheme, not "' + query + '"');
		return colon < 0 ? host.media[name] !== 'no-preference' : text.slice(colon + 1).trim() === host.media[name];
	};
	var mediaQuery = function (one, query) {
		var words = one.trim().toLowerCase(), negate = false;
		if (words.indexOf('not ') === 0) { negate = true; words = words.slice(4); }
		else if (words.indexOf('only ') === 0) words = words.slice(5);
		var result = true;
		words.split(/\s+and\s+/).forEach(function (part, index) {
			part = part.trim();
			if (part.charAt(0) === '(' && part.charAt(part.length - 1) === ')') result = mediaFeature(part.slice(1, -1), query) && result;
			else if (index === 0 && part === 'print') result = false;
			else if (!(index === 0 && (part === 'all' || part === 'screen')))
				throw new TypeError('matchMedia on a phone does not read "' + query + '"');
		});
		return negate ? !result : result;
	};
	g.matchMedia = function (query) {
		var text = String(query);
		var changes = function () { throw new TypeError('a phone does not tell a script when a media query changes yet'); };
		return {
			media: text,
			matches: text.split(',').some(function (one) { return mediaQuery(one, text); }),
			addEventListener: changes,
			addListener: changes,
		};
	};
	Object.defineProperty(g, 'devicePixelRatio', {
		get: function () {
			if (!host.screen) throw new TypeError('devicePixelRatio is read in a handler on a phone');
			return host.screen.devicePixelRatio;
		},
	});
	g.window = g.self = g;
	// The page answers its focused element (the body when none is) and keeps listeners a handler adds; the host passes each
	// pointer event to them after the element's own handlers, as the browser bubbles it to the document.
	host.listeners = {};
	g.document = {
		get activeElement() { return host.focus(); },
		// A page whose <html> has no lang, as code guarded by typeof document read it before the page had a document.
		documentElement: { lang: '' },
		addEventListener: function (type, listener) {
			var list = host.listeners[String(type)] || (host.listeners[String(type)] = []);
			if (typeof listener === 'function' && list.indexOf(listener) < 0) { list.push(listener); host.listened = true; }
		},
		removeEventListener: function (type, listener) {
			var list = host.listeners[String(type)] || [];
			var at = list.indexOf(listener);
			if (at >= 0) { list.splice(at, 1); host.listened = true; }
		},
	};
	// Each screen is a history entry with its own state; one written after navigate() is the next screen's, as on the web.
	host.historyStates = {};
	host.historyNext = undefined;
	host.screen = null;
	host.screensSeen = 0;
	var historyHasNext = function () { return !!(host.out && host.out.navigate); };
	g.history = {
		get state() {
			if (historyHasNext()) return host.historyNext === undefined ? null : host.historyNext;
			return Object.prototype.hasOwnProperty.call(host.historyStates, host.screen) ? host.historyStates[host.screen] : null;
		},
		replaceState: function (data, unused) {
			if (arguments.length < 2) throw new TypeError("Failed to execute 'replaceState' on 'History': 2 arguments required, but only " + arguments.length + ' present.');
			var kept = data === undefined ? null : g.structuredClone(data);
			if (historyHasNext()) host.historyNext = kept;
			else host.historyStates[host.screen] = kept;
		},
	};
	host.enterScreen = function (screen, leaving) {
		if (typeof screen !== 'number') return;
		if (screen > host.screensSeen) {
			host.screensSeen = screen;
			if (host.historyNext !== undefined) { host.historyStates[screen] = host.historyNext; host.historyNext = undefined; }
		}
		host.screen = screen;
		if (leaving) delete host.historyStates[screen];
	};
	host.Response = Response;
	// The HTML structured clone, as Chromium runs it, for an engine that has none.
	if (typeof g.structuredClone !== 'function') {
		var cloneFailed = function (what) {
			var message = "Failed to execute 'structuredClone' on 'Window': " + what + ' could not be cloned.';
			if (typeof g.DOMException === 'function') return new g.DOMException(message, 'DataCloneError');
			var error = new Error(message);
			error.name = 'DataCloneError';
			return error;
		};
		var ERRORS = ['Error', 'EvalError', 'RangeError', 'ReferenceError', 'SyntaxError', 'TypeError', 'URIError'];
		var tag = function (value) { return Object.prototype.toString.call(value).slice(8, -1); };
		g.structuredClone = function structuredClone(value) {
			if (arguments.length === 0)
				throw new TypeError("Failed to execute 'structuredClone' on 'Window': 1 argument required, but only 0 present.");
			var memory = new Map();
			var copy = function (input) {
				var type = typeof input;
				if (type === 'symbol' || type === 'function') throw cloneFailed(String(input));
				if (input === null || type !== 'object') return input;
				if (memory.has(input)) return memory.get(input);
				// The host's own objects stand for the web's platform objects, which do not clone.
				if (input instanceof host.Form) throw cloneFailed('HTMLFormElement object');
				if (typeof g.FormData === 'function' && input instanceof g.FormData) throw cloneFailed('FormData object');
				var kind = tag(input), output;
				if (kind === 'Boolean') output = Object(Boolean.prototype.valueOf.call(input));
				else if (kind === 'Number') output = Object(Number.prototype.valueOf.call(input));
				else if (kind === 'String') output = Object(String.prototype.valueOf.call(input));
				else if (kind === 'BigInt') output = Object(BigInt.prototype.valueOf.call(input));
				else if (kind === 'Date') output = new Date(input.getTime());
				else if (kind === 'RegExp') output = new RegExp(input.source, input.flags);
				else if (kind === 'ArrayBuffer') output = input.slice(0);
				else if (ArrayBuffer.isView(input)) {
					var buffer = copy(input.buffer);
					output = kind === 'DataView'
						? new DataView(buffer, input.byteOffset, input.byteLength)
						: new input.constructor(buffer, input.byteOffset, input.length);
				} else if (kind === 'Map') {
					output = new Map();
					memory.set(input, output);
					input.forEach(function (entry, key) { output.set(copy(key), copy(entry)); });
					return output;
				} else if (kind === 'Set') {
					output = new Set();
					memory.set(input, output);
					input.forEach(function (entry) { output.add(copy(entry)); });
					return output;
				} else if (kind === 'Error') {
					var name = ERRORS.indexOf(input.name) >= 0 ? input.name : 'Error';
					var own = Object.getOwnPropertyDescriptor(input, 'message');
					output = own && 'value' in own ? new g[name](String(own.value)) : new g[name]();
					if (typeof input.stack === 'string') output.stack = input.stack;
				} else if (kind === 'Array' || kind === 'Object' || kind === 'Arguments') {
					output = kind === 'Array' ? new Array(input.length) : {};
					memory.set(input, output);
					Object.keys(input).forEach(function (key) { output[key] = copy(input[key]); });
					return output;
				} else throw cloneFailed(kind + ' object');
				memory.set(input, output);
				return output;
			};
			return copy(value);
		};
	}
	// The form a submit handler's event names: only FormData reads it, as its entries when the form was sent.
	host.Form = function (entries) { Object.defineProperty(this, 'entries', { value: entries }); };
	// Built in its own function: a hoisted var FormData would hide the global in every later payload's script.
	if (typeof g.FormData !== 'function') (function () {
		var FormData = function FormData(form, submitter) {
			if (!(this instanceof FormData)) throw new TypeError("Failed to construct 'FormData': Please use the 'new' operator");
			if (submitter !== undefined && submitter !== null) throw new TypeError("FormData on a phone does not read a submitter yet");
			if (form !== undefined && !(form instanceof host.Form))
				throw new TypeError("Failed to construct 'FormData': parameter 1 is not of type 'HTMLFormElement'.");
			this.list = form ? form.entries.map(function (entry) { return [String(entry[0]), entry[1] instanceof g.File ? entry[1] : String(entry[1])]; }) : [];
		};
		// A File stays itself (renamed when a name is given); a Blob becomes a File named 'blob'; anything else its text.
		var valueOf = function (value, filename) {
			if (!(value instanceof g.File)) return String(value);
			if (filename === undefined) return value;
			var renamed = new g.File([], String(filename), { type: value.type, lastModified: value.lastModified });
			Object.defineProperty(renamed, 'size', { value: value.size });
			if (typeof value.__ref === 'string') Object.defineProperty(renamed, '__ref', { value: value.__ref });
			if (typeof value.__text === 'string') Object.defineProperty(renamed, '__text', { value: value.__text });
			return renamed;
		};
		var named = function (data, name) { return data.list.filter(function (entry) { return entry[0] === String(name); }); };
		FormData.prototype.get = function (name) { var found = named(this, name); return found.length ? found[0][1] : null; };
		FormData.prototype.getAll = function (name) { return named(this, name).map(function (entry) { return entry[1]; }); };
		FormData.prototype.has = function (name) { return named(this, name).length > 0; };
		FormData.prototype.append = function (name, value, filename) { this.list.push([String(name), valueOf(value, filename)]); };
		FormData.prototype['delete'] = function (name) { this.list = this.list.filter(function (entry) { return entry[0] !== String(name); }); };
		FormData.prototype.set = function (name, value, filename) {
			var at = -1;
			for (var index = 0; index < this.list.length; index++) if (this.list[index][0] === String(name)) { at = index; break; }
			if (at < 0) return this.append(name, value, filename);
			this.list[at] = [String(name), valueOf(value, filename)];
			var kept = this.list.slice(0, at + 1);
			this.list = kept.concat(this.list.slice(at + 1).filter(function (entry) { return entry[0] !== String(name); }));
		};
		FormData.prototype.forEach = function (fn, that) {
			var self = this;
			this.list.slice().forEach(function (entry) { fn.call(that, entry[1], entry[0], self); });
		};
		var iterate = function (data, pick) {
			var list = data.list.slice(), at = 0;
			var it = { next: function () { return at < list.length ? { value: pick(list[at++]), done: false } : { value: undefined, done: true }; } };
			it[Symbol.iterator] = function () { return it; };
			return it;
		};
		FormData.prototype.entries = function () { return iterate(this, function (entry) { return [entry[0], entry[1]]; }); };
		FormData.prototype.keys = function () { return iterate(this, function (entry) { return entry[0]; }); };
		FormData.prototype.values = function () { return iterate(this, function (entry) { return entry[1]; }); };
		FormData.prototype[Symbol.iterator] = FormData.prototype.entries;
		g.FormData = FormData;
	})();
}`;

// One payload's script: its modules, its functions, and the entry points a host calls (`enter`, then `leave`).
const ENTRIES = String.raw`var cells = {}, before = {}, cache = {}, functions = {}, runs = {};
var load = function (id) {
	var module = cache[id];
	if (module) return module;
	module = cache[id] = {};
	modules[id](module);
	return module;
};
var __export = function (exports, getters) {
	for (var name in getters) Object.defineProperty(exports, name, { enumerable: true, configurable: true, get: getters[name] });
};
var __exportStar = function (exports, module) {
	Object.keys(module).forEach(function (name) {
		if (name !== 'default' && !Object.prototype.hasOwnProperty.call(exports, name))
			Object.defineProperty(exports, name, { enumerable: true, get: function () { return module[name]; } });
	});
};
var fn = function (id) {
	if (!functions[id]) load(owners[id]);
	return functions[id];
};
// A cell still undefined on the web reads so here until something writes it; a write, even of null, is reported.
var unset = {}, forced = {};
var slotValue = function (slot) {
	if (unset[slot]) return undefined;
	if (Object.prototype.hasOwnProperty.call(cells, slot)) return cells[slot];
	var at = slot.indexOf('@');
	return at < 0 ? undefined : cells[slot.slice(0, at)];
};
var cellProperty = function (target, name, slot) {
	Object.defineProperty(target, name, {
		enumerable: true,
		get: function () { return slotValue(slot); },
		set: function (value) {
			if (unset[slot]) {
				delete unset[slot];
				forced[slot] = true;
			}
			cells[slot] = value;
		},
	});
};
var frameOf = function (bindings) {
	var names = {};
	Object.keys(bindings).forEach(function (name) {
		var binding = bindings[name];
		if ('slot' in binding) cellProperty(names, name, binding.slot);
		else if ('fields' in binding) {
			var object = {};
			Object.keys(binding.fields).forEach(function (field) { cellProperty(object, field, binding.fields[field]); });
			Object.defineProperty(names, name, { enumerable: true, value: object });
		} else if ('device' in binding) Object.defineProperty(names, name, { enumerable: true, value: host.deviceObject(binding.device, binding.object) });
		else if ('elements' in binding) Object.defineProperty(names, name, { enumerable: true, value: elementsOf(binding.elements) });
		else if ('object' in binding) Object.defineProperty(names, name, { enumerable: true, value: frameOf(binding.object) });
		else if ('method' in binding) {
			var method = binding.method, own = binding.frame;
			Object.defineProperty(names, name, { enumerable: true, value: function () { return fn(method)(frameOf(own)).apply(this, arguments); } });
		}
		else if ('shared' in binding) {
			var shared = frameOf(binding.shared);
			Object.defineProperty(names, name, { enumerable: true, value: function () { return shared; } });
		} else if ('callback' in binding) {
			// A parent's function prop: its own names are this frame's under '<name>.'.
			var prefix = name + '.', own = {};
			Object.keys(bindings).forEach(function (other) {
				if (other.indexOf(prefix) === 0) own[other.slice(prefix.length)] = bindings[other];
			});
			Object.defineProperty(names, name, {
				enumerable: true,
				value: function () { return fn(binding.callback)(frameOf(own)).apply(this, arguments); },
			});
		} else if ('url' in binding) Object.defineProperty(names, name, { enumerable: true, value: pageUrl(binding.url) });
		else Object.defineProperty(names, name, { enumerable: true, value: binding.value });
	});
	return names;
};
// The page's path as the web's address bar has it: its route pattern with the params it opened with.
var pathOf = function (pattern, params) {
	if (pattern === '/') return '/';
	return pattern.split('/').map(function (segment) {
		return segment.charAt(0) === '[' ? encodeURIComponent(params[segment.slice(1, -1)]) : segment;
	}).join('/');
};
// An element is a proxy that offers only what the host answers: the attributes it has now, whether it holds another
// element, its box and direction as the host measured them when the entry began, and the commands a handler's data can
// run. No tree walking, no selectors.
var elementFacts = {};
var BODY = ${JSON.stringify(NATIVE_DOCUMENT_BODY)};
var proxies = {};
// Which element holds each touch, as this entry's own capture calls left it; the host's facts answer the rest.
var captured = {};
var elementOf = function (id) {
	if (typeof id !== 'string') return id;
	if (id === ${JSON.stringify(NATIVE_UNBOUND_HANDLE)}) return undefined;
	if (proxies[id]) return proxies[id];
	var facts = function () {
		if (id === BODY) return { attributes: {}, ancestors: [] };
		if (!elementFacts[id]) throw new Error('the host described no element ' + id);
		return elementFacts[id];
	};
	var own = function (name) { return Object.prototype.hasOwnProperty.call(facts().attributes, String(name).toLowerCase()); };
	var command = function (name, preventScroll) { host.out.commands.push([id, name, preventScroll]); };
	var isFileInput = function () { return !!elementFacts[id] && String(elementFacts[id].attributes.type || '').toLowerCase() === 'file'; };
	var chosen = [];
	var proxy = {
		getAttribute: function (name) { return own(name) ? facts().attributes[String(name).toLowerCase()] : null; },
		hasAttribute: own,
		contains: function (other) {
			var node = other && other.__node;
			if (typeof node !== 'string') return false;
			return node === id || (!!elementFacts[node] && elementFacts[node].ancestors.indexOf(id) >= 0);
		},
		focus: function (options) { command('focus', !!(options && options.preventScroll)); },
		click: function () {
			host.out.raises.push({ node: id, type: 'click', bubbles: true });
			if (isFileInput()) command('showPicker', false);
		},
		showPicker: function () {
			if (!isFileInput()) throw new g.DOMException('showPicker() is not supported for this element', 'NotSupportedError');
			command('showPicker', false);
		},
		dispatchEvent: function (event) {
			var raised = { node: id, type: String(event.type), bubbles: event.bubbles === true };
			if (event.detail !== null && typeof event.detail === 'object' && typeof event.detail.reason === 'string')
				raised.reason = event.detail.reason;
			if (event.relatedTarget && typeof event.relatedTarget.__node === 'string') raised.relatedTarget = event.relatedTarget.__node;
			['pointerId', 'pointerType', 'isPrimary', 'button', 'buttons', 'clientX', 'clientY', 'key'].forEach(function (field) {
				if (field in event) raised[field] = event[field];
			});
			host.out.raises.push(raised);
			return !event.defaultPrevented;
		},
		hasPointerCapture: function (pointerId) {
			return pointerId in captured ? captured[pointerId] === id : (facts().captures || []).indexOf(pointerId) >= 0;
		},
		setPointerCapture: function (pointerId) { captured[pointerId] = id; host.out.commands.push([id, 'setPointerCapture', pointerId]); },
		releasePointerCapture: function (pointerId) {
			if (proxy.hasPointerCapture(pointerId)) captured[pointerId] = null;
			host.out.commands.push([id, 'releasePointerCapture', pointerId]);
		},
		scrollIntoView: function () { command('scrollIntoView', false); },
		showModal: function () { command('showModal', false); },
		close: function () { command('close', false); },
		getBoundingClientRect: function () {
			var box = facts().box;
			if (!box) throw new Error('the host measured no box for ' + id);
			return { x: box.x, y: box.y, left: box.x, top: box.y, width: box.width, height: box.height, right: box.x + box.width, bottom: box.y + box.height };
		},
	};
	var tag = (typeof classes === 'object' && classes[id.split('@')[0]]) || 'HTMLElement';
	if (g[tag] && g[tag].__dom) Object.setPrototypeOf(proxy, g[tag].prototype);
	Object.defineProperty(proxy, '__node', { value: id });
	// A file input's files are the picker's last choice until a handler assigns a FileList, as the DOM's are.
	Object.defineProperty(proxy, 'files', {
		get: function () { return isFileInput() ? host.fileListOf(chosen) : null; },
		set: function (list) {
			if (!isFileInput() || !list) return;
			chosen = Array.prototype.slice.call(list);
			// The input shows what it now holds, as the browser's does.
			host.out.commands.push([id, 'files', JSON.stringify(chosen.map(function (file) { return file.name; }))]);
		},
	});
	Object.defineProperty(proxy, '__choose', {
		value: function (files) {
			chosen = files.map(function (file) {
				var made = new g.File([], file.name, { type: file.type, lastModified: file.lastModified });
				Object.defineProperty(made, 'size', { value: file.size });
				Object.defineProperty(made, '__ref', { value: file.ref });
				return made;
			});
		},
	});
	Object.defineProperty(proxy, '__style', {
		value: function () {
			var direction = facts().direction || 'ltr';
			return {
				direction: direction,
				getPropertyValue: function (name) {
					if (name === 'direction') return direction;
					throw new Error('a phone answers only an element\'s direction from getComputedStyle(), not ' + name);
				},
			};
		},
	});
	proxies[id] = proxy;
	return proxy;
};
var elementsOf = function (value) { return Array.isArray(value) ? value.map(elementOf) : elementOf(value); };
// JSON writes Infinity and NaN as null: a value crosses with where each was, as nativeNonFiniteSplit and Join do.
var split = function (value) {
	var found = [];
	var walk = function (v, path) {
		if (typeof v === 'number' && !isFinite(v)) {
			found.push([path, v !== v ? 'NaN' : v > 0 ? 'Infinity' : '-Infinity']);
			return null;
		}
		if (Array.isArray(v)) return v.map(function (item, k) { return walk(item, path.concat([k])); });
		if (v !== null && typeof v === 'object') {
			var out = {};
			for (var key in v) out[key] = walk(v[key], path.concat([key]));
			return out;
		}
		return v;
	};
	return { json: walk(value, []), nonFinite: found };
};
var NON_FINITE = { 'Infinity': Infinity, '-Infinity': -Infinity, 'NaN': NaN };
var join = function (json, nonFinite) {
	var root = json;
	(nonFinite || []).forEach(function (entry) {
		var path = entry[0];
		if (path.length === 0) { root = NON_FINITE[entry[1]]; return; }
		var at = root;
		for (var k = 0; k < path.length - 1; k++) at = at[path[k]];
		at[path[path.length - 1]] = NON_FINITE[entry[1]];
	});
	return root;
};
var stable = function (value) {
	var s = split(value);
	return JSON.stringify([s.json, s.nonFinite]);
};
var begin = function (entry) {
	host.origin = origin;
	elementFacts = entry.elements || {};
	captured = {};
	cells = join(entry.cells, entry.nonFinite);
	unset = {};
	forced = {};
	(entry.unset || []).forEach(function (slot) { unset[slot] = true; });
	before = {};
	for (var slot in cells) before[slot] = stable(cells[slot]);
	host.out = { timers: [], clears: [], requests: [], aborts: [], calls: [], logs: [], commands: [], pending: [], settled: [], raises: [], navigate: null };
	host.place = navigation && entry.kind !== 'compute' ? { routes: navigation.routes, path: pathOf(navigation.here, entry.params || {}) } : null;
	host.seed = entry.seed || null;
	host.focused = entry.focused || null;
	host.media = entry.media || null;
	host.screen = entry.screen || null;
	for (var known in entry.focusElements || {}) if (!elementFacts[known]) elementFacts[known] = entry.focusElements[known];
	host.focus = function () { return elementOf(host.focused || BODY); };
	host.counter = 0;
};
var fail = function (slot, error) {
	host.out.logs.push(['error', error instanceof Error ? error.name + ': ' + error.message : String(error)]);
	if (slot)
		cells[slot] = {
			name: error && error.name !== undefined ? String(error.name) : 'Error',
			message: error && error.message !== undefined ? String(error.message) : String(error),
		};
};
// A file input's entry (its node) is each file it holds, or an empty one named '' when it holds none, as a browser's form data.
var formEntries = function (entries) {
	var list = [];
	entries.forEach(function (entry) {
		if (entry[1] === null || typeof entry[1] !== 'object') return list.push(entry);
		var files = Array.prototype.slice.call(elementOf(entry[1].files).files || []);
		if (files.length === 0) files = [new g.File([], '', { type: 'application/octet-stream' })];
		files.forEach(function (file) { list.push([entry[0], file]); });
	});
	return list;
};
var eventOf = function (given, frame) {
	var entries = frame[${JSON.stringify(NATIVE_SCRIPT_SUBMITTED_FORM)}];
	var target = entries ? new host.Form(formEntries(entries)) : { value: given.value === undefined ? '' : given.value, checked: given.checked === true };
	var detail;
	if (given.detail !== null && typeof given.detail === 'object') {
		detail = { reason: given.detail.reason };
		// Escape has no press: the key is absent, as on the web.
		if (given.detail.pressTarget != null) detail.pressTarget = elementOf(given.detail.pressTarget);
	}
	var event = {
		type: given.type,
		detail: detail,
		target: target,
		currentTarget: target,
		key: given.key,
		isTrusted: given.isTrusted !== false,
		isComposing: false,
		// A phone's browser reports a finger as a touch pointer.
		pointerType: String(given.type).indexOf('pointer') === 0 ? 'touch' : undefined,
		defaultPrevented: false,
		preventDefault: function () { this.defaultPrevented = true; },
		propagationStopped: false,
		stopPropagation: function () { this.propagationStopped = true; },
	};
	${JSON.stringify([...new Set([...NATIVE_SCRIPT_POINTER_FIELDS, ...NATIVE_SCRIPT_CLICK_FIELDS, ...NATIVE_SCRIPT_KEY_FIELDS])])}.forEach(function (field) { if (field in given) event[field] = given[field]; });
	// A dismiss's detail is an object whose pressTarget is an element; a click's detail is its press count.
	if (detail) event.detail = detail;
	if (typeof given.pointerType === 'string') {
		event.pressure = event.buttons > 0 ? 0.5 : 0;
		event.getCoalescedEvents = function () { return event.type === 'pointermove' ? [event] : []; };
	}
	if (given.nodes)
		${JSON.stringify(NATIVE_SCRIPT_POINTER_ELEMENT_FIELDS)}.forEach(function (field) {
			event[field] = given.nodes[field] == null ? null : elementOf(given.nodes[field]);
		});
	// A paste carries the pasted plain text, as the edit menu's paste does.
	if ('text' in given)
		event.clipboardData = { getData: function (type) { return type === 'text' || type === 'text/plain' ? given.text : ''; } };
	return event;
};
var errorOf = function (error) {
	return {
		name: error && error.name !== undefined ? String(error.name) : 'Error',
		message: error && error.message !== undefined ? String(error.message) : String(error),
	};
};
// What an async value's run depends on: the values its names read now. A run whose key moved is aborted and started again.
var keyOf = function (frame) {
	return JSON.stringify(Object.keys(frame).sort().map(function (name) {
		var binding = frame[name];
		if ('slot' in binding) return slotValue(binding.slot);
		if ('fields' in binding) return Object.keys(binding.fields).sort().map(function (field) { return slotValue(binding.fields[field]); });
		if ('url' in binding) return binding.url;
		return binding.value;
	}));
};
// An async value another one reads: its settled value, its latest error thrown again (a failed refresh too), or, while it
// is pending, a wait the run leaves unsettled until the value it reads changes, as the web's reader waits for it.
var PENDING = {};
var __settled = function (frame, names) {
	var out = Object.create(frame);
	names.forEach(function (name) {
		Object.defineProperty(out, name, {
			enumerable: true,
			get: function () {
				var shown = frame[name];
				if (!shown || shown.state === 'pending') throw PENDING;
				if (shown.error) {
					var error = new Error(shown.error.message);
					error.name = shown.error.name;
					throw error;
				}
				return shown.value;
			},
		});
	});
	return out;
};
var startRun = function (at, task, key) {
	var signal = host.signal();
	var run = runs[at] = { key: key, signal: signal, done: false };
	var settle = function (value) {
		// An answer for a run that was aborted or started again since is dropped, as the web drops a stale one.
		if (runs[at] !== run) return;
		run.done = true;
		cells[task.slot] = value;
	};
	var failed = function (error) {
		if (error === PENDING) return;
		var shown = slotValue(task.slot);
		var caught = errorOf(error);
		settle(shown && shown.state === 'value' ? { state: 'value', value: shown.value, error: caught } : { state: 'error', error: caught });
	};
	try {
		Promise.resolve(fn(task.fn)(frameOf(task.frame))({ signal: signal })).then(function (value) {
			settle({ state: 'value', value: plain(value), error: null });
		}, failed);
	} catch (error) {
		failed(error);
	}
};
// The cleanup each attach behavior's run returned, by its function and element, until that element leaves.
var cleanups = {};
var json = function (value) { return value === undefined ? null : value; };
// A value the page shows crosses as JSON; anything else (a RegExp, a class instance) as the text the web would show for it.
var plain = function (value) {
	if (value === undefined || value === null) return null;
	var type = typeof value;
	if (type === 'string' || type === 'boolean') return value;
	if (type === 'number') return value;
	if (Array.isArray(value)) return value.map(plain);
	var proto = type === 'object' ? Object.getPrototypeOf(value) : undefined;
	if (proto === Object.prototype || proto === null) {
		var out = {};
		for (var key in value) out[key] = plain(value[key]);
		return out;
	}
	return String(value);
};
g.__markless[id] = {
	enter: function (text) {
		var entry = JSON.parse(text);
		begin(entry);
		host.enterScreen(entry.screen, entry.kind === 'tasks' && entry.leave);
		if (entry.kind === 'compute') {
			var value = fn(entry.fn)(frameOf(entry.frame))();
			host.out = null;
			return JSON.stringify(split(plain(value)));
		}
		if (entry.kind === 'dispatch') {
			var settled = function (error) { fail(entry['catch'], error); };
			var event = null;
			try {
				var frame = frameOf(entry.frame);
				if (entry.event.files && entry.event.nodes && entry.event.nodes.target) elementOf(entry.event.nodes.target).__choose(entry.event.files);
				var attached = ${JSON.stringify(NATIVE_SCRIPT_ATTACHED_ELEMENT)};
				if (entry.event.type === 'markless:attach' || entry.event.type === 'markless:detach') {
					// An attach behavior is called with its element, as the web calls it; a function it returns is that element's
					// cleanup, run once when the element leaves.
					var element = frame[attached], key = entry.fn + '\u0000' + element.__node;
					if (entry.event.type === 'markless:detach') {
						var cleanup = cleanups[key];
						delete cleanups[key];
						if (typeof cleanup === 'function') cleanup();
					} else {
						var made = fn(entry.fn)(frame)(element);
						if (typeof made === 'function') cleanups[key] = made;
					}
					return '';
				}
				event = eventOf(entry.event, frame);
				var result = fn(entry.fn)(frame)(event);
				if (result && typeof result.then === 'function') {
					// The host keeps a submitted form busy from this entry until the entry the promise settles in.
					var run = host.nextRun++;
					host.out.pending.push(run);
					var done = function () { host.out.settled.push(run); };
					result.then(done, function (error) { settled(error); done(); });
				}
			} catch (error) {
				settled(error);
			}
			// A key's or paste's cancel reaches the host, as a browser reads defaultPrevented before the handler first awaits.
			if (event && event.defaultPrevented && (entry.event.type === 'keydown' || entry.event.type === 'paste')) host.out.prevented = true;
			// A click's stopPropagation() before it first awaits keeps the press from the handlers around it, as a browser's.
			if (event && event.propagationStopped && entry.event.type === 'click') host.out.stopped = true;
			// A handler that sets its text field's value writes the field, as the DOM's value setter does.
			if (event && typeof entry.event.value === 'string' && event.target && !(event.target instanceof host.Form) && typeof event.target.value === 'string' && event.target.value !== entry.event.value) host.out.value = event.target.value;
		} else if (entry.kind === 'pick') {
			// A file input with no handler of its own still holds what was chosen, for a form's FormData to read.
			elementOf(entry.node).__choose(entry.files);
		} else if (entry.kind === 'document') {
			var heard = (host.listeners[entry.event.type] || []).slice();
			var bubbled = heard.length > 0 ? eventOf(entry.event, {}) : null;
			heard.forEach(function (listener) { try { listener(bubbled); } catch (error) { fail(null, error); } });
		} else if (entry.kind === 'timer') {
			var timer = host.timers[entry.timer];
			if (timer) {
				if (timer.repeat) host.out.timers.push([entry.timer, timer.ms]);
				else delete host.timers[entry.timer];
				try { timer.fn.apply(null, timer.args); } catch (error) { fail(null, error); }
			}
		} else if (entry.kind === 'tasks') {
			var listed = {}, prefix = entry.screen + '\u0000', again = {};
			(entry.retry || []).forEach(function (slot) { again[slot] = true; });
			entry.tasks.forEach(function (task) {
				var at = prefix + task.slot;
				listed[at] = true;
				var key = keyOf(task.frame);
				var run = runs[at];
				var current = slotValue(task.slot);
				// A row or screen that started over shows pending again, so a finished run with the same key runs again too.
				if (run && run.key === key && !again[task.slot] && (!run.done || !current || current.state !== 'pending')) return;
				if (run && !run.done) host.abort(run.signal);
				startRun(at, task, key);
			});
			for (var at in runs) {
				if (at.indexOf(prefix) !== 0 || listed[at]) continue;
				if (!runs[at].done) host.abort(runs[at].signal);
				// A @try shown again shows a refresh that failed as @catch alone, as a first answer that failed is.
				var slot = at.slice(prefix.length), kept = slotValue(slot);
				if (runs[at].done && kept && kept.state === 'value' && kept.error) cells[slot] = { state: 'error', error: kept.error };
				if (!runs[at].done || entry.leave) delete runs[at];
			}
			if (entry.leave && host.leaveSockets) host.leaveSockets(entry.screen);
		} else if (entry.kind === 'socket') {
			host.socketEntry(entry.events);
		} else if (entry.kind === 'answer') {
			host.answer(entry.call, entry);
		} else if (entry.kind === 'response') {
			var request = host.requests[entry.request];
			delete host.requests[entry.request];
			if (request) {
				if ('error' in entry.response) request.reject(new TypeError(entry.response.error));
				else request.resolve(new host.Response(entry.response, request.url));
			}
		}
		return '';
	},
	leave: function () {
		var writes = [];
		for (var slot in cells) {
			if (stable(cells[slot]) === before[slot] && !forced[slot]) continue;
			var given = JSON.parse(JSON.stringify(split(cells[slot] === undefined ? null : cells[slot])));
			writes.push(given.nonFinite.length > 0 ? [slot, given.json, given.nonFinite] : [slot, given.json]);
		}
		var out = host.out;
		host.out = null;
		var left = { writes: writes, timers: out.timers, clears: out.clears, requests: out.requests, aborts: out.aborts, logs: out.logs, commands: out.commands, pending: out.pending, settled: out.settled, raises: out.raises };
		if (out.calls.length > 0) left.calls = out.calls;
		if (out.sockets) left.sockets = out.sockets;
		if (out.prevented) left.prevented = true;
		if (out.stopped) left.stopped = true;
		if (out.value !== undefined) left.value = out.value;
		if (out.navigate) left.navigate = out.navigate;
		// The document's listener types now, and the elements the entry that changed them held, whose facts later entries need.
		if (host.listened) {
			left.listening = Object.keys(host.listeners).filter(function (type) { return host.listeners[type].length > 0; });
			left.watch = Object.keys(proxies);
			host.listened = false;
		}
		return JSON.stringify(left);
	},
};`;

/** A short content hash: the key a payload's script is kept under in an engine several payloads share. */
function contentId(text: string): string {
	let a = 0x811c9dc5;
	let b = 0x01000193;
	for (let index = 0; index < text.length; index++) {
		const code = text.charCodeAt(index);
		a = Math.imul(a ^ code, 0x01000193) >>> 0;
		b = Math.imul(b ^ code, 0x5bd1e995) >>> 0;
	}
	return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** The engine text every payload's script carries around its own modules: the host services, then the entry points. */
export type NativeScriptEngine = { readonly services: string; readonly entries: string };
export const NATIVE_SCRIPT_ENGINE: NativeScriptEngine = {
	services: HOST_SERVICES,
	entries: ENTRIES,
};

/**
 * The script a payload's `script` ops and computeds run. Every module is a function run once on first use, imports first,
 * as ES modules evaluate; each script function is defined inside its module, so the module's own names reach it.
 */
// A page's url prop: a URL on the app's origin; with none, the parts of it that need no origin.
const PAGE_URL_SOURCE = String.raw`var pageUrl = function (place) {
	if (origin) return new g.URL(place.pathname + place.search, origin);
	return { pathname: place.pathname, search: place.search, hash: place.hash, searchParams: new g.URLSearchParams(place.search) };
};`;

export function nativeScriptOf(
	modules: ReadonlyArray<NativeScriptModuleInput>,
	services: ReadonlyArray<NativeScriptService>,
	/** Each element's DOM interface by node id, given when the script names one of the DOM's classes. */
	classes?: Readonly<Record<string, string>>,
	/** For `navigate()`: the page's route pattern, and the app's route patterns in the router's order. */
	navigation?: { readonly here: string; readonly routes: ReadonlyArray<string> },
	/** A drawing's geometry follows state: the engine carries the svg grammars (`__svgPath`, `__svgViewBox`). */
	svg = false,
	/** The app's origin (app.json `origin`), which a URL from the root resolves against. */
	origin?: string,
	engine: NativeScriptEngine = NATIVE_SCRIPT_ENGINE,
	/** The web standards the script uses (`URL`, `TextDecoder`, `AbortController`...): it carries their code for engines without them. */
	standards: ReadonlySet<NativeScriptStandard> = new Set(),
	/** A script function reads the page's `url` prop, which it gets as a `URL`. */
	pageUrl = false,
	/** The path of the app's changes connection, which the screen's async values hold (see `changesSource`). */
	changes?: string,
): NativeScript {
	const owners: Record<string, number> = {};
	const definitions = modules.map((module, index) => {
		for (const fn of module.functions) owners[fn.id] = index;
		return [
			`modules[${index}] = function (exports) {`,
			'"use strict";',
			`var __i = [${module.imports
				.map((target) =>
					target === null
						? 'null'
						: typeof target === 'object'
							? `{ "default": ${JSON.stringify(target.asset)} }`
							: `load(${target})`,
				)
				.join(', ')}];`,
			module.code,
			...module.functions.map(
				(fn) => `functions[${JSON.stringify(fn.id)}] = function (__s) {\n${fn.code}\n};`,
			),
			'};',
		].join('\n');
	});
	const sockets = services.includes('socket');
	const standardSources = [
		...(standards.has('url') || pageUrl || sockets ? [NATIVE_SCRIPT_URL] : []),
		...(standards.has('encoding') ? [NATIVE_SCRIPT_ENCODING] : []),
		...(standards.has('abort') ? [NATIVE_SCRIPT_ABORT] : []),
		...(sockets ? [NATIVE_SCRIPT_SOCKET] : []),
	];
	const pageVars = {
		origin: JSON.stringify(origin ?? null),
		owners: JSON.stringify(owners),
		classes: classes ? JSON.stringify(classes) : undefined,
		navigation: JSON.stringify(navigation ?? null),
	};
	const names = factoryNames(pageUrl, svg, changes);
	if (readsKeptName(definitions, names)) return wholeScript(engine, standardSources, pageUrl, svg, changes, pageVars, definitions, services);
	const factory = factoryPart(engine, pageUrl, svg, changes, names.passed);
	const body = [
		`g.__marklessPages[${JSON.stringify(factory.id)}](g, id, ${pageVars.origin}, ${pageVars.owners}, ${pageVars.classes ?? 'undefined'}, ${pageVars.navigation}, function (${names.passed.join(', ')}) {`,
		...definitions,
		'});',
	].join('\n');
	const id = contentId(body);
	const shared = [
		sharedPart(`(function (g) {\n${engine.services}\n})(globalThis);\n`),
		...standardSources.map((code) => sharedPart(`(function (g) {\nvar host = g.__marklessHost;\n${code}\n})(globalThis);\n`)),
		factory,
	];
	const source = `(function (g, id) {\n${body}\n})(globalThis, ${JSON.stringify(id)});\n`;
	return { id, source, services, shared };
}

const sharedPart = (source: string): NativeScriptPart => ({ id: contentId(source), source });

/** All the text an engine runs for `script` in a fresh engine: its shared parts in order, then its own source. */
export function nativeScriptText(script: NativeScript): string {
	return [...(script.shared ?? []).map((part) => part.source), script.source].join('');
}

/** The page closure's own text after the services: its variables, the svg grammars and page url when it uses them, then the entries. */
function closureText(engine: NativeScriptEngine, pageUrl: boolean, svg: boolean, changes: string | undefined): string {
	return [
		'var host = g.__marklessHost;',
		'g.__markless = g.__markless || {};',
		'var modules = [];',
		...(pageUrl ? [PAGE_URL_SOURCE] : []),
		...(svg ? [SVG_GEOMETRY_SOURCE] : []),
		engine.entries,
		...(changes ? [changesSource(changes)] : []),
	].join('\n');
}

// Opens the screen's changes connection in the entry that starts its first async run, and settles pushed answers with no request.
const changesSource = (path: string) => String.raw`var changeSockets = {}, startTask = startRun;
startRun = function (at, task, key) {
	startTask(at, task, key);
	var screen = host.screen;
	var prefix = at.slice(0, at.length - task.slot.length);
	var follow = changeSockets[screen];
	if (!follow) {
		follow = changeSockets[screen] = { keys: {} };
		var page = host.place ? host.place.path : '/';
		var viewer = 'n' + Math.random().toString(36).slice(2, 10);
		follow.socket = new g.WebSocket(${JSON.stringify(path)} + '?page=' + encodeURIComponent(page) + '&viewer=' + viewer);
		follow.socket.onmessage = function (event) {
			var message = JSON.parse(event.data);
			(message.values || []).forEach(function (answer) {
				var slot = 'task:' + answer.graphNodeId, at = prefix + slot, run = runs[at];
				// An answer fits only the inputs the value had at connect; one re-keyed since keeps its own load.
				if (!run || run.key !== follow.keys[slot]) return;
				if (!run.done) host.abort(run.signal);
				runs[at] = { key: run.key, signal: run.signal, done: true };
				cells[slot] = { state: 'value', value: answer.value, error: null };
			});
		};
	}
	if (!(task.slot in follow.keys)) follow.keys[task.slot] = key;
};`;

/**
 * The entries as one function each page calls with its own part: it makes the page's closure, then hands `define` the
 * closure's names the page's modules use, and the page defines its modules with them.
 */
function factoryPart(engine: NativeScriptEngine, pageUrl: boolean, svg: boolean, changes: string | undefined, passed: ReadonlyArray<string>): NativeScriptPart {
	const factory = `function (g, id, origin, owners, classes, navigation, define) {\n${closureText(engine, pageUrl, svg, changes)}\ndefine(${passed.join(', ')});\n}`;
	const id = contentId(factory);
	return { id, source: `(globalThis.__marklessPages || (globalThis.__marklessPages = {}))[${JSON.stringify(id)}] = ${factory};\n` };
}

type FactoryNames = {
	/** Declared once and never assigned again: a page's modules can be handed their values. */
	readonly passed: ReadonlyArray<string>;
	/** Assigned again after they are declared, or declared by the services: a page's module that reads one runs in one closure with them. */
	readonly kept: ReadonlySet<string>;
};

const factoryNamesCache = new Map<string, FactoryNames>();

/** The page closure's names from the analysis of the closure as the engine text builds it (always the real engine, so marked builds match). */
function factoryNames(pageUrl: boolean, svg: boolean, changes: string | undefined): FactoryNames {
	const key = `${pageUrl}/${svg}/${changes ?? ''}`;
	const cached = factoryNamesCache.get(key);
	if (cached) return cached;
	const closure = analyzeModule(
		`(function (g, id, origin, owners, classes, navigation) {\n${closureText(NATIVE_SCRIPT_ENGINE, pageUrl, svg, changes)}\n});`,
		{ path: 'native-script-closure.js', sourceType: 'script' },
	);
	const services = analyzeModule(`(function (g) {\n${NATIVE_SCRIPT_ENGINE.services}\n});`, {
		path: 'native-script-services.js',
		sourceType: 'script',
	});
	const scopeOf = (file: AnalyzedModule) => {
		const scope = file.scopes.find((s) => s.kind === 'function' && s.parent === file.rootScope);
		if (!scope) throw new Error('the native script closure has no function scope');
		return scope;
	};
	const passed: string[] = [];
	const kept = new Set<string>(scopeOf(services).bindings.map((b) => b.name));
	for (const binding of scopeOf(closure).bindings) {
		if (binding.name === 'g' || binding.name === 'id') continue;
		if (binding.references.some((r) => r.isWrite)) kept.add(binding.name);
		else if (!kept.has(binding.name)) passed.push(binding.name);
	}
	const names = { passed, kept };
	factoryNamesCache.set(key, names);
	return names;
}

/** Whether a page's module definitions read a closure name they cannot be handed (assigned again, or the services'). */
function readsKeptName(definitions: ReadonlyArray<string>, names: FactoryNames): boolean {
	const file = analyzeModule(`(function (g, id) {\n${definitions.join('\n')}\n});`, {
		path: 'native-script-page.js',
		sourceType: 'script',
	});
	return file.references.some((reference) => reference.binding === null && names.kept.has(reference.name));
}

/** A page's script as one closure with the whole engine text, for a page whose modules read a name a shared factory cannot hand them. */
function wholeScript(
	engine: NativeScriptEngine,
	standardSources: ReadonlyArray<string>,
	pageUrl: boolean,
	svg: boolean,
	changes: string | undefined,
	pageVars: { readonly origin: string; readonly owners: string; readonly classes: string | undefined; readonly navigation: string },
	definitions: ReadonlyArray<string>,
	services: ReadonlyArray<NativeScriptService>,
): NativeScript {
	const body = [
		'var modules = [];',
		`var origin = ${pageVars.origin};`,
		`var owners = ${pageVars.owners};`,
		...(pageVars.classes ? [`var classes = ${pageVars.classes};`] : []),
		`var navigation = ${pageVars.navigation};`,
		...definitions,
		...(svg ? [SVG_GEOMETRY_SOURCE] : []),
		engine.entries,
		...(changes ? [changesSource(changes)] : []),
	].join('\n');
	const id = contentId(body);
	const standardsText = [...standardSources, ...(pageUrl ? [PAGE_URL_SOURCE] : [])].map((code) => `${code}\n`).join('');
	const source = `(function (g, id) {\n${engine.services}\n${standardsText}g.__markless = g.__markless || {};\n${body}\n})(globalThis, ${JSON.stringify(id)});\n`;
	return { id, source, services };
}
