import { warmer } from '../server/forecast.ts';

export default async function report() {
	await warmer();
	return new Response(null, { status: 204 });
}
