import { tick } from '../ticks.ts';

// The app's own timed work: an ordinary write.
export default function runTick() {
	return Response.json({ ticks: tick() });
}
