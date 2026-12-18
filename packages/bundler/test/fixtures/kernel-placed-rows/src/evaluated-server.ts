import { renderToStream } from '../../../../../web/src/render-to-stream.ts';
import Page from './evaluated-page.tsrx';

export { Page as default };

// Streamed as a host would on a slow database: the answers come after the first send, so the shell goes first, then the arms.
export async function render() {
	const stream = await renderToStream(Page, { clock: { wait: async () => {} } });
	let html = stream.shell;
	for await (const chunk of stream.appends()) html += chunk;
	return html;
}
