import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

export const RATE = 48000;

export const ms = (value: number): number => Math.round((value * RATE) / 1000);
export const dbToGain = (db: number): number => 10 ** (db / 20);
export const gainToDb = (gain: number): number => 20 * Math.log10(Math.max(gain, 1e-12));

export function decode(path: string): Float64Array {
	const run = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-ac', '1', '-ar', String(RATE), '-f', 'f64le', '-'], { maxBuffer: 1 << 28 });
	if (run.status !== 0) throw new Error(`ffmpeg could not decode ${path}: ${run.stderr}`);
	const bytes = run.stdout;
	return new Float64Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}

export function random(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function hashSeed(text: string): number {
	let hash = 2166136261;
	for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
	return hash >>> 0;
}

export type FilterSpec = {
	readonly type: 'lowpass' | 'highpass' | 'bandpass' | 'peak' | 'lowshelf' | 'highshelf';
	readonly freq: number;
	readonly q?: number;
	readonly gain?: number;
};

export function biquad(signal: Float64Array, spec: FilterSpec): Float64Array {
	const w = (2 * Math.PI * Math.min(spec.freq, RATE * 0.45)) / RATE;
	const cos = Math.cos(w);
	const alpha = Math.sin(w) / (2 * (spec.q ?? Math.SQRT1_2));
	const amp = 10 ** ((spec.gain ?? 0) / 40);
	let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
	switch (spec.type) {
		case 'lowpass':
			[b0, b1, b2, a0, a1, a2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2, 1 + alpha, -2 * cos, 1 - alpha];
			break;
		case 'highpass':
			[b0, b1, b2, a0, a1, a2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + alpha, -2 * cos, 1 - alpha];
			break;
		case 'bandpass':
			[b0, b1, b2, a0, a1, a2] = [alpha, 0, -alpha, 1 + alpha, -2 * cos, 1 - alpha];
			break;
		case 'peak':
			[b0, b1, b2, a0, a1, a2] = [1 + alpha * amp, -2 * cos, 1 - alpha * amp, 1 + alpha / amp, -2 * cos, 1 - alpha / amp];
			break;
		case 'lowshelf':
		case 'highshelf': {
			const sign = spec.type === 'lowshelf' ? 1 : -1;
			const root = 2 * Math.sqrt(amp) * alpha;
			b0 = amp * (amp + 1 - sign * (amp - 1) * cos + root);
			b1 = 2 * sign * amp * (amp - 1 - sign * (amp + 1) * cos);
			b2 = amp * (amp + 1 - sign * (amp - 1) * cos - root);
			a0 = amp + 1 + sign * (amp - 1) * cos + root;
			a1 = -2 * sign * (amp - 1 + sign * (amp + 1) * cos);
			a2 = amp + 1 + sign * (amp - 1) * cos - root;
			break;
		}
	}
	return iir(signal, [b0 / a0, b1 / a0, b2 / a0], [a1 / a0, a2 / a0]);
}

function iir(signal: Float64Array, [b0, b1, b2]: readonly number[], [a1, a2]: readonly number[]): Float64Array {
	const out = new Float64Array(signal.length);
	let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
	for (let i = 0; i < signal.length; i++) {
		const x = signal[i]!;
		const y = b0! * x + b1! * x1 + b2! * x2 - a1! * y1 - a2! * y2;
		out[i] = y;
		[x2, x1, y2, y1] = [x1, x, y1, y];
	}
	return out;
}

const SINC_ZEROS = 16;

function sincAt(signal: Float64Array, position: number, cutoff: number): number {
	const centre = Math.floor(position);
	const reach = Math.ceil(SINC_ZEROS / cutoff);
	let sum = 0;
	for (let k = centre - reach + 1; k <= centre + reach; k++) {
		if (k < 0 || k >= signal.length) continue;
		const t = position - k;
		const x = t * cutoff;
		const window = 0.5 + 0.5 * Math.cos((Math.PI * t) / (reach + 1));
		sum += signal[k]! * cutoff * (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * window;
	}
	return sum;
}

/** Varispeed, as a sampler does it: `ratio` 2 plays an octave up in half the time. */
export function varispeed(signal: Float64Array, ratio: number): Float64Array {
	if (ratio === 1) return signal;
	const out = new Float64Array(Math.floor(signal.length / ratio));
	const cutoff = Math.min(1, 1 / ratio);
	for (let i = 0; i < out.length; i++) out[i] = sincAt(signal, i * ratio, cutoff);
	return out;
}

export type Envelope = { readonly attack?: number; readonly hold?: number; readonly decay?: number; readonly points?: readonly (readonly [number, number])[] };

/** `decay` is the time in ms to fall 60 dB after the hold; `points` is [ms, gain] pairs, linear between. */
export function envelope(signal: Float64Array, env: Envelope): Float64Array {
	const out = new Float64Array(signal.length);
	const points = env.points;
	const attack = ms(env.attack ?? 0);
	const hold = ms(env.hold ?? 0);
	const decay = env.decay === undefined ? Infinity : ms(env.decay);
	for (let i = 0; i < signal.length; i++) {
		let gain: number;
		if (points) {
			const t = (i * 1000) / RATE;
			let j = 0;
			while (j < points.length - 1 && points[j + 1]![0] < t) j++;
			const [t0, g0] = points[j]!;
			const [t1, g1] = points[Math.min(j + 1, points.length - 1)]!;
			gain = t <= t0 ? (j === 0 ? g0 : g0) : t >= t1 ? g1 : g0 + ((g1 - g0) * (t - t0)) / (t1 - t0);
		} else if (i < attack) gain = i / attack;
		else if (i < attack + hold) gain = 1;
		else gain = decay === Infinity ? 1 : 10 ** ((-3 * (i - attack - hold)) / decay);
		out[i] = signal[i]! * gain;
	}
	return out;
}

export type Partial = { readonly freq: number; readonly gain?: number; readonly decay?: number };

export type Synth =
	| { readonly kind: 'tone'; readonly wave?: 'sine' | 'triangle' | 'saw' | 'square'; readonly freq: number; readonly to?: number; readonly glide?: number; readonly length: number }
	| { readonly kind: 'noise'; readonly color?: 'white' | 'pink' | 'brown'; readonly length: number }
	| { readonly kind: 'modes'; readonly partials: readonly Partial[]; readonly length: number }
	| { readonly kind: 'click'; readonly width?: number; readonly length?: number }
	| { readonly kind: 'crackle'; readonly density: number; readonly length: number }
	| { readonly kind: 'whoosh'; readonly from: number; readonly to: number; readonly q?: number; readonly length: number }
	| { readonly kind: 'wah'; readonly syllables: readonly Syllable[]; readonly closed?: number; readonly open?: number; readonly length: number };

/** One plunger-muted note: `at` and `length` in ms, pitch gliding from `freq` to `to`. */
export type Syllable = { readonly at: number; readonly length: number; readonly freq: number; readonly to?: number; readonly gain?: number };

/** A muted-trombone "wah": a sawtooth through a bandpass that opens from `closed` to `open` Hz and half closes again, per syllable. */
function wah(out: Float64Array, spec: Extract<Synth, { kind: 'wah' }>): void {
	const closed = spec.closed ?? 320;
	const open = spec.open ?? 1150;
	for (const syllable of spec.syllables) {
		const start = ms(syllable.at);
		const n = ms(syllable.length);
		const to = syllable.to ?? syllable.freq;
		let phase = 0, low = 0, band = 0, low2 = 0, band2 = 0;
		for (let i = 0; i < n && start + i < out.length; i++) {
			const t = i / n;
			const vibrato = 1 + 0.006 * Math.sin((2 * Math.PI * 5.5 * i) / RATE);
			phase = (phase + (syllable.freq * (to / syllable.freq) ** t * vibrato) / RATE) % 1;
			const saw = 2 * phase - 1;
			const opening = t < 0.35 ? Math.sin((Math.PI / 2) * (t / 0.35)) : 1 - 0.45 * ((t - 0.35) / 0.65);
			const centre = closed * (open / closed) ** opening;
			const f = 2 * Math.sin((Math.PI * centre) / RATE);
			const high = saw - low - 0.4 * band;
			band += f * high;
			low += f * band;
			const f2 = 2 * Math.sin((Math.PI * 2400) / RATE);
			const high2 = saw - low2 - 0.3 * band2;
			band2 += f2 * high2;
			low2 += f2 * band2;
			const amp = Math.min(1, i / ms(25), (n - i) / ms(45));
			out[start + i]! += (syllable.gain ?? 1) * amp * (band + 0.25 * opening * band2);
		}
	}
}

export function synthesize(spec: Synth, rand: () => number): Float64Array {
	const out = new Float64Array(ms(spec.length ?? 5));
	switch (spec.kind) {
		case 'tone': {
			const glide = ms(spec.glide ?? spec.length);
			const to = spec.to ?? spec.freq;
			let phase = 0;
			for (let i = 0; i < out.length; i++) {
				const freq = spec.freq * (to / spec.freq) ** Math.min(1, i / glide);
				phase = (phase + freq / RATE) % 1;
				out[i] = waveAt(spec.wave ?? 'sine', phase);
			}
			break;
		}
		case 'noise': {
			let b0 = 0, b1 = 0, b2 = 0, brown = 0;
			for (let i = 0; i < out.length; i++) {
				const white = rand() * 2 - 1;
				if (spec.color === 'pink') {
					b0 = 0.99765 * b0 + white * 0.099046;
					b1 = 0.963 * b1 + white * 0.2965164;
					b2 = 0.57 * b2 + white * 1.0526913;
					out[i] = (b0 + b1 + b2 + white * 0.1848) * 0.25;
				} else if (spec.color === 'brown') {
					brown = (brown + 0.02 * white) / 1.02;
					out[i] = brown * 3.5;
				} else out[i] = white;
			}
			break;
		}
		case 'modes':
			for (const partial of spec.partials) {
				const decay = ms(partial.decay ?? spec.length);
				const gain = partial.gain ?? 1;
				const offset = rand() * 2 * Math.PI;
				for (let i = 0; i < out.length; i++) out[i] += gain * Math.sin(offset + (2 * Math.PI * partial.freq * i) / RATE) * 10 ** ((-3 * i) / decay);
			}
			break;
		case 'click': {
			const width = Math.max(1, ms(spec.width ?? 0.2));
			for (let i = 0; i < width && i < out.length; i++) out[i] = (i % 2 === 0 ? 1 : -0.6) * (1 - i / width);
			break;
		}
		case 'crackle':
			for (let i = 0; i < out.length; i++) if (rand() < spec.density / 1000) out[i] = (rand() * 2 - 1) * (0.4 + 0.6 * rand());
			break;
		case 'whoosh': {
			const damping = 1 / (spec.q ?? 1.5);
			let low = 0, band = 0;
			for (let i = 0; i < out.length; i++) {
				const freq = spec.from * (spec.to / spec.from) ** (i / out.length);
				const f = 2 * Math.sin((Math.PI * Math.min(freq, RATE / 6)) / RATE);
				const high = rand() * 2 - 1 - low - damping * band;
				band += f * high;
				low += f * band;
				out[i] = band;
			}
			break;
		}
		case 'wah':
			wah(out, spec);
			break;
	}
	return out;
}

function waveAt(wave: 'sine' | 'triangle' | 'saw' | 'square', phase: number): number {
	switch (wave) {
		case 'sine':
			return Math.sin(2 * Math.PI * phase);
		case 'triangle':
			return 1 - 4 * Math.abs(phase - 0.5);
		case 'saw':
			return 2 * phase - 1;
		case 'square':
			return phase < 0.5 ? 1 : -1;
	}
}

export function drive(signal: Float64Array, amount: number): Float64Array {
	const norm = Math.tanh(amount);
	return signal.map((x) => Math.tanh(x * amount) / norm);
}

function follower(signal: Float64Array, attackMs: number, releaseMs: number): Float64Array {
	const attack = Math.exp(-1 / Math.max(1, ms(attackMs)));
	const release = Math.exp(-1 / Math.max(1, ms(releaseMs)));
	const out = new Float64Array(signal.length);
	let level = 0;
	for (let i = 0; i < signal.length; i++) {
		const x = Math.abs(signal[i]!);
		level = x > level ? attack * level + (1 - attack) * x : release * level + (1 - release) * x;
		out[i] = level;
	}
	return out;
}

/** Raises the onset by up to `boost` dB where a fast envelope runs ahead of a slow one. */
export function transient(signal: Float64Array, boost: number, sustain = 0): Float64Array {
	const fast = follower(signal, 0.3, 30);
	const slow = follower(signal, 12, 30);
	const out = new Float64Array(signal.length);
	for (let i = 0; i < signal.length; i++) {
		const ratio = fast[i]! / Math.max(slow[i]!, 1e-9);
		const onset = Math.min(1, Math.max(0, gainToDb(ratio) / 6));
		out[i] = signal[i]! * dbToGain(boost * onset + sustain * (1 - onset));
	}
	return out;
}

export type Compressor = { readonly threshold: number; readonly ratio: number; readonly attack: number; readonly release: number };

export function compress(signal: Float64Array, spec: Compressor): Float64Array {
	const level = follower(signal, spec.attack, spec.release);
	const out = new Float64Array(signal.length);
	for (let i = 0; i < signal.length; i++) {
		const over = gainToDb(level[i]!) - spec.threshold;
		out[i] = signal[i]! * (over > 0 ? dbToGain(-over * (1 - 1 / spec.ratio)) : 1);
	}
	return out;
}

/** A look-ahead peak limiter: gain falls ahead of each peak over `lookahead` ms and recovers over `release` ms. */
export function limit(signal: Float64Array, ceilingDb: number, lookahead = 1.5, release = 40): Float64Array {
	const ceiling = dbToGain(ceilingDb);
	const ahead = Math.max(1, ms(lookahead));
	const need = signal.map((x) => Math.min(1, ceiling / Math.max(Math.abs(x), 1e-12)));
	const gain = new Float64Array(signal.length).fill(1);
	for (let i = 0; i < signal.length; i++) {
		const g = need[i]!;
		if (g >= 1) continue;
		for (let k = Math.max(0, i - ahead); k <= i; k++) gain[k] = Math.min(gain[k]!, 1 - ((1 - g) * (k - (i - ahead))) / ahead);
	}
	const recover = 1 - Math.exp(-1 / ms(release));
	let current = 1;
	const out = new Float64Array(signal.length);
	for (let i = 0; i < signal.length; i++) {
		current = gain[i]! < current ? gain[i]! : current + (gain[i]! - current) * recover;
		out[i] = signal[i]! * Math.min(current, gain[i]!);
	}
	return out;
}

const K_SHELF = { b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [-1.69065929318241, 0.73248077421585] };
const K_HIGHPASS = { b: [1, -2, 1], a: [-1.99004745483398, 0.99007225036621] };

/**
 * Peak momentary loudness (BS.1770 K-weighting, 400 ms window slid one sample at a time), in LUFS.
 * One-shots are shorter than the window, so the window averages the sound against the silence around it, as the ear does.
 * A mono file counts as the same signal on both speakers (`channels` 2), which is how a browser plays it.
 */
export function momentaryMax(signal: Float64Array, channels = 2): number {
	const window = ms(400);
	const padded = new Float64Array(signal.length + 2 * window);
	padded.set(signal, window);
	const weighted = iir(iir(padded, K_SHELF.b, K_SHELF.a), K_HIGHPASS.b, K_HIGHPASS.a);
	let sum = 0;
	let best = 0;
	for (let i = 0; i < weighted.length; i++) {
		sum += weighted[i]! ** 2;
		if (i >= window) sum -= weighted[i - window]! ** 2;
		if (sum > best) best = sum;
	}
	return -0.691 + 10 * Math.log10((channels * best) / window + 1e-20);
}

/** True peak in dBTP, by 4x windowed-sinc oversampling. */
export function truePeak(signal: Float64Array): number {
	let peak = 0;
	for (let i = 0; i < signal.length; i++) {
		peak = Math.max(peak, Math.abs(signal[i]!));
		for (let phase = 1; phase < 4; phase++) peak = Math.max(peak, Math.abs(sincAt(signal, i + phase / 4, 1)));
	}
	return gainToDb(peak);
}

export const samplePeak = (signal: Float64Array): number => gainToDb(signal.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0));

export function writeWav24(path: string, signal: Float64Array): void {
	const data = Buffer.alloc(signal.length * 3);
	for (let i = 0; i < signal.length; i++) data.writeIntLE(Math.max(-8388608, Math.min(8388607, Math.round(signal[i]! * 8388607))), i * 3, 3);
	const header = Buffer.alloc(44);
	header.write('RIFF', 0);
	header.writeUInt32LE(36 + data.length, 4);
	header.write('WAVEfmt ', 8);
	header.writeUInt32LE(16, 16);
	header.writeUInt16LE(1, 20);
	header.writeUInt16LE(1, 22);
	header.writeUInt32LE(RATE, 24);
	header.writeUInt32LE(RATE * 3, 28);
	header.writeUInt16LE(3, 32);
	header.writeUInt16LE(24, 34);
	header.write('data', 36);
	header.writeUInt32LE(data.length, 40);
	writeFileSync(path, Buffer.concat([header, data]));
}
