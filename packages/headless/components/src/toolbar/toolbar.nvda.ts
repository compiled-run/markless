import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readToolbarTranscript, TOOLBAR_ANCHOR } from './toolbar-transcript.ts';

nvdaTest('NVDA conveys the named bar, each control by its own role, and an arrow that activates nothing', async ({
	page,
	nvda,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${TOOLBAR_ANCHOR}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readToolbarTranscript(await nvdaAtSection(nvda, page), page);
});
