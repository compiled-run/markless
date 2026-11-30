/**
 * How many reading steps a real-reader transcript gives itself to reach what it
 * is looking for on the gallery page.
 *
 * Every real-reader spec starts its walk at its own section, and the longest
 * section (calendar's 42 days with its controls) is under a hundred
 * announcements read one object at a time. A walk that has not arrived by this
 * point is lost, and failing here prints its transcript inside the test's
 * five-minute timeout, which a walk over the whole page outran.
 */
export const GALLERY_WALK_LIMIT = 200;
