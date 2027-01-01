import { files } from '@markless/core';

export type Show = { city: string };
export const shows = files<Show>('./shows');
