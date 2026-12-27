export async function loadOrders(what: string, wait = 0): Promise<string> {
	if (wait) await new Promise((done) => setTimeout(done, wait));
	throw new Error(`The orders are gone (${what}).`);
}
