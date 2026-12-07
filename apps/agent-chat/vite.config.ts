import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite-plus';

// The T3 Code server this app talks to; the browser reaches its /api and /ws through this origin.
const server = process.env.AGENT_CHAT_SERVER ?? 'http://127.0.0.1:3773';

export default defineConfig({
	plugins: [markless(), router(), tailwindcss()],
	server: {
		proxy: {
			'/api': { target: server },
			'/.well-known/t3': { target: server },
			'/ws': { target: server, ws: true },
		},
	},
});
