// What the live region says after each press on the stick taped to the packet.

export const SNAPPED = 'You snapped the stick where it lies. The printed eye on the packet opens and a printed star drops onto the card. The two halves stay under the tape.';

export const NOTHING = 'You pressed the broken stick. Nothing happened, and nothing went wrong: there is no whole stick to snap.';

export const RESET = 'A fresh packet, with a whole stick taped across the back and the printed eye shut.';

/** One wish per stick: a press snaps it only while it is whole. */
export const said = (whole: boolean) => (whole ? SNAPPED : NOTHING);
