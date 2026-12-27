// What the live region says after each press on the stick behind the packet's window.

export const SNAPPED = 'Snap. The stick broke in two behind the window and your wish came true: the shop cat is now wedged in the empty slot beside the packet, staring at you.';

export const NOTHING = 'You pressed the window again. Nothing happened, and nothing went wrong: there is no whole stick in the packet to snap.';

export const RESET = 'A fresh packet in the display, its stick whole behind the window. The cat is asleep on the counter again.';

/** One wish per stick: a press snaps it only while there is a stick to snap. */
export const said = (whole: boolean) => (whole ? SNAPPED : NOTHING);
