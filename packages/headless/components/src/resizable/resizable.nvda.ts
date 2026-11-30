import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { RESIZABLE_ANCHOR, readResizableTranscript } from './resizable-transcript.ts';

nvdaTest(
	'NVDA conveys the divider as a named splitter carrying the size of the panel it controls',
	async ({ page, nvda }) => {
		await page.goto(`${PREVIEW_ORIGIN}${RESIZABLE_ANCHOR}`);
		await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
		await readResizableTranscript(await nvdaAtSection(nvda, page), page);
	},
);
