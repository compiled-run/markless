// Answers after a delay longer than any click takes to reach the server, and says where it ran.
export async function slow(tag: string): Promise<{ text: string; side: string }> {
	const side = typeof window === 'undefined' ? 'server' : 'browser';
	console.log(`slow() ${side} ${tag}`);
	const gate = side === 'server' ? process.env.SLOW_GATE : undefined;
	// With a gate the test says when the data is ready.
	if (gate) await fetch(gate);
	else await new Promise((resolve) => setTimeout(resolve, 600));
	return { text: `loaded ${tag}`, side };
}

// Answers long after the navigation deadline, so the page swaps in showing its @pending arm first.
export async function late(): Promise<{ text: string }> {
	await new Promise((resolve) => setTimeout(resolve, 1500));
	return { text: 'late answer' };
}

// Answers well inside the navigation deadline.
export async function quick(tag: string): Promise<{ text: string }> {
	await new Promise((resolve) => setTimeout(resolve, 60));
	return { text: `quick ${tag}` };
}
