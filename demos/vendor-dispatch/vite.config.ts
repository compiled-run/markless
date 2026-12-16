import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { ui } from '@markless/ui/vite';
import reylo from 'reylo/vite';
import type { UserConfig } from 'vite';

export default {
	plugins: [ui(), markless(), router(), reylo()],
} satisfies UserConfig;
