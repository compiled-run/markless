// Runs after every install: links @tsrx/oxc's oxlint into node_modules, so `vp lint` reads .tsrx pages.
import { setupCompatibility } from '@tsrx/oxc/compat';

const { slots } = await setupCompatibility({ projectRoot: process.cwd() });
const lint = slots.find((slot) => slot.name === 'oxlint');
if (lint?.state !== 'active') {
	console.warn(
		`vp lint will not read .tsrx pages: @tsrx/oxc could not link oxlint (${lint?.state ?? 'missing'} at ${lint?.path}).`,
	);
}
