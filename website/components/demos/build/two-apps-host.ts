import { asset } from '../../../site-base.ts';

/** Where `scripts/two-apps.ts` writes the host page and both apps' built files, under `public/`. */
export const TWO_APPS_HOST = asset('examples/two-apps/');

/** Where `scripts/two-apps.ts` writes the folding phone's host page and its two apps' built files, under `public/`. */
export const TWO_APPS_FOLD_HOST = asset('examples/two-apps-fold/');

/** Where `scripts/two-apps.ts` writes the folding phone with the gamepad on one half and the game it plays on the other. */
export const TWO_APPS_PAD_HOST = asset('examples/two-apps-pad/');

/** Where `scripts/two-apps.ts` writes the folding phone with a camera on one half and the photo album it fills on the other. */
export const TWO_APPS_SNAP_HOST = asset('examples/two-apps-snap/');
