// A runner's first WebKit page reads the install and fills its caches cold (3 to 13 s, twice past 30 s, against under 1 s for every later page in the job); pay it before any test's window.
import { webkit } from '@playwright/test';
import { showFirstPage } from '../test-utils/first-page.ts';
import { consoleOwnerUid, consoleSessionProblem } from './console-session.mjs';

const noScreen = consoleSessionProblem(process.platform, consoleOwnerUid());
if (noScreen) {
	console.error(`warm-webkit: ${noScreen}`);
	process.exit(1);
}

const started = performance.now();
const browser = await webkit.launch();
try {
	await showFirstPage(browser);
} finally {
	await browser.close();
}
console.log(
	`warm-webkit: launched and showed a first page in ${Math.round(performance.now() - started)} ms`,
);
