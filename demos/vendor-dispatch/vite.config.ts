import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import type { UserConfig } from 'vite';

export default {
	plugins: [markless(), router()],
} satisfies UserConfig;
