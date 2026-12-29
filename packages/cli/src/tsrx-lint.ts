import type { PackageManager } from './index.ts';

// npm may put every package at the workspace root, and the setup stops when the app has no `node_modules` of its own.
const SETUP =
	'node -e "require(\'node:fs\').mkdirSync(\'node_modules\', { recursive: true }); import(\'@markless/oxc/compat\').then((oxc) => oxc.setupCompatibility())"';

// `vp` finds only the linter and formatter installed beside it, at the workspace root, so these run the app's own.
const OWN_LINT = 'node scripts/oxc.mjs oxlint';
const OWN_FMT = 'node scripts/oxc.mjs oxfmt';

type Manifest = {
	scripts: Record<string, string>;
	devDependencies: Record<string, string>;
	engines: Record<string, string>;
	overrides?: Record<string, string>;
	resolutions?: Record<string, string>;
};

/** Vite+ runs whatever is installed as `oxlint` and `oxfmt`, so an app that lints .tsui installs `@markless/oxc` under both names. */
export function tsrxLinters(manifest: string): Record<string, string> {
	const { devDependencies } = JSON.parse(manifest) as Manifest;
	const alias = `npm:@markless/oxc@${devDependencies['@markless/oxc']}`;
	return { oxfmt: alias, oxlint: alias };
}

/** The app's package.json, with those names set where its package manager reads them. */
export function withTsrxLinters(
	contents: string,
	app: { readonly manager: PackageManager; readonly standsAlone: boolean },
): string {
	const { overrides, engines, ...manifest } = JSON.parse(contents) as Manifest;
	const linters = tsrxLinters(contents);
	// Every manager reads overrides from the workspace root only, which belongs to someone else.
	if (!app.standsAlone) {
		Object.assign(manifest.scripts, {
			check: `${OWN_FMT} --check && ${OWN_LINT} && vp run typecheck`,
			fmt: OWN_FMT,
			lint: OWN_LINT,
			postinstall: SETUP,
		});
	}
	if (app.standsAlone && app.manager === 'yarn') manifest.resolutions = linters;
	const readsOverrides = app.manager === 'npm' || app.manager === 'bun';
	const merged = app.standsAlone && readsOverrides ? { ...linters, ...overrides } : overrides;
	// Keys in the order the app's own `vp fmt` sorts them, so `check` passes on a fresh app.
	const written = { ...manifest, ...(merged && { overrides: merged }), engines };
	return `${JSON.stringify(written, null, '\t')}\n`;
}
