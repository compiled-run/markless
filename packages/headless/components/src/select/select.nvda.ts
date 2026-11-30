import { nvdaTest } from '@guidepup/playwright';
import { FAMILY_ANCHORS, PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readSelectTranscript } from './select-transcript.ts';

nvdaTest('NVDA conveys the collapsed select and reaches its options once it opens', async ({
	page,
	nvda,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${FAMILY_ANCHORS.select}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readSelectTranscript(await nvdaAtSection(nvda, page), page);
});
