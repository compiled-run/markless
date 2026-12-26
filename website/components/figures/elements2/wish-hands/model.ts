// What the live region says after each bend of the wish stick.

export const SNAPPED = 'Snap. The stick broke in two and your wish came true: a frog in a tiny crown is sitting in your tea, staring at you. Your hands hold the two halves.';

export const NOTHING = 'You bent your hands again, but they closed on nothing. There is no whole stick left to snap, and nothing went wrong.';

export const RESET = 'A fresh stick out of the packet, whole, in both hands. The tea is just tea again.';

/** One wish per stick: bending all the way snaps it only while there is a stick to snap. */
export const said = (whole: boolean) => (whole ? SNAPPED : NOTHING);

/** How far the hands have bent, from 0 to 1, after the pointer has moved `dy` pixels down a grip `tall` pixels high. */
export const bendFrom = (dy: number, tall: number) => Math.min(1, Math.max(0, dy / Math.max(60, tall * 0.42)));

/** Which drawn bend the stick shows, 0 straight to 3 about to give. */
export const poseOf = (bend: number) => String(Math.round(bend * 3));
