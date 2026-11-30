import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { CROP_ANCHOR, readCropTranscript } from './crop-transcript.ts';

nvdaTest(
	'NVDA conveys the rectangle as a named crop area with eight slider handles',
	async ({ page, nvda }) => {
		await page.goto(`${PREVIEW_ORIGIN}${CROP_ANCHOR}`);
		await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
		await readCropTranscript(await nvdaAtSection(nvda, page), page);
	},
);
