import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { NUMBERBOX_ANCHOR, readNumberboxTranscript } from './numberbox-transcript.ts';

nvdaTest(
	'NVDA conveys the field as a number field, both step buttons, and a stepped value',
	async ({ page, nvda }) => {
		await page.goto(`${PREVIEW_ORIGIN}${NUMBERBOX_ANCHOR}`);
		await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
		await readNumberboxTranscript(await nvdaAtSection(nvda, page), page);
	},
);
