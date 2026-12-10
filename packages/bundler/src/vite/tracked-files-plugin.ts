import type { Plugin } from 'vite';
import { marklessRuntimeSpecifierId } from '../build/delegate-loader.ts';
import { fileAnnouncementSource } from '../build/tracked-files.ts';

/** Vite's own record that a module is a file it emits, set by its asset plugin on the module it loads. */
export function isViteFileModule(meta: Readonly<Record<string, unknown>> | undefined): boolean {
	return meta?.['vite:asset'] === true;
}

export function trackedFilesPlugin(): Plugin {
	let fetchAheadModule: string | undefined;
	return {
		name: 'markless:tracked-files',
		apply: 'build',
		applyToEnvironment(environment) {
			return environment.config.consumer === 'client';
		},
		transform: {
			order: 'post',
			handler(code, id) {
				if (!isViteFileModule(this.getModuleInfo(id)?.meta)) return null;
				fetchAheadModule ??= marklessRuntimeSpecifierId('@markless/web/fns/fetch-ahead');
				const announcement =
					fetchAheadModule && fileAnnouncementSource(id, fetchAheadModule);
				return announcement
					? { code: `${code}${announcement}`, map: null, moduleSideEffects: true }
					: null;
			},
		},
	};
}
