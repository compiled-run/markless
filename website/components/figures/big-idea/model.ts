// The seat-map figure: one file, three hosts, and what each host shows once the file reaches it.
export const HOSTS = ['browser', 'phone', 'terminal'] as const;
export type Host = (typeof HOSTS)[number];
export const SEATS = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'] as const;
export const TAKEN = ['A3', 'B1'] as const;

export const HOST_NOTE: Record<Host, string> = {
	browser: 'the browser: seatmap.tsrx as a web page',
	phone: 'a phone: the same seats as native buttons, not ready for your apps yet',
	terminal: 'written ahead: the HTML the page arrives with',
};

export function describeHost(host: Host): string {
	if (host === 'terminal') return 'Written ahead: it got the same plan and wrote the HTML the page arrives with.';
	return `The ${host} got the same plan and showed the seat map${host === 'phone' ? ' with native buttons. Phones are not ready for your apps yet.' : '.'}`;
}

export const describeSeat = (host: Host, seat: string) => `Picked seat ${seat} on the ${host}. Only that seat changed.`;
export const ONE_FILE = 'There is one seatmap.tsrx. Change it once, and every place shows the change.';
export const START_SAID = 'One file, seatmap.tsrx, and three places: a browser, a phone and the HTML written ahead. Drag the file onto one, or press.';
