// Renders takes in audio-src/recipes/*.json to a 24-bit master, an MP3 for the site and their entries in the soundboard's measurement manifest.
import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPRITE_DATA } from 'button-sounds';
import * as dsp from './dsp.ts';

const site = join(dirname(fileURLToPath(import.meta.url)), '../..');
const raw = join(site, 'audio-src/raw');
const masters = join(site, 'audio-src/out');
const shipped = join(site, 'public/sounds/fx');
const manifestPath = join(site, 'components/docs/soundboard/fx-takes.json');

/** Peak momentary loudness for every event: Button Sounds' default press (uhk-soft) reads -29 to -33 on the same meter. */
export const TARGET_LUFS = -31;
export const CEILING_DBTP = -1;
const INTERNAL_CEILING = CEILING_DBTP - 0.7;
export const VARIATIONS = 3;

const PACKS: Record<string, string> = {
	impact: 'kenney-impact-sounds',
	interface: 'kenney-interface-sounds',
	casino: 'kenney-casino-audio',
	ui: 'kenney-ui-audio',
	digital: 'kenney-digital-audio',
};

type Vary = { readonly pitch?: number; readonly gain?: number; readonly at?: number };

type Layer = {
	readonly files?: readonly string[];
	/** A list plays one synth per variation, as `files` does. */
	readonly synth?: dsp.Synth | readonly dsp.Synth[];
	/** A list places the layer per variation. */
	readonly at?: number | readonly number[];
	readonly gain?: number;
	readonly pitch?: number;
	readonly trim?: readonly [number, number];
	readonly reverse?: boolean;
	readonly filters?: readonly dsp.FilterSpec[];
	readonly drive?: number;
	readonly env?: dsp.Envelope;
	readonly vary?: Vary;
};

type Bus = {
	readonly filters?: readonly dsp.FilterSpec[];
	readonly transient?: number;
	readonly drive?: number;
	readonly compress?: dsp.Compressor;
	readonly tail?: number;
	readonly fade?: number;
	readonly length?: number;
	/** Folds this many ms of the end over the start with an equal-power crossfade, so the file loops without a seam. */
	readonly loop?: number;
};

type Take = { readonly take: string; readonly says: string; readonly silence?: number; readonly vary?: Vary; readonly layers: readonly Layer[]; readonly bus?: Bus };

/** `bitrate` is the MP3's kbps, 128 when absent; a long quiet bed can go lower. */
export type Recipe = {
	readonly event: string;
	readonly range: readonly [number, number];
	readonly loudness?: number;
	readonly bitrate?: number;
	readonly takes: readonly Take[];
};

export const readRecipes = (): Recipe[] =>
	readdirSync(join(site, 'audio-src/recipes'))
		.filter((name) => name.endsWith('.json'))
		.sort()
		.map((name) => JSON.parse(readFileSync(join(site, 'audio-src/recipes', name), 'utf8')) as Recipe);

const buttonAssets = join(site, 'node_modules/button-sounds/assets');

function pathOf(pack: string, name: string): string {
	if (pack === 'freesound') return join(raw, 'freesound', name.split('.')[0]!, name);
	if (pack === 'buttons') return join(buttonAssets, `${name}.mp3`);
	return join(raw, PACKS[pack] ?? pack, 'files/Audio', name);
}

// The package names its ps5-* files ps4-* in SPRITE_DATA; every sound shares one sprite map, so the key alone finds the times.
function spriteAt(name: string, key: string): readonly [number, number] {
	const sprites = (SPRITE_DATA as Record<string, Record<string, readonly [number, number]>>)[name] ?? Object.values(SPRITE_DATA).find((map) => key in map);
	const at = sprites?.[key];
	if (!at) throw new Error(`Button Sounds has no sprite ${key} for ${name}`);
	return at;
}

/** `pack/file`, optionally `@start+length` in ms; Button Sounds files are `buttons/<name>#<sprite key>`, cut where the library cuts them. */
const decoded = new Map<string, Float64Array>();
function source(file: string): Float64Array {
	const [ref, segment] = file.split('@') as [string, string | undefined];
	const [pack, named] = ref.split('/') as [string, string];
	const [name, sprite] = named.split('#') as [string, string | undefined];
	const path = pathOf(pack, name);
	let signal = decoded.get(path);
	if (!signal) decoded.set(path, (signal = dsp.decode(path)));
	const [start, length] = sprite
		? spriteAt(name, sprite)
		: segment
			? (segment.split('+').map(Number) as [number, number])
			: [0, Infinity];
	return length === Infinity ? signal : signal.slice(dsp.ms(start), dsp.ms(start + length));
}

function renderLayer(layer: Layer, variation: number, rand: () => number, takeVary: Vary = {}): { signal: Float64Array; at: number } {
	const spread = (amount = 0) => (variation === 0 ? 0 : (rand() * 2 - 1) * amount);
	const vary = layer.vary ?? takeVary;
	const synth = Array.isArray(layer.synth) ? layer.synth[variation % layer.synth.length] : (layer.synth as dsp.Synth | undefined);
	let signal: Float64Array = synth ? dsp.synthesize(synth, rand) : source(layer.files![variation % layer.files!.length]!);
	if (layer.trim) signal = signal.slice(dsp.ms(layer.trim[0]), dsp.ms(layer.trim[0] + layer.trim[1]));
	if (layer.reverse) signal = signal.slice().reverse();
	signal = dsp.varispeed(signal, 2 ** (((layer.pitch ?? 0) + spread(vary.pitch)) / 12));
	for (const filter of layer.filters ?? []) signal = dsp.biquad(signal, filter);
	if (layer.drive) signal = dsp.drive(signal, layer.drive);
	if (layer.env) signal = dsp.envelope(signal, layer.env);
	const peak = dsp.dbToGain(dsp.samplePeak(signal));
	const gain = dsp.dbToGain((layer.gain ?? 0) + spread(vary.gain)) / Math.max(peak, 1e-9);
	return { signal: signal.map((x) => x * gain), at: Math.max(0, dsp.ms((Array.isArray(layer.at) ? layer.at[variation % layer.at.length]! : ((layer.at as number | undefined) ?? 0)) + spread(vary.at))) };
}

function trimEdges(signal: Float64Array, tailDb: number, fadeMs: number): Float64Array {
	const peak = dsp.dbToGain(dsp.samplePeak(signal));
	const floor = peak * dsp.dbToGain(tailDb);
	let start = 0;
	while (start < signal.length && Math.abs(signal[start]!) < peak * dsp.dbToGain(-50)) start++;
	let end = signal.length - 1;
	while (end > start && Math.abs(signal[end]!) < floor) end--;
	const out = signal.slice(start, Math.min(signal.length, end + dsp.ms(5)));
	const fade = Math.min(out.length, dsp.ms(fadeMs));
	for (let i = 0; i < fade; i++) out[out.length - 1 - i]! *= Math.sin((Math.PI / 2) * (i / fade));
	return out;
}

function loopable(signal: Float64Array, n: number): Float64Array {
	const out = signal.slice(0, signal.length - n);
	for (let i = 0; i < n; i++) {
		const t = (Math.PI / 2) * (i / n);
		out[i] = signal[signal.length - n + i]! * Math.cos(t) + signal[i]! * Math.sin(t);
	}
	return out;
}

const scale = (signal: Float64Array, gain: number): Float64Array => signal.map((x) => x * gain);

function normalise(signal: Float64Array, target: number): Float64Array {
	let out: Float64Array = signal;
	for (let round = 0; round < 12; round++) {
		out = scale(out, dsp.dbToGain(target - dsp.momentaryMax(out)));
		const peak = dsp.truePeak(out);
		if (peak <= INTERNAL_CEILING && Math.abs(dsp.momentaryMax(out) - target) < 0.05) break;
		if (peak > INTERNAL_CEILING) out = dsp.limit(out, INTERNAL_CEILING - (peak - dsp.samplePeak(out)) - 0.1 * round);
	}
	return out;
}

export function render(recipe: Recipe, take: Take, variation: number): Float64Array {
	const rand = dsp.random(dsp.hashSeed(`${recipe.event}/${take.take}/${variation}`));
	const placed = take.layers.map((layer) => renderLayer(layer, variation, rand, take.vary));
	const length = Math.max(...placed.map(({ signal, at }) => at + signal.length));
	let mix: Float64Array = new Float64Array(length);
	for (const { signal, at } of placed) for (let i = 0; i < signal.length; i++) mix[at + i]! += signal[i]!;
	const bus = take.bus ?? {};
	mix = dsp.biquad(mix, { type: 'highpass', freq: 28 });
	for (const filter of bus.filters ?? []) mix = dsp.biquad(mix, filter);
	if (bus.transient) mix = dsp.transient(mix, bus.transient);
	if (bus.drive) mix = dsp.drive(scale(mix, 1 / dsp.dbToGain(dsp.samplePeak(mix))), bus.drive);
	if (bus.compress) mix = dsp.compress(scale(mix, 1 / dsp.dbToGain(dsp.samplePeak(mix))), bus.compress);
	if (bus.length) mix = mix.slice(0, dsp.ms(bus.length));
	mix = trimEdges(mix, bus.tail ?? -48, bus.fade ?? 15);
	if (bus.loop) mix = loopable(mix, dsp.ms(bus.loop));
	const mean = mix.reduce((sum, x) => sum + x, 0) / mix.length;
	return normalise(
		mix.map((x) => x - mean),
		TARGET_LUFS + (recipe.loudness ?? 0),
	);
}

// A file of only a few MP3 frames can sniff as H.263 in ffmpeg (and so in Chrome); trailing silence adds frames until it sniffs as MP3.
function encode(master: string, mp3: string, kbps = 128): void {
	for (let pad = 0; pad <= 100; pad += 10) {
		const run = spawnSync('ffmpeg', [
			'-v', 'error', '-y', '-i', master,
			...(pad ? ['-af', `apad=pad_dur=${pad / 1000}`] : []),
			'-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-ac', '1',
			'-map_metadata', '-1', '-id3v2_version', '0', '-write_id3v1', '0',
			'-fflags', '+bitexact', '-flags:a', '+bitexact', mp3,
		]);
		if (run.status !== 0) throw new Error(`ffmpeg could not encode ${mp3}: ${run.stderr}`);
		if (spawnSync('ffmpeg', ['-v', 'error', '-i', mp3, '-f', 'null', '-']).status === 0) return;
	}
	throw new Error(`${mp3} never sniffs as MP3`);
}

export const fileName = (event: string, take: string, variation: number): string => `${event}-${take}-${variation + 1}`;

type Variation = { readonly file: string; readonly ms: number; readonly lufs: number; readonly dbtp: number };
type Entry = { readonly event: string; readonly range: readonly [number, number]; readonly takes: readonly { readonly take: string; readonly says: string; readonly variations: readonly Variation[] }[] };

function measured(name: string, heard: Float64Array): Variation {
	return {
		file: `${name}.mp3`,
		ms: Math.round((heard.length * 1000) / dsp.RATE),
		lufs: Math.round(dsp.momentaryMax(heard) * 10) / 10,
		dbtp: Math.round(dsp.truePeak(heard) * 10) / 10,
	};
}

function built(recipe: Recipe): Entry {
	return {
		event: recipe.event,
		range: recipe.range,
		takes: recipe.takes.map((take) => {
			const variations = Array.from({ length: VARIATIONS }, (_, variation) => {
				const name = fileName(recipe.event, take.take, variation);
				const target = TARGET_LUFS + (recipe.loudness ?? 0);
				let signal = render(recipe, take, variation);
				let heard: Float64Array = signal;
				for (let round = 0; round < 4; round++) {
					dsp.writeWav24(join(masters, `${name}.wav`), signal);
					encode(join(masters, `${name}.wav`), join(shipped, `${name}.mp3`), recipe.bitrate);
					heard = dsp.decode(join(shipped, `${name}.mp3`));
					const short = target - dsp.momentaryMax(heard);
					if (Math.abs(short) < 0.1) break;
					signal = scale(signal, dsp.dbToGain(short));
					const peak = dsp.truePeak(signal);
					if (peak > INTERNAL_CEILING) signal = dsp.limit(signal, INTERNAL_CEILING - (peak - dsp.samplePeak(signal)));
				}
				return measured(name, heard);
			});
			console.log(`${recipe.event} ${take.take}: ${variations.map((v) => `${v.ms} ms ${v.lufs} LUFS ${v.dbtp} dBTP`).join(' | ')}`);
			return { take: take.take, says: take.says, variations };
		}),
	};
}

/** An event's entry from the MP3s already shipped, measured without encoding anything; takes with no file yet are left out. */
function onDisk(recipe: Recipe): Entry {
	return {
		event: recipe.event,
		range: recipe.range,
		takes: recipe.takes.flatMap((take) => {
			const variations = Array.from({ length: VARIATIONS }, (_, variation) => fileName(recipe.event, take.take, variation))
				.filter((name) => existsSync(join(shipped, `${name}.mp3`)))
				.map((name) => measured(name, dsp.decode(join(shipped, `${name}.mp3`))));
			return variations.length ? [{ take: take.take, says: take.says, variations }] : [];
		}),
	};
}

const lockPath = `${manifestPath}.lock`;
const STALE_LOCK_MS = 60_000;

/** Holds the manifest lock while `change` runs: other builds wait, and a lock left by a crashed build is taken after a minute. */
function locked<T>(change: () => T): T {
	const pause = new Int32Array(new SharedArrayBuffer(4));
	for (let tries = 0; ; tries++) {
		try {
			closeSync(openSync(lockPath, 'wx'));
			break;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
			try {
				if (Date.now() - statSync(lockPath).mtimeMs > STALE_LOCK_MS) rmSync(lockPath, { force: true });
			} catch {}
			if (tries === 1200) throw new Error(`${lockPath} has been held for two minutes`);
			Atomics.wait(pause, 0, 0, 100);
		}
	}
	try {
		return change();
	} finally {
		rmSync(lockPath, { force: true });
	}
}

/** Replaces only these events' entries in the manifest, reading and writing it under the lock and swapping the file in whole. */
export function updateManifest(entries: readonly Entry[], replaceAll = false): void {
	locked(() => {
		const previous: Entry[] =
			!replaceAll && existsSync(manifestPath) ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as { events: Entry[] }).events : [];
		const merged = [...previous.filter((entry) => !entries.some((next) => next.event === entry.event)), ...entries].sort((a, b) =>
			a.event < b.event ? -1 : 1,
		);
		const staged = `${manifestPath}.${process.pid}.tmp`;
		writeFileSync(staged, JSON.stringify({ target: TARGET_LUFS, ceiling: CEILING_DBTP, events: merged }, null, '\t') + '\n');
		renameSync(staged, manifestPath);
	});
}

const USAGE = `Usage: node scripts/audio/build.ts <event> [<event>...]     rebuild these events' takes and update only their manifest entries
       node scripts/audio/build.ts --manifest-only [<event>...]  remeasure what is already in public/sounds/fx into the manifest, every event or these, encoding nothing
       node scripts/audio/build.ts --all                       rebuild every event, picked ones included, and delete every built file first`;

function main(): void {
	const args = process.argv.slice(2);
	const manifestOnly = args[0] === '--manifest-only';
	const all = args[0] === '--all';
	const named = manifestOnly || all ? args.slice(1) : args;
	if ((!manifestOnly && !all && named.length === 0) || named.some((name) => name.startsWith('-')) || (all && named.length)) {
		console.error(USAGE);
		process.exitCode = 1;
		return;
	}
	const recipes = readRecipes().filter((recipe) => named.length === 0 || named.includes(recipe.event));
	const missing = named.filter((name) => !recipes.some((recipe) => recipe.event === name));
	if (missing.length) {
		console.error(`No recipe for ${missing.join(', ')} in audio-src/recipes.\n${USAGE}`);
		process.exitCode = 1;
		return;
	}
	mkdirSync(masters, { recursive: true });
	mkdirSync(shipped, { recursive: true });
	mkdirSync(dirname(manifestPath), { recursive: true });
	if (manifestOnly) {
		const entries = recipes.map(onDisk);
		for (const entry of entries)
			console.log(`${entry.event}: ${entry.takes.map((take) => `${take.take}×${take.variations.length}`).join(' ') || 'nothing built'}`);
		return updateManifest(entries.filter((entry) => entry.takes.length > 0));
	}
	if (all) {
		for (const name of readdirSync(shipped)) rmSync(join(shipped, name));
		for (const name of readdirSync(masters)) rmSync(join(masters, name));
	}
	updateManifest(recipes.map(built), all);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
