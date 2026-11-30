import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readButtonGroupTranscript, BUTTONGROUP_ANCHOR } from './buttongroup-transcript.ts';

nvdaTest('NVDA conveys the group, every toggle button, and an arrow that presses nothing', async ({
	page,
	nvda,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${BUTTONGROUP_ANCHOR}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readButtonGroupTranscript(await nvdaAtSection(nvda, page), page);
});
