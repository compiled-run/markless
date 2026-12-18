import { holdServerLoads } from '../../../../../vitest-browser/browser/composition-grid/grid-server.ts';

export default function hold(): Response {
	holdServerLoads();
	return new Response(null, { status: 204 });
}
