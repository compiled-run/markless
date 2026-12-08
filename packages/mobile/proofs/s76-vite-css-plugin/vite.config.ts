import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import type { Plugin } from 'vite';

// The app's own CSS plugin: the rule hiding `.unprocessed` until it is opened is only in the stylesheet the plugin gives.
const harbourRules = (): Plugin => ({
	name: 'harbour-rules',
	transform(code, id) {
		if (new URL(id, 'file:///').pathname.endsWith('/styles/app.css'))
			return `${code}\n.unprocessed {\n\tdisplay: none;\n}\n`;
	},
});

export default { plugins: [harbourRules(), markless(), router()] };
