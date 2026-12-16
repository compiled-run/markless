import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { ui } from '@markless/ui/vite';
import { defineConfig } from 'vite-plus';

export default defineConfig({
	plugins: [ui(), markless(), router()],
});
