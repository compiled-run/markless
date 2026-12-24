import { createBuilder } from 'vite';
import { markless } from '@markless/bundler/vite';
import { ui } from '../../../headless/components/src/vite.ts';
import { router } from '../../src/vite/index.ts';
import type { FixtureBuild, FixtureBuildReport } from './fixture-build-types.ts';

const message = (error: unknown) => String((error as { message?: unknown })?.message ?? error);

/** Builds a fixture in this process; resolves with what a failed build reports. */
export async function runFixtureBuild(build: FixtureBuild): Promise<FixtureBuildReport | undefined> {
	try {
		const builder = await createBuilder({
			root: build.root,
			logLevel: build.logLevel ?? 'silent',
			...(build.configFile
				? { configFile: build.configFile }
				: {
						configFile: false,
						plugins: [
							...(build.ui ? [ui()] : []),
							markless(build.markless),
							router(build.router),
						],
					}),
			...(build.nitro && { nitro: build.nitro }),
			...(build.build && { build: build.build }),
			...(build.resolve && { resolve: build.resolve }),
			...(build.base && { base: build.base }),
		} as Parameters<typeof createBuilder>[0]);
		await builder.buildApp();
		return undefined;
	} catch (error) {
		const errors = (error as { errors?: readonly unknown[] }).errors;
		return { message: message(error), ...(errors && { errors: errors.map(message) }) };
	}
}
