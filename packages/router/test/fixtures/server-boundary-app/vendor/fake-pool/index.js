export function createPool(url) {
	let socket;
	return {
		url,
		open() {
			const { connect } = globalThis.process.getBuiltinModule('node:net');
			socket = connect(Number(new URL(url).port) || 5432);
			return socket;
		},
		close() {
			socket?.destroy();
		},
	};
}
