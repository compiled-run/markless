import { nvdaTest } from '@guidepup/playwright';
import { FAMILY_ANCHORS, PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readRatingTranscript } from './rating-transcript.ts';

nvdaTest('NVDA hears one checked mark in a rating whose fill is cumulative', async ({
	page,
	nvda,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${FAMILY_ANCHORS['rating']}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readRatingTranscript(await nvdaAtSection(nvda, page), page);
});
