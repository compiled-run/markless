// What every flash figure says: the saved choice, the starting value, and one sentence per change.
export const START = 'day';
/** The figure's own memory starts as if the user chose night on an earlier visit. */
export const EARLIER = 'night';

export const flip = (mode: string) => (mode === 'night' ? 'day' : 'night');
export const alternate = (beat: string) => (beat === 'a' ? 'b' : 'a');
export const flashes = (saved: string) => saved !== START;

export const said = {
	saved: (mode: string) => (flashes(mode) ? `Saved ${mode}. Press Reload to see how each page starts.` : 'Saved day, the starting value. Nothing will flash.'),
	reloaded: (mode: string) => (flashes(mode) ? 'Reloaded. The storage() page was night from its first moment. The other page showed day first, then snapped to night.' : 'Nothing to flash: the saved choice is the starting one.'),
	held: 'The first moment after the reload: the storage() page is night, the other page is still day. Press Then for the next moment.',
};
