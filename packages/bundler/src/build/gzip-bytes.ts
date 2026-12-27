/** How many bytes a text or a file takes when served with gzip. */
export async function gzipBytes(data: string | Uint8Array): Promise<number> {
	let bytes = 0;
	const chunks = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'));
	for await (const chunk of chunks) bytes += chunk.length;
	return bytes;
}
