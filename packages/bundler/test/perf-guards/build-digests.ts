import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { relative, resolve } from 'pathe';

/** A sha256 per file of a Nitro build's output, less what Nitro stamps from the clock and the file system. */
export async function buildDigests(output: string): Promise<Map<string, string>> {
	const digests = new Map<string, string>();
	for (const file of (await readdir(output, { recursive: true, withFileTypes: true }))
		.filter((entry) => entry.isFile())
		.map((entry) => relative(output, resolve(entry.parentPath, entry.name)))
		// Nitro stamps the build time into its descriptor.
		.filter((file) => file !== 'nitro.json')
		.sort()) {
		const bytes = await readFile(resolve(output, file));
		digests.set(
			file,
			createHash('sha256')
				.update(file === 'server/index.mjs' ? withoutNitroAssetTable(bytes.toString()) : bytes)
				.digest('hex'),
		);
	}
	return digests;
}

export function differingFiles(first: Map<string, string>, second: Map<string, string>): string[] {
	return [...new Set([...first.keys(), ...second.keys()])].filter(
		(file) => first.get(file) !== second.get(file),
	);
}

// Nitro lists the public files it serves with their mtimes, in filesystem order; the files themselves are compared above.
// Rolldown names each module in a comment above it, so the table ends where the next module's comment starts.
function withoutNitroAssetTable(code: string): string {
	const table = /^\/\/ #nitro\/virtual\/public-assets-data\n[\s\S]*?(?=^\/\/ \S+\n)/m;
	if (!table.test(code)) throw new Error("Nitro's table of public files was not found in server/index.mjs.");
	return code.replace(table, '');
}
