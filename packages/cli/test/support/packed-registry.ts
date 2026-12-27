import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename } from 'pathe';

const UPSTREAM = 'https://registry.npmjs.org';

export interface PackedPackage {
	readonly name: string;
	readonly version: string;
	/** The package.json inside the tarball, which is what a registry would publish. */
	readonly manifest: Record<string, unknown>;
	readonly tarball: string;
}

/** An npm registry that serves the packed packages and sends every other request to npmjs.org. */
export async function servePackedRegistry(
	packages: readonly PackedPackage[],
	// Old enough for a package manager that holds back fresh releases.
	releasedAt = '2020-01-01T00:00:00.000Z',
): Promise<{ readonly url: string; close(): Promise<void> }> {
	const documents = new Map<string, (origin: string) => string>();
	const tarballs = new Map<string, string>();
	for (const entry of packages) {
		const bytes = await readFile(entry.tarball);
		const file = `/-/packed/${basename(entry.tarball)}`;
		tarballs.set(file, entry.tarball);
		documents.set(entry.name, (origin) =>
			JSON.stringify({
				name: entry.name,
				'dist-tags': { latest: entry.version },
				time: { [entry.version]: releasedAt },
				versions: {
					[entry.version]: {
						...entry.manifest,
						dist: {
							tarball: `${origin}${file}`,
							shasum: createHash('sha1').update(bytes).digest('hex'),
							integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
						},
					},
				},
			}),
		);
	}

	const server = createServer((request, response) => {
		const url = request.url ?? '/';
		const path = decodeURIComponent(url.split('?')[0]!);
		const document = documents.get(path.slice(1));
		const tarball = tarballs.get(path);
		if (document) {
			response.writeHead(200, {
				'content-type': 'application/json',
				'cache-control': 'no-store',
			});
			response.end(document(`http://${request.headers.host}`));
		} else if (tarball) {
			response.writeHead(200, { 'content-type': 'application/octet-stream' });
			createReadStream(tarball).pipe(response);
		} else {
			response.writeHead(307, { location: `${UPSTREAM}${url}` });
			response.end();
		}
	});
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	return {
		url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
		close: () =>
			new Promise((done) => {
				server.close(() => done());
				server.closeAllConnections();
			}),
	};
}
