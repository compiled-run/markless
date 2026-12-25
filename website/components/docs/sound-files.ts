// Where the build put the page's sounds; see tooling/press-script.ts.
import { PRESS_FILE, SHEETS } from 'virtual:press-sounds';
import { asset } from '../../site-base.ts';
import { SOUNDS } from './sound.ts';
import { listenForUnlock, type Voices } from './sound-listener.ts';

/** What a listener in a frame is given; the page's own listener carries the same. */
export const VOICES: Voices = { ...SOUNDS, sheets: SHEETS };

/** What the navbar inlines: the audio unlock, which loads the page's listener from its own cached file, so its source never holds up the page's parse. */
export const unlockScript = `(${listenForUnlock.toString()})(document, ${JSON.stringify(asset(PRESS_FILE))});`;
