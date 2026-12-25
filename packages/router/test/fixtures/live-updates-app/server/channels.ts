type Channel = { count: number; reads: number; opened: number; cancels: number; listeners: Set<(count: number) => void> };

const channels = ((globalThis as { liveUpdateChannels?: Map<string, Channel> }).liveUpdateChannels ??= new Map());

function channel(name: string): Channel {
	let found = channels.get(name);
	if (!found) channels.set(name, (found = { count: 0, reads: 0, opened: 0, cancels: 0, listeners: new Set() }));
	return found;
}

export function read(name: string) {
	const found = channel(name);
	found.reads += 1;
	return { count: found.count };
}

export function bump(name: string) {
	const found = channel(name);
	found.count += 1;
	for (const listener of found.listeners) listener(found.count);
	return { count: found.count };
}

export function stats(name: string) {
	const { count, reads, opened, cancels, listeners } = channel(name);
	return { count, reads, opened, cancels, listening: listeners.size };
}

export function eventStream(name: string): Response {
	const found = channel(name);
	const encoder = new TextEncoder();
	let listener: ((count: number) => void) | undefined;
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			found.opened += 1;
			listener = (count) => controller.enqueue(encoder.encode(`data: ${count}\n\n`));
			found.listeners.add(listener);
			controller.enqueue(encoder.encode(': open\n\n'));
		},
		cancel() {
			found.cancels += 1;
			if (listener) found.listeners.delete(listener);
		},
	});
	return new Response(body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' } });
}
