import { loadEnv } from 'vite';

/** A setting of the process that runs the build, named without its `MARKLESS_`, as Vite hands it over. */
export const buildSetting = (name: string): string | undefined =>
	loadEnv('', false, 'MARKLESS_')[`MARKLESS_${name}`];
