import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readTokenBoxTranscript, TOKENBOX_ANCHOR } from './tokenbox-transcript.ts';

nvdaTest('NVDA speaks a token as text inside the one textbox', async ({ page, nvda }) => {
	await page.goto(`${PREVIEW_ORIGIN}${TOKENBOX_ANCHOR}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readTokenBoxTranscript(await nvdaAtSection(nvda, page), page);
});
