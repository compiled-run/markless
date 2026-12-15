const checksOut = new Set<string>();

export async function trackCheck<Value>(name: string, check: Promise<Value>): Promise<Value> {
	checksOut.add(name);
	try {
		return await check;
	} finally {
		checksOut.delete(name);
	}
}

export function isCheckOut(name: string): boolean {
	return checksOut.has(name);
}
