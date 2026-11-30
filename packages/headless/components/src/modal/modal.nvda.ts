import { nvdaTest } from '@guidepup/playwright';
import { FAMILY_ANCHORS, PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readModalTranscript } from './modal-transcript.ts';

nvdaTest('NVDA reaches the dialog only once its trigger has opened it', async ({ page, nvda }) => {
	await page.goto(`${PREVIEW_ORIGIN}${FAMILY_ANCHORS.modal}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readModalTranscript(await nvdaAtSection(nvda, page), page);
});
