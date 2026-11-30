import { nvdaTest } from '@guidepup/playwright';
import { FAMILY_ANCHORS, PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { readEditableTranscript } from './editable-transcript.ts';

nvdaTest('NVDA hears the value on the preview and follows the session into the field', async ({
	page,
	nvda,
}) => {
	await page.goto(`${PREVIEW_ORIGIN}${FAMILY_ANCHORS.editable}`);
	await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
	await readEditableTranscript(await nvdaAtSection(nvda, page), page);
});
