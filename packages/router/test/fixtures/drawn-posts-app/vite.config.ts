import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { appMarkdown } from './app-markdown.ts';

export default { plugins: [markless(), router(), appMarkdown()] };
