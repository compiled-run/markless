import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { ui } from '@markless/ui/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite-plus';

// The T3 Code server this app talks to; the browser reaches its /api and /ws through this origin.
const server = process.env.AGENT_CHAT_SERVER ?? 'http://127.0.0.1:3773';

export default defineConfig({
	plugins: [ui(), markless(), router(), tailwindcss()],
	// T3's client loads at the first press; naming it here prepares its packages at start, or Vite reloads the page and drops that press.
	optimizeDeps: {
		entries: ['lib/*.ts'],
		// Only while Markless is served from source in this repo: an installed copy is prepared by Markless itself.
		include: ['@markless/router > @virtualstate/navigation', '@markless/router > pathe', '@markless/router > ufo'],
	},
	server: {
		proxy: {
			'/api': { target: server },
			'/.well-known/t3': { target: server },
			'/ws': { target: server, ws: true },
		},
	},
});
