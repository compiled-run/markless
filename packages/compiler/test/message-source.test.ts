import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// An EventSource or WebSocket the author constructs is wrapped, so what its listeners write refreshes quietly, like a poll.

async function symbolSources(source: string) {
	const result = await compileTsrxModule({ filename: 'src/Live.tsui', source, symbols: [] });
	expect(result.symbolModules.diagnostics).toEqual([]);
	return result.symbolModules.modules
		.filter((module) => module.kind === 'event-handler' || module.kind === 'behavior')
		.map((module) => module.source);
}

const IMPORT = 'import { marklessMessageSource } from "@markless/web/fns/message-source";';

test('an attach, a handler and a global-qualified constructor each wrap the new source, and other constructors do not', async () => {
	const sources = await symbolSources(`
import { state } from '@markless/core';

export function Live() @{
	let seen = state(0);
	<div>
		<p attach={() => { const feed = new EventSource('/api/feed'); feed.onmessage = () => (seen = seen + 1); return () => feed.close(); }}>{seen}</p>
		<button onClick={() => { const socket = new WebSocket('wss://jobs.example/feed'); socket.onmessage = () => (seen = seen + 2); }}>socket</button>
		<button onClick={() => { const feed = new window.EventSource('/api/feed'); feed.onmessage = () => (seen = seen + 3); }}>global</button>
		<button onClick={() => { const later = new Date(); seen = later.getTime() + 4; }}>date</button>
	</div>
}
`);
	const holding = (text: string) => sources.find((source) => source.includes(text))!;
	expect(holding('+ 1')).toContain(`marklessMessageSource(context, new EventSource('/api/feed'))`);
	expect(holding('+ 2')).toContain(`marklessMessageSource(context, new WebSocket('wss://jobs.example/feed'))`);
	expect(holding('+ 3')).toContain(`marklessMessageSource(context, new window.EventSource('/api/feed'))`);
	for (const text of ['+ 1', '+ 2', '+ 3']) expect(holding(text)).toContain(IMPORT);
	expect(holding('+ 4')).not.toContain('marklessMessageSource');
});

test('a module that declares its own EventSource keeps every construction as written', async () => {
	const sources = await symbolSources(`
import { state } from '@markless/core';

class EventSource {
	constructor(readonly url: string) {}
	onmessage: (() => void) | null = null;
}

export function Live() @{
	let seen = state(0);
	<button onClick={() => { const feed = new EventSource('/api/feed'); feed.onmessage = () => (seen = seen + 1); }}>{seen}</button>
}
`);
	expect(sources.join('\n')).not.toContain('marklessMessageSource');
});
