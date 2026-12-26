import { asset } from '../../../site-base.ts';

/** The volume `sound.ts` plays Button Sounds at, so takes and reference clicks compare as the site would play them. */
export const VOLUME = 0.3;

let context: AudioContext | undefined;
const fetched = new Map<string, Promise<ArrayBuffer>>();
const buffers = new Map<string, Promise<AudioBuffer>>();
const lastPick = new Map<string, number>();

function bytesOf(url: string): Promise<ArrayBuffer> {
	let bytes = fetched.get(url);
	if (!bytes) {
		bytes = fetch(url).then((response) => response.arrayBuffer());
		bytes.catch(() => fetched.delete(url));
		fetched.set(url, bytes);
	}
	return bytes;
}

function load(url: string): Promise<AudioBuffer> {
	let buffer = buffers.get(url);
	if (!buffer) {
		buffer = bytesOf(url).then((bytes) => {
			fetched.delete(url);
			return context!.decodeAudioData(bytes);
		});
		buffers.set(url, buffer);
	}
	return buffer;
}

/** Downloads `url` ahead of its first play without decoding it, since no audio context may start before the reader's gesture. */
export function fetchAhead(url: string): void {
	if (!buffers.has(url)) bytesOf(url).catch(() => undefined);
}

/** Fetches and decodes these fx files ahead of use, in order, until `budget` bytes have loaded or `keep()` turns false; returns the bytes loaded. */
export async function preload(files: readonly string[], budget: number, keep: () => boolean = () => true): Promise<number> {
	let spent = 0;
	for (const file of files) {
		const url = asset('sounds/fx/' + file);
		if (buffers.has(url)) continue;
		if (spent >= budget || !keep()) break;
		spent += (await bytesOf(url)).byteLength;
		void load(url);
	}
	return spent;
}

/** Uses the context the page's listener started inside the reader's gesture, or makes one, and resumes it. */
export function wake(): void {
	void running();
}

function running(): Promise<void> {
	const shared = window as Window & { __soundContext?: AudioContext };
	context ??= shared.__soundContext ??= new AudioContext();
	return context.state === 'running' ? Promise.resolve() : context.resume().catch(() => undefined);
}

// A context that has only just started loses the first few milliseconds while the output device opens.
const WARM_UP_S = 0.08;
// A release further than this before its press's start plus the reader's hold waits for that moment.
const LATE_S = 0.02;

/** Whether the audio clock has passed a start time returned by play(). */
export function hasStarted(at: number): boolean {
	return context !== undefined && context.currentTime > at;
}

// Quick repeats of one take keep this many voices; a newer one fades the oldest out, so a mashed control never stacks into noise.
const VOICES_PER_TAKE = 2;
const voices = new Map<string, { source: AudioBufferSourceNode; gain: GainNode }[]>();

function claimVoice(key: string, source: AudioBufferSourceNode, gain: GainNode, at: number): void {
	const held = voices.get(key) ?? [];
	while (held.length >= VOICES_PER_TAKE) {
		const oldest = held.shift()!;
		oldest.gain.gain.setTargetAtTime(0, at, 0.012);
		oldest.source.stop(at + 0.06);
	}
	const voice = { source, gain };
	held.push(voice);
	voices.set(key, held);
	source.addEventListener('ended', () => {
		const index = held.indexOf(voice);
		if (index >= 0) held.splice(index, 1);
	});
}

/** Plays `url`, or `seconds` [start, length] of it, `volume` times the site's level, at `rate` times its speed, and no earlier than `notBefore` when that is well ahead; resolves to the context time it starts at. A `voice` key caps how many of its plays overlap. */
export function play(url: string, seconds?: readonly [number, number], volume = 1, rate?: number, notBefore?: Promise<number | undefined>, voice?: string): Promise<number> {
	return Promise.all([load(url), running(), notBefore]).then(([buffer, , after]) => {
		const source = context!.createBufferSource();
		const gain = context!.createGain();
		gain.gain.value = VOLUME * volume;
		if (rate !== undefined) source.playbackRate.value = rate;
		source.buffer = buffer;
		source.connect(gain).connect(context!.destination);
		let at = Math.max(context!.currentTime, WARM_UP_S);
		if (after !== undefined && after - at > LATE_S) at = after;
		if (seconds) source.start(at, seconds[0], seconds[1]);
		else source.start(at);
		if (voice !== undefined) claimVoice(voice, source, gain, at);
		return at;
	});
}

/** A random variation of a take, never the same one twice in a row, as game audio engines pick them. */
function pick(key: string, files: readonly string[]): string {
	const previous = lastPick.get(key);
	let at = Math.floor(Math.random() * files.length);
	if (files.length > 1 && at === previous) at = (at + 1 + Math.floor(Math.random() * (files.length - 1))) % files.length;
	lastPick.set(key, at);
	return files[at]!;
}

export function playTake(key: string, files: readonly string[], volume = 1): string {
	const file = pick(key, files);
	void play(asset('sounds/fx/' + file), undefined, volume, undefined, undefined, key);
	return file;
}

type Loop = {
	readonly source?: AudioBufferSourceNode;
	readonly gain?: GainNode;
	readonly buffer?: AudioBuffer;
	/** Context time the source started, and the file position it started from, in seconds. */
	readonly started?: number;
	readonly offset?: number;
	readonly level?: number;
};
const loops = new Map<string, Loop>();
// A looping element keeps its variation across pause and play, so a position in it means the same moment each time.
const loopFiles = new Map<string, string>();
const levels = new Map<string, number>();
const FADE_S = 0.03;
const FADE_IN_S = 0.15;
const SEEK_FADE_S = 0.04;
const LEVEL_S = 0.12;

function sound(buffer: AudioBuffer, at: number, level: number, fade: number): Loop {
	const now = context!.currentTime;
	const source = context!.createBufferSource();
	const gain = context!.createGain();
	gain.gain.setValueAtTime(0, now);
	gain.gain.linearRampToValueAtTime(level, now + fade);
	source.buffer = buffer;
	source.loop = true;
	source.connect(gain).connect(context!.destination);
	const offset = ((at % buffer.duration) + buffer.duration) % buffer.duration;
	source.start(now, offset);
	return { source, gain, buffer, started: now, offset, level };
}

/** Loops one variation of a take under `key` from `at` seconds into it, fading in over 150 ms, until `stopLoop(key)`; a second start while it runs is ignored. */
export function startLoop(key: string, files: readonly string[], volume = 1, at = 0): void {
	if (loops.has(key)) return;
	wake();
	const playing = {};
	loops.set(key, playing);
	const file = loopFiles.get(key) ?? pick(key, files);
	loopFiles.set(key, file);
	levels.set(key, VOLUME * volume);
	void load(asset('sounds/fx/' + file)).then((buffer) => {
		if (loops.get(key) !== playing) return;
		loops.set(key, sound(buffer, at, levels.get(key) ?? VOLUME * volume, FADE_IN_S));
	});
}

/** Moves the loop under `key` to `volume` times the site's level over 120 ms, without restarting it. */
export function levelLoop(key: string, volume = 1): void {
	const level = VOLUME * volume;
	levels.set(key, level);
	const loop = loops.get(key);
	if (!loop?.gain) return;
	const time = context!.currentTime;
	loop.gain.gain.cancelScheduledValues(time);
	loop.gain.gain.setValueAtTime(loop.gain.gain.value, time);
	loop.gain.gain.linearRampToValueAtTime(level, time + LEVEL_S);
	loops.set(key, { ...loop, level });
}

/** Where the loop under `key` is now, in seconds into its file. */
export function loopTime(key: string): number | undefined {
	const loop = loops.get(key);
	if (!loop?.buffer || loop.started === undefined || loop.offset === undefined) return undefined;
	return (loop.offset + context!.currentTime - loop.started) % loop.buffer.duration;
}

/** Jumps the loop under `key` forward by `seconds`, wrapping round its file, crossfading over 40 ms so there is no click. */
export function seekLoop(key: string, seconds: number): void {
	const loop = loops.get(key);
	const now = loopTime(key);
	if (!loop?.buffer || !loop.source || !loop.gain || now === undefined) return;
	const next = sound(loop.buffer, now + seconds, loop.level ?? VOLUME, SEEK_FADE_S);
	const time = context!.currentTime;
	loop.gain.gain.cancelScheduledValues(time);
	loop.gain.gain.setValueAtTime(loop.gain.gain.value, time);
	loop.gain.gain.linearRampToValueAtTime(0, time + SEEK_FADE_S);
	loop.source.stop(time + SEEK_FADE_S);
	loops.set(key, next);
}

/** Fades the loop under `key` out over `fadeMs` (30 ms unless given), or every loop when no key is given. */
export function stopLoop(key?: string, fadeMs?: number): void {
	const fade = fadeMs === undefined ? FADE_S : fadeMs / 1000;
	for (const [name, { source, gain }] of loops) {
		if (key !== undefined && name !== key) continue;
		loops.delete(name);
		levels.delete(name);
		if (!source || !gain) continue;
		const now = context!.currentTime;
		gain.gain.cancelScheduledValues(now);
		gain.gain.setValueAtTime(gain.gain.value, now);
		gain.gain.linearRampToValueAtTime(0, now + fade);
		source.stop(now + fade);
	}
}
