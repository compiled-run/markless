import { flipFlag } from '../server/flag.ts';

export default function flip() {
	flipFlag();
	return new Response(null, { status: 204 });
}
