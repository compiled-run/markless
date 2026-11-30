import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { realDriver, startAtFragment } from '../../test-support/page-driver.ts';
import { nvdaSpec } from '../../test-support/vocabularies.ts';
import { DRAWER_ANCHOR, readDrawerTranscript } from './drawer-transcript.ts';

nvdaTest('NVDA reaches the drawer only once its trigger has opened it', async ({ page, nvda }) => {
	await page.goto(`${PREVIEW_ORIGIN}${DRAWER_ANCHOR}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	// The cursor starts wherever the browser chrome left it, so the walk would otherwise cover the app window's toolbar.
	await nvda.navigateToWebContent();
	await startAtFragment(page);

	await readDrawerTranscript(realDriver(nvda, nvdaSpec), page);
});
