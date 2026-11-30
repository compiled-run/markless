import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { TIMEBOX_ANCHOR, readTimeBoxTranscript } from './timebox-transcript.ts';

nvdaTest('NVDA conveys the group of time boxes, each box\'s own name and bounds, and the words the AM/PM box holds', async ({
	page,
	nvda,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${TIMEBOX_ANCHOR}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readTimeBoxTranscript(await nvdaAtSection(nvda, page), page);
});
