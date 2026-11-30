import { nvdaTest } from '@guidepup/playwright';
import { FAMILY_ANCHORS, PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readTooltipTranscript } from './tooltip-transcript.ts';

nvdaTest('NVDA conveys the tooltip as the trigger description, with the tip never shown', async ({
	page,
	nvda,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${FAMILY_ANCHORS.tooltip}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readTooltipTranscript(await nvdaAtSection(nvda, page), page);
});
