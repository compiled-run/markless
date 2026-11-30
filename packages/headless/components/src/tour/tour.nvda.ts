import { nvdaTest } from '@guidepup/playwright';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readTourTranscript, TOUR_URL } from './tour-transcript.ts';

nvdaTest('NVDA conveys the tour opening, reads the first step, and reads the step that replaces it', async ({
	page,
	nvda,
}) => {
	await page.goto(TOUR_URL);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readTourTranscript(await nvdaAtSection(nvda, page), page);
});
