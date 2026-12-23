let running = 0;

export function loading() {
	return running > 0;
}

export async function track<T>(load: Promise<T>) {
	running++;
	try {
		return await load;
	} finally {
		running--;
	}
}
