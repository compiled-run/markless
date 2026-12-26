import { CLAUDE, GROK, OPENAI, PERPLEXITY } from './order-marks.ts';

export const PROMPT =
	'Help me build my first app with Markless (markless.dev). Read https://markless.dev/llms.txt first, then walk me through it.';
export const ASK = encodeURIComponent(PROMPT);
export const COMMAND = 'npm create markless@latest';

export const LINKS = [
	{ name: 'Claude', url: 'https://claude.ai/new?q=', mark: CLAUDE },
	{ name: 'ChatGPT', url: 'https://chatgpt.com/?hints=search&q=', mark: OPENAI },
	{ name: 'Grok', url: 'https://grok.com/?q=', mark: GROK },
	{ name: 'Perplexity', url: 'https://www.perplexity.ai/search?q=', mark: PERPLEXITY },
];
