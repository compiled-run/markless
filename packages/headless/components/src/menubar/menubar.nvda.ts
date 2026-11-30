import { nvdaTest } from '@guidepup/playwright';
import { PREVIEW_ORIGIN } from '../../../sr-app/preview-server.ts';
import { nvdaAtSection } from '../../test-support/nvda-driver.ts';
import { MENUBAR_SECTION, readMenubarTranscript } from './menubar-transcript.ts';

nvdaTest(
	'NVDA conveys each item on the bar as a menu item holding a menu, opens one with ArrowDown, travels to the next item with ArrowRight, and returns to it on Escape',
	async ({ page, nvda }) => {
		await page.goto(`${PREVIEW_ORIGIN}${MENUBAR_SECTION}`);
		await page.waitForFunction(() => document.documentElement.dataset.galleryReady === 'true');
		await readMenubarTranscript(await nvdaAtSection(nvda, page), page);
	},
);
