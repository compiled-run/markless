// The DOM's AbortController and AbortSignal as plain JavaScript, for phone engines that lack them (JavaScriptCore and Hermes
// give a host neither). An AbortSignal is the host's own signal, so fetch and an async value's run honour it alike.
export const NATIVE_SCRIPT_ABORT = String.raw`if (typeof g.AbortController !== 'function') (function () {
	var abortError = function (message, name) {
		if (typeof g.DOMException === 'function') return new g.DOMException(message, name);
		var error = new Error(message);
		error.name = name;
		return error;
	};
	var signalPrototype = Object.getPrototypeOf(host.signal());
	var AbortSignal = function AbortSignal() {
		throw new TypeError("Failed to construct 'AbortSignal': Illegal constructor");
	};
	AbortSignal.prototype = signalPrototype;
	Object.defineProperty(signalPrototype, 'constructor', { value: AbortSignal, writable: true, configurable: true });
	var abortSignal = function (signal, reason) {
		host.abort(signal, reason === undefined ? abortError('signal is aborted without reason', 'AbortError') : reason);
	};
	AbortSignal.abort = function (reason) {
		var signal = host.signal();
		abortSignal(signal, reason);
		return signal;
	};
	AbortSignal.timeout = function (milliseconds) {
		var signal = host.signal();
		setTimeout(function () { host.abort(signal, abortError('signal timed out', 'TimeoutError')); }, milliseconds);
		return signal;
	};
	AbortSignal.any = function (signals) {
		var signal = host.signal();
		var list = Array.from(signals);
		for (var index = 0; index < list.length; index++) {
			if (list[index].aborted) {
				host.abort(signal, list[index].reason);
				return signal;
			}
		}
		list.forEach(function (source) {
			source.addEventListener('abort', function () { host.abort(signal, source.reason); });
		});
		return signal;
	};
	var AbortController = function AbortController() {
		if (!(this instanceof AbortController)) throw new TypeError("Failed to construct 'AbortController': use new");
		Object.defineProperty(this, 'signal', { value: host.signal(), enumerable: true });
	};
	AbortController.prototype.abort = function (reason) { abortSignal(this.signal, reason); };
	g.AbortSignal = AbortSignal;
	g.AbortController = AbortController;
})();`;
