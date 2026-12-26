import type { Plugin } from 'vite';

/** Prints the value of the plugin-timings check the bundler was given. */
export const bundlerCheck: Plugin = {
	name: 'fixture:bundler-check',
	options(input) {
		const { checks } = input as { checks?: { bundlerTimings?: boolean } };
		console.log(`bundlerTimings: ${checks?.bundlerTimings}`);
	},
};
