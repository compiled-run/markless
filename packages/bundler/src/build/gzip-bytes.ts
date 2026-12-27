/** How many bytes a text takes when served with gzip. */
export async function gzipBytes(text: string): Promise<number> {
	let bytes = 0;
	const chunks = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
	for await (const chunk of chunks) bytes += chunk.length;
	return bytes;
}
