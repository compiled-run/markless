import { nvdaTest } from '@guidepup/playwright';
import { FAMILY_ANCHORS, PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readSliderTranscript } from './slider-transcript.ts';

nvdaTest('NVDA conveys the slider thumb, its value, a range slider\'s two same-named thumbs, and the value each arrow step moves it to', async ({
	page,
	nvda,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${FAMILY_ANCHORS.slider}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readSliderTranscript(await nvdaAtSection(nvda, page), page);
});
