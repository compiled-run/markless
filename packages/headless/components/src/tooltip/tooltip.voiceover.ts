import { voiceOverTest } from '@guidepup/playwright';
import { FAMILY_ANCHORS, PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { realDriver, startAtFragment } from '../../test-support/page-driver.ts';
import { voiceOverSpec } from '../../test-support/vocabularies.ts';
import { readTooltipTranscript } from './tooltip-transcript.ts';

voiceOverTest('VoiceOver conveys the tooltip as the trigger description once the trigger has focus', async ({
	page,
	voiceOver,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${FAMILY_ANCHORS.tooltip}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await voiceOver.navigateToWebContent();
	await startAtFragment(page);

	await readTooltipTranscript(realDriver(voiceOver, voiceOverSpec), page);
});
