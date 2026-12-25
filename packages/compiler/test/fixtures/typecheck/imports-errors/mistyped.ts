import { root } from '../imports/index.ts';
import { NotAPart } from '../imports/scenarios/basic.tsrx';

// Both lines must go red: real prop types reject a number heading, and a real
// export list has no NotAPart. A fallback module type would accept both.
export const heading: Parameters<typeof root>[0]['heading'] = 42;
export const missing = NotAPart;
