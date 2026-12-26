// Where the build put the page's sounds; see tooling/press-script.ts.
import { SHEETS, UNLOCK } from 'virtual:press-sounds';
import { SOUNDS } from './sound.ts';
import type { Voices } from './sound-listener.ts';
import { sheetUrl } from './sheet-url.ts';

/** The sheet of the page at `pathname`. */
export const sheetOf = (pathname: string): string => sheetUrl(SHEETS, pathname);

/** What a listener in a frame is given; the page's own listener carries the same. */
export const VOICES: Voices = { ...SOUNDS, sheets: SHEETS };

/** What the navbar inlines: the audio unlock, which fetches the page's listener from its own cached file, so its source never holds up the page's parse. */
export const unlockScript = UNLOCK;
