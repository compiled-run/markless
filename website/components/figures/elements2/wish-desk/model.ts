// What the live region says after each reach for the stick on the midnight desk.

export const SNAPPED = 'You snapped the stick. It drops to the desk in two pieces, and the phone in the dark lights up and buzzes with a message: yes.';

export const NOTHING = 'You reached for the stick again. Nothing happened, and nothing went wrong: there is no whole stick left to snap.';

export const RESET = 'A fresh stick between finger and thumb, and the phone is dark again.';

/** One wish per stick: a press snaps it only while it is whole. */
export const said = (whole: boolean) => (whole ? SNAPPED : NOTHING);
