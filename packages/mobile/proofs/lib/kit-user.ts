import * as Kit from './kit.ts';

export const cheer = (word: string): string => Kit.twice(Kit.shout(word));
