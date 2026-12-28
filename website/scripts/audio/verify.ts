// Checks shipped fx files without ears, every event's or only those named on the command line: decode, length, loudness, peaks, DC, clipping, onset, designed silence; writes a spectrogram per take.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CEILING_DBTP, fileName, readRecipes, TARGET_LUFS, VARIATIONS } from './build.ts';
import * as dsp from './dsp.ts';

const site = join(dirname(fileURLToPath(import.meta.url)), '../..');
const shipped = join(site, 'public/sounds/fx');
const vet = join(site, 'output/vet/sounds');
mkdirSync(vet, { recursive: true });

const ffmpeg = (args: string[]) => spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });

function ffmpegMeter(path: string): { momentary: number; peak: number } {
	const run = ffmpeg(['-v', 'verbose', '-i', path, '-af', 'pan=stereo|c0=c0|c1=c0,adelay=400:all=1,apad=pad_dur=0.5,ebur128=peak=true:framelog=verbose', '-f', 'null', '-']);
	const momentary = Math.max(...[...run.stderr.matchAll(/ M:\s*(-?[\d.]+)/g)].map((match) => Number(match[1])));
	const peak = Number(/Peak:\s*(-?[\d.]+) dBFS/.exec(run.stderr.split('Summary:')[1] ?? '')?.[1]);
	return { momentary, peak };
}

const named = process.argv.slice(2);
const recipes = readRecipes().filter((recipe) => named.length === 0 || named.includes(recipe.event));
const unknown = named.filter((name) => !recipes.some((recipe) => recipe.event === name));
if (unknown.length) {
	console.error(`No recipe for ${unknown.join(', ')} in audio-src/recipes.\nUsage: node scripts/audio/verify.ts [<event>...]`);
	process.exit(1);
}

const failures: string[] = [];
const rows: Record<string, unknown>[] = [];
let meterDrift = 0;
for (const recipe of recipes) {
	const target = TARGET_LUFS + (recipe.loudness ?? 0);
	for (const take of recipe.takes) {
		for (let variation = 0; variation < VARIATIONS; variation++) {
			const name = fileName(recipe.event, take.take, variation);
			const path = join(shipped, `${name}.mp3`);
			const fail = (why: string) => failures.push(`${name}: ${why}`);
			if (!existsSync(path)) {
				fail('missing');
				continue;
			}
			const decodeErrors = ffmpeg(['-v', 'error', '-i', path, '-f', 'null', '-']).stderr.trim();
			if (decodeErrors) fail(`decode errors: ${decodeErrors}`);
			const signal = dsp.decode(path);
			const length = (signal.length * 1000) / dsp.RATE;
			const lufs = dsp.momentaryMax(signal);
			const peak = dsp.truePeak(signal);
			const dc = Math.abs(signal.reduce((sum, x) => sum + x, 0) / signal.length);
			const clipped = signal.filter((x) => Math.abs(x) >= 0.999).length;
			const top = dsp.dbToGain(dsp.samplePeak(signal));
			const onset = (signal.findIndex((x) => Math.abs(x) > top * dsp.dbToGain(-50)) * 1000) / dsp.RATE;
			const checked = ffmpegMeter(path);
			meterDrift = Math.max(meterDrift, Math.abs(checked.momentary - lufs));
			if (length < recipe.range[0] || length > recipe.range[1]) fail(`length ${length.toFixed(0)} ms outside ${recipe.range.join('-')} ms`);
			if (Math.abs(lufs - target) > 1) fail(`loudness ${lufs.toFixed(1)} LUFS, target ${target}`);
			if (peak > CEILING_DBTP || checked.peak > CEILING_DBTP) fail(`true peak ${peak.toFixed(2)} dBTP (ffmpeg ${checked.peak})`);
			if (dc > 0.001) fail(`DC offset ${dc.toExponential(1)}`);
			if (clipped) fail(`${clipped} clipped samples`);
			if (onset > 5) fail(`starts ${onset.toFixed(1)} ms in`);
			let gap = 0;
			if (take.silence) {
				const level = signal.map((x) => Math.abs(x));
				const peakAt = level.indexOf(Math.max(...level));
				let run = 0;
				for (let i = 0; i < peakAt; i++) {
					run = level[i]! < top * dsp.dbToGain(-30) ? run + 1 : 0;
					gap = Math.max(gap, run);
				}
				gap = (gap * 1000) / dsp.RATE;
				if (gap < take.silence * 0.5) fail(`designed ${take.silence} ms silence measured ${gap.toFixed(0)} ms`);
			}
			rows.push({ name, ms: Math.round(length), lufs: +lufs.toFixed(2), ffmpegM: checked.momentary, dbtp: +peak.toFixed(2), dc: +dc.toExponential(1), onsetMs: +onset.toFixed(2), gapMs: Math.round(gap), bytes: statSync(path).size });
		}
		const first = join(shipped, `${fileName(recipe.event, take.take, 0)}.mp3`);
		const picture = join(vet, `${recipe.event}-${take.take}.png`);
		const drawn = ffmpeg(['-v', 'error', '-y', '-i', first, '-lavfi', 'showspectrumpic=s=480x300:legend=1:scale=log:fscale=log:color=intensity:drange=90', picture]);
		if (drawn.status !== 0) failures.push(`${recipe.event}-${take.take}: spectrogram ${drawn.stderr}`);
	}
	const sheet = recipe.takes.map((take) => ['-i', join(vet, `${recipe.event}-${take.take}.png`)]).flat();
	ffmpeg(['-v', 'error', '-y', ...sheet, '-filter_complex', `hstack=${recipe.takes.length}`, join(vet, `sheet-${recipe.event}.png`)]);
}

const bytes = readdirSync(shipped).reduce((sum, name) => sum + statSync(join(shipped, name)).size, 0);
writeFileSync(join(vet, named.length ? `report-${named.join('+')}.json` : 'report.json'), JSON.stringify({ target: TARGET_LUFS, ceiling: CEILING_DBTP, meterDrift, bytes, failures, rows }, null, '\t') + '\n');
console.table(rows);
console.log(`files ${rows.length}, bytes ${bytes}, largest gap between this meter and ffmpeg's 100 ms-step momentary meter ${meterDrift.toFixed(2)} LU`);
console.log(failures.length ? `FAILED\n${failures.join('\n')}` : 'all checks passed');
process.exitCode = failures.length ? 1 : 0;
