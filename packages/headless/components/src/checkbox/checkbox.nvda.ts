import { nvdaTest } from '@guidepup/playwright';
import { FAMILY_ANCHORS, PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { readCheckboxTranscript } from './checkbox-transcript.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';

nvdaTest('NVDA conveys the checkbox family and follows it through a toggle', async ({
	page,
	nvda,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${FAMILY_ANCHORS.checkbox}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readCheckboxTranscript(await nvdaAtSection(nvda, page), { changeTimeoutMs: 15_000 });
});
