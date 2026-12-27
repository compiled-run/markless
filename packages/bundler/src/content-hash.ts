type Hashed = string | Uint8Array;

const digestOf = async (data: Hashed): Promise<Uint8Array> =>
	new Uint8Array(
		await crypto.subtle.digest(
			'SHA-256',
			(typeof data === 'string' ? new TextEncoder().encode(data) : data) as BufferSource,
		),
	);

export async function sha256Hex(data: Hashed): Promise<string> {
	return Array.from(await digestOf(data), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** A subresource integrity value for the bytes. */
export async function integrityOf(bytes: Uint8Array): Promise<string> {
	return `sha256-${base64Of(await digestOf(bytes))}`;
}

export function base64Of(bytes: Uint8Array): string {
	return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}
