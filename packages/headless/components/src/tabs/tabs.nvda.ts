import { nvdaTest } from '@guidepup/playwright';
import { FAMILY_ANCHORS, PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readTabsTranscript } from './tabs-transcript.ts';

nvdaTest('NVDA conveys the tab list and follows it through a tab change', async ({ page, nvda }) => {
	await page.goto(`${PREVIEW_ORIGIN}${FAMILY_ANCHORS.tabs}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readTabsTranscript(await nvdaAtSection(nvda, page), page);
});
