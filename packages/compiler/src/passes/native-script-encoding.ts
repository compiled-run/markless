// The WHATWG Encoding Standard's TextEncoder and TextDecoder (UTF-8) as plain JavaScript, for phone engines that lack them
// (JavaScriptCore has neither, Hermes has only TextEncoder). Runs inside the host services, where `g` is the global object.
export const NATIVE_SCRIPT_ENCODING = String.raw`if (typeof g.TextEncoder !== 'function') (function () {
	var codePointsToBytes = function (text, out) {
		for (var index = 0; index < text.length; index++) {
			var unit = text.charCodeAt(index);
			var point = unit;
			if (unit >= 0xd800 && unit <= 0xdbff) {
				var next = index + 1 < text.length ? text.charCodeAt(index + 1) : 0;
				if (next >= 0xdc00 && next <= 0xdfff) {
					point = 0x10000 + ((unit - 0xd800) << 10) + (next - 0xdc00);
					index++;
				} else point = 0xfffd;
			} else if (unit >= 0xdc00 && unit <= 0xdfff) point = 0xfffd;
			if (point < 0x80) out.push(point);
			else if (point < 0x800) out.push(0xc0 | (point >> 6), 0x80 | (point & 0x3f));
			else if (point < 0x10000) out.push(0xe0 | (point >> 12), 0x80 | ((point >> 6) & 0x3f), 0x80 | (point & 0x3f));
			else
				out.push(
					0xf0 | (point >> 18),
					0x80 | ((point >> 12) & 0x3f),
					0x80 | ((point >> 6) & 0x3f),
					0x80 | (point & 0x3f),
				);
		}
		return out;
	};
	var TextEncoder = function TextEncoder() {
		if (!(this instanceof TextEncoder)) throw new TypeError("Failed to construct 'TextEncoder': use new");
	};
	Object.defineProperty(TextEncoder.prototype, 'encoding', { get: function () { return 'utf-8'; } });
	TextEncoder.prototype.encode = function (input) {
		return new Uint8Array(codePointsToBytes(input === undefined ? '' : String(input), []));
	};
	TextEncoder.prototype.encodeInto = function (source, destination) {
		var text = String(source);
		var read = 0;
		var written = 0;
		for (var index = 0; index < text.length; ) {
			var unit = text.charCodeAt(index);
			var units = unit >= 0xd800 && unit <= 0xdbff && index + 1 < text.length && text.charCodeAt(index + 1) >= 0xdc00 && text.charCodeAt(index + 1) <= 0xdfff ? 2 : 1;
			var bytes = codePointsToBytes(text.slice(index, index + units), []);
			if (written + bytes.length > destination.length) break;
			for (var at = 0; at < bytes.length; at++) destination[written + at] = bytes[at];
			written += bytes.length;
			read += units;
			index += units;
		}
		return { read: read, written: written };
	};
	g.TextEncoder = TextEncoder;
})();
if (typeof g.TextDecoder !== 'function') (function () {
	var LABELS = ['unicode-1-1-utf-8', 'unicode11utf8', 'unicode20utf8', 'utf-8', 'utf8', 'x-unicode20utf8'];
	var bytesOf = function (input) {
		if (input === undefined) return new Uint8Array(0);
		if (input instanceof ArrayBuffer) return new Uint8Array(input);
		if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
		throw new TypeError("Failed to execute 'decode' on 'TextDecoder': the input is not an ArrayBuffer or ArrayBufferView");
	};
	var TextDecoder = function TextDecoder(label, options) {
		if (!(this instanceof TextDecoder)) throw new TypeError("Failed to construct 'TextDecoder': use new");
		var name = label === undefined ? 'utf-8' : String(label).trim().toLowerCase();
		if (LABELS.indexOf(name) < 0) throw new RangeError("Failed to construct 'TextDecoder': the encoding label provided ('" + String(label) + "') is invalid.");
		var given = options || {};
		Object.defineProperty(this, '__state', {
			value: { fatal: given.fatal === true, ignoreBOM: given.ignoreBOM === true, pending: [], bomSeen: false },
		});
	};
	Object.defineProperty(TextDecoder.prototype, 'encoding', { get: function () { return 'utf-8'; } });
	Object.defineProperty(TextDecoder.prototype, 'fatal', { get: function () { return this.__state.fatal; } });
	Object.defineProperty(TextDecoder.prototype, 'ignoreBOM', { get: function () { return this.__state.ignoreBOM; } });
	TextDecoder.prototype.decode = function (input, options) {
		var state = this.__state;
		var stream = !!(options && options.stream);
		var incoming = bytesOf(input);
		var bytes = state.pending.concat(Array.prototype.slice.call(incoming));
		state.pending = [];
		var out = '';
		var fail = function () {
			if (state.fatal) {
				state.pending = [];
				state.bomSeen = false;
				throw new TypeError("Failed to execute 'decode' on 'TextDecoder': The encoded data was not valid.");
			}
			out += '�';
		};
		var point = 0;
		var needed = 0;
		var seen = 0;
		var lower = 0x80;
		var upper = 0xbf;
		var start = 0;
		for (var index = 0; index < bytes.length; index++) {
			var byte = bytes[index];
			if (needed === 0) {
				start = index;
				if (byte <= 0x7f) { out += String.fromCharCode(byte); continue; }
				if (byte >= 0xc2 && byte <= 0xdf) { needed = 1; point = byte & 0x1f; }
				else if (byte >= 0xe0 && byte <= 0xef) {
					if (byte === 0xe0) lower = 0xa0;
					if (byte === 0xed) upper = 0x9f;
					needed = 2;
					point = byte & 0xf;
				} else if (byte >= 0xf0 && byte <= 0xf4) {
					if (byte === 0xf0) lower = 0x90;
					if (byte === 0xf4) upper = 0x8f;
					needed = 3;
					point = byte & 0x7;
				} else fail();
				continue;
			}
			if (byte < lower || byte > upper) {
				point = needed = seen = 0;
				lower = 0x80;
				upper = 0xbf;
				fail();
				index--;
				continue;
			}
			lower = 0x80;
			upper = 0xbf;
			point = (point << 6) | (byte & 0x3f);
			seen++;
			if (seen !== needed) continue;
			out += String.fromCodePoint(point);
			point = needed = seen = 0;
		}
		if (needed !== 0) {
			if (stream) state.pending = bytes.slice(start);
			else fail();
		}
		if (!state.ignoreBOM && !state.bomSeen && out.length > 0) {
			if (out.charCodeAt(0) === 0xfeff) out = out.slice(1);
			state.bomSeen = true;
		}
		if (!stream) state.bomSeen = false;
		return out;
	};
	g.TextDecoder = TextDecoder;
})();`;
