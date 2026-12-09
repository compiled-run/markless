// Copies the brand face into styles/fonts/ and prints which face the next build uses. Exits 0 either way unless --require.
//   node website/scripts/brand-font.ts [--into <styles/fonts dir>] [--require]
// Source: $MARKLESS_PRIVATE_FONTS, else ~/.markless-private/fonts/joy-elia, else the repository named by
// $MARKLESS_PRIVATE_ASSETS_REPO read with $MARKLESS_PRIVATE_ASSETS_TOKEN.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { BRAND_FONT_DIR, BRAND_FONT_FILES, brandFontMode } from '../tooling/brand-font.ts';

const DEFAULT_SOURCE = join(homedir(), '.markless-private', 'fonts', 'joy-elia');
const REMOTE_FOLDER = 'fonts/joy-elia';

export type BrandFontSource =
	| { readonly kind: 'folder'; readonly dir: string }
	| { readonly kind: 'remote'; readonly repo: string; readonly token: string };

export type BrandFontSetup =
	| { readonly mode: 'brand'; readonly into: string; readonly from: 'folder' | 'remote' | 'already there' }
	| { readonly mode: 'fallback'; readonly into: string; readonly reason: string };

const hasAll = (dir: string) => BRAND_FONT_FILES.every((file) => existsSync(join(dir, file)));

/** The folder from the environment or the default, then the remote copy when both of its variables are set. */
export function brandFontSources(env: NodeJS.ProcessEnv = process.env): BrandFontSource[] {
	const sources: BrandFontSource[] = [{ kind: 'folder', dir: env.MARKLESS_PRIVATE_FONTS || DEFAULT_SOURCE }];
	const repo = env.MARKLESS_PRIVATE_ASSETS_REPO;
	const token = env.MARKLESS_PRIVATE_ASSETS_TOKEN;
	if (repo && token) sources.push({ kind: 'remote', repo, token });
	return sources;
}

/** Downloads the four files into a temporary folder through the GitHub contents API; the error names neither repository nor token. */
async function fetchRemote(source: Extract<BrandFontSource, { kind: 'remote' }>, into: string): Promise<void> {
	const scratch = mkdtempSync(join(tmpdir(), 'brand-font-'));
	try {
		for (const file of BRAND_FONT_FILES) {
			const response = await fetch(
				`https://api.github.com/repos/${source.repo}/contents/${REMOTE_FOLDER}/${file}`,
				{
					headers: {
						authorization: `Bearer ${source.token}`,
						accept: 'application/vnd.github.raw',
						'x-github-api-version': '2022-11-28',
					},
				},
			);
			if (!response.ok) throw new Error(`the remote copy of ${file} answered HTTP ${response.status}`);
			writeFileSync(join(scratch, file), new Uint8Array(await response.arrayBuffer()));
		}
		mkdirSync(into, { recursive: true });
		for (const file of BRAND_FONT_FILES) copyFileSync(join(scratch, file), join(into, file));
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}

/** Copies the brand face into `into` from the first source that has it, and reports which face a build of `into` uses. */
export async function setUpBrandFont(
	into: string = BRAND_FONT_DIR,
	sources: readonly BrandFontSource[] = brandFontSources(),
): Promise<BrandFontSetup> {
	const reasons: string[] = [];
	for (const source of sources) {
		if (source.kind === 'folder') {
			if (hasAll(source.dir)) {
				mkdirSync(into, { recursive: true });
				for (const file of BRAND_FONT_FILES) copyFileSync(join(source.dir, file), join(into, file));
				return { mode: 'brand', into, from: 'folder' };
			}
			reasons.push(`not in ${source.dir}`);
			continue;
		}
		try {
			await fetchRemote(source, into);
			return { mode: 'brand', into, from: 'remote' };
		} catch (error) {
			reasons.push((error as Error).message);
		}
	}
	if (brandFontMode(into) === 'brand') return { mode: 'brand', into, from: 'already there' };
	return { mode: 'fallback', into, reason: reasons.join('; ') };
}

export function describeBrandFont(setup: BrandFontSetup): string {
	if (setup.mode === 'brand') return `brand font: Joy Elia in ${setup.into} (${setup.from})`;
	return `brand font files are missing, so the site builds with Shantell Sans: expected ${BRAND_FONT_FILES.join(', ')}, ${setup.reason} (set MARKLESS_PRIVATE_FONTS to their folder)`;
}

if (import.meta.main) {
	const { values } = parseArgs({ options: { into: { type: 'string' }, require: { type: 'boolean' } } });
	const setup = await setUpBrandFont(values.into ? resolve(values.into) : undefined);
	console.log(describeBrandFont(setup));
	if (values.require && setup.mode !== 'brand') process.exitCode = 1;
}
