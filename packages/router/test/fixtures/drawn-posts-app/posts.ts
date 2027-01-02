import { files } from '@markless/core';
type Details = { title: string; date: string };
export const posts = files<Details>('./posts');
