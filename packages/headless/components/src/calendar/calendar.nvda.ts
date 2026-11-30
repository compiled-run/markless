import { nvdaTest } from '@guidepup/playwright';
import { FAMILY_ANCHORS, PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readCalendarTranscript } from './calendar-transcript.ts';

nvdaTest('NVDA conveys each day as a button carrying its whole date, says which day may not be chosen, and follows the month the keys move to', async ({
	page,
	nvda,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${FAMILY_ANCHORS.calendar}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readCalendarTranscript(await nvdaAtSection(nvda, page), page);
});
