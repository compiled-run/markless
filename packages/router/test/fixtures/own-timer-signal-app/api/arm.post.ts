import { arm } from '#clock';

// Asks the app's own clock to run the tick route a moment from now.
export default async function armClock() {
	await arm(300);
	return Response.json({ armed: true });
}
