// Stands in for the mapper of @markless/compiler: hands TypeScript each file as it is written.
const ALL_FEATURES = (1 << 20) - 1;
const answer = {
	initialize: () => ({ positionEncoding: 'utf-16', diagnosticSource: 'stand-in' }),
	openProject: () => ({}),
	closeProject: () => null,
	transform: ({ content }) => ({
		text: content,
		extension: '.tsx',
		mappings: [[0, content.length, 0, content.length, 0, ALL_FEATURES]],
	}),
};
let input = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
	input = Buffer.concat([input, chunk]);
	for (let end; (end = input.indexOf('\r\n\r\n')) >= 0;) {
		const length = Number(/Content-Length: *(\d+)/i.exec(input.subarray(0, end).toString())[1]);
		if (input.length < end + 4 + length) return;
		const { id, method, params } = JSON.parse(
			input.subarray(end + 4, end + 4 + length).toString(),
		);
		input = input.subarray(end + 4 + length);
		if (id === undefined) continue;
		const body = Buffer.from(
			JSON.stringify({ jsonrpc: '2.0', id, result: answer[method](params) }),
		);
		process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
		process.stdout.write(body);
	}
});
process.stdin.on('end', () => process.exit(0));
