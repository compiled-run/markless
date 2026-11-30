import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { GRIDLIST_ANCHOR, readGridListTranscript } from './gridlist-transcript.ts';

nvdaTest('NVDA conveys the grid of rows, each row\'s own words, and the picked state a row carries', async ({
	page,
	nvda,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${GRIDLIST_ANCHOR}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readGridListTranscript(await nvdaAtSection(nvda, page), page);
});
