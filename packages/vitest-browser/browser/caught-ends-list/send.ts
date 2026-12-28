export async function send(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 5));
	throw new Error('not sent');
}
