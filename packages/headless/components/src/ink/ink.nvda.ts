import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { realDriver, startAtFragment } from '../../test-support/page-driver.ts';
import { nvdaSpec } from '../../test-support/vocabularies.ts';
import { INK_ANCHOR, readInkTranscript } from './ink-transcript.ts';

nvdaTest(
	'NVDA conveys the drawing as one named graphic and speaks a stroke that lands',
	async ({ page, nvda }) => {
		await page.goto(`${PREVIEW_ORIGIN}${INK_ANCHOR}`);
		await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
		// The cursor starts wherever the browser chrome left it, so the walk would otherwise cover the app window's toolbar.
		await nvda.navigateToWebContent();
		await startAtFragment(page);

		await readInkTranscript(realDriver(nvda, nvdaSpec), page);
	},
);
