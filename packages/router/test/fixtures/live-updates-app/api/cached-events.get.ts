import { eventStream } from '../server/channels.ts';

export const cache = { maxAge: 60 };

export default function cachedEvents() {
	return eventStream('cached');
}
