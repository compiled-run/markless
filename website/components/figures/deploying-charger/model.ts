// The charging counter: the three hosts, where their sockets sit in the 720-unit frame, and the sentence spoken after each plug.
export type Host = 'node' | 'vercel' | 'cloudflare';

export const HOSTS: readonly Host[] = ['node', 'vercel', 'cloudflare'];
export const LABEL: Record<Host, string> = { node: 'Node', vercel: 'Vercel', cloudflare: 'Cloudflare' };
/** What NITRO_PRESET is set to for each host; Node is the default and needs none. */
export const PRESET: Record<Host, string> = { node: 'node-server', vercel: 'vercel', cloudflare: 'cloudflare-module' };
export const SOCKET_X: Record<Host, number> = { node: 150, vercel: 360, cloudflare: 570 };
const REACH = 110;

/** The socket a dock held at frame x would go into, or null when it is not over one. */
export function socketAt(x: number): Host | null {
	const nearest = HOSTS.reduce((best, host) => (Math.abs(SOCKET_X[host] - x) < Math.abs(SOCKET_X[best] - x) ? host : best));
	return Math.abs(SOCKET_X[nearest] - x) < REACH ? nearest : null;
}

export const within = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), high);

export const nextHost = (host: Host, by: number): Host => HOSTS[(HOSTS.indexOf(host) + by + HOSTS.length) % HOSTS.length] ?? host;

export function said(host: Host): string {
	const build = host === 'node' ? 'the default build, no preset' : `built with NITRO_PRESET=${PRESET[host]}`;
	return `Plugged into ${LABEL[host]}: ${build}. Only the prongs changed, and the phone shows the same page.`;
}
