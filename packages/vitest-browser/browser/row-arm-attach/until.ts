// Resolves once `read()` answers `expected`, re-checked on every DOM change; only the test's own timeout bounds it.
export function until<T>(read: () => T, expected: T): Promise<void> {
	return new Promise((resolve) => {
		const check = (): boolean => {
			let value: T | undefined;
			try {
				value = read();
			} catch {
				return false;
			}
			if (value !== expected) return false;
			observer.disconnect();
			resolve();
			return true;
		};
		const observer = new MutationObserver(() => void check());
		observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
		check();
	});
}
