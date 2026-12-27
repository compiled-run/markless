export async function brew(name: string) {
	return name === 'green' ? { minutes: 2, degrees: 80 } : { minutes: 5, degrees: 100 };
}
