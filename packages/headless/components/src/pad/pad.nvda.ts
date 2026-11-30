import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { PAD_ANCHOR, readPadTranscript } from './pad-transcript.ts';

nvdaTest(
	'NVDA conveys a pad handle as a 2D slider carrying both of its numbers',
	async ({ page, nvda }) => {
		await page.goto(`${PREVIEW_ORIGIN}${PAD_ANCHOR}`);
		await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
		await readPadTranscript(await nvdaAtSection(nvda, page), page);
	},
);
