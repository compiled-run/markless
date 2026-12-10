import type { HostReadKind } from './call-reach-types.ts';

const ECMASCRIPT_GLOBALS = new Set([
	'globalThis',
	'Infinity',
	'NaN',
	'undefined',
	'isFinite',
	'isNaN',
	'parseFloat',
	'parseInt',
	'decodeURI',
	'decodeURIComponent',
	'encodeURI',
	'encodeURIComponent',
	'AggregateError',
	'Array',
	'ArrayBuffer',
	'BigInt',
	'BigInt64Array',
	'BigUint64Array',
	'Boolean',
	'DataView',
	'Date',
	'Error',
	'EvalError',
	'Float16Array',
	'Float32Array',
	'Float64Array',
	'Int8Array',
	'Int16Array',
	'Int32Array',
	'Iterator',
	'Map',
	'Number',
	'Object',
	'Promise',
	'RangeError',
	'ReferenceError',
	'RegExp',
	'Set',
	'SharedArrayBuffer',
	'String',
	'Symbol',
	'SyntaxError',
	'TypeError',
	'Uint8Array',
	'Uint8ClampedArray',
	'Uint16Array',
	'Uint32Array',
	'URIError',
	'WeakMap',
	'WeakSet',
	'Atomics',
	'JSON',
	'Math',
	'Proxy',
	'Reflect',
	'arguments',
]);

const ENGINE_MATH = new Set([
	'acos',
	'acosh',
	'asin',
	'asinh',
	'atan',
	'atanh',
	'atan2',
	'cbrt',
	'cos',
	'cosh',
	'exp',
	'expm1',
	'hypot',
	'log',
	'log1p',
	'log10',
	'log2',
	'pow',
	'sin',
	'sinh',
	'tan',
	'tanh',
]);

// Web platform globals that compute from their arguments alone.
const HOST_COMPUTE = new Set([
	'TextEncoder',
	'TextDecoder',
	'URL',
	'URLSearchParams',
	'atob',
	'btoa',
	'structuredClone',
	'queueMicrotask',
	'Blob',
	'Response',
	'DecompressionStream',
	'CompressionStream',
	'ReadableStream',
	'WritableStream',
	'TransformStream',
	'AbortController',
	'AbortSignal',
	'DOMException',
	'Event',
	'EventTarget',
]);

const HOST_GLOBALS = new Map<string, HostReadKind>();
const hostKind = (kind: HostReadKind, names: string[]) => {
	for (const name of names) HOST_GLOBALS.set(name, kind);
};
hostKind('clock', [
	'performance',
	'setTimeout',
	'setInterval',
	'clearTimeout',
	'clearInterval',
	'requestAnimationFrame',
	'cancelAnimationFrame',
	'requestIdleCallback',
	'cancelIdleCallback',
]);
hostKind('random', ['crypto']);
hostKind('network', [
	'fetch',
	'XMLHttpRequest',
	'WebSocket',
	'Request',
	'Headers',
	'EventSource',
	'FormData',
	'WebTransport',
]);
hostKind('gpu', [
	'WebGLRenderingContext',
	'WebGL2RenderingContext',
	'GPUBufferUsage',
	'GPUTextureUsage',
	'GPUShaderStage',
	'GPUMapMode',
	'GPUColorWrite',
]);
hostKind('worker', [
	'postMessage',
	'onmessage',
	'importScripts',
	'Worker',
	'SharedWorker',
	'MessageChannel',
	'BroadcastChannel',
]);
hostKind('memory', ['WeakRef', 'FinalizationRegistry']);
hostKind('locale', ['Intl']);
hostKind('code', ['eval', 'Function']);
hostKind('console', ['console']);

/**
 * What reading the global `name` (and its `property`, if any) reads of the host; null when it reads nothing.
 * `called`: the global itself is called, or constructed with no arguments (`Date()`, `new Date()`).
 */
export function hostReadKind(
	name: string,
	property: string | null,
	called: boolean,
): HostReadKind | null {
	if (name === 'Math') return property === 'random' ? 'random' : null;
	if (name === 'Date')
		return property === 'now' || (property === null && called) ? 'clock' : null;
	const kind = HOST_GLOBALS.get(name);
	if (kind) return kind;
	if (ECMASCRIPT_GLOBALS.has(name) || HOST_COMPUTE.has(name)) return null;
	return 'page';
}

/** `Math.<method>` whose last bits ECMAScript leaves to each engine. */
export function isEngineMathMethod(method: string): boolean {
	return ENGINE_MATH.has(method);
}
