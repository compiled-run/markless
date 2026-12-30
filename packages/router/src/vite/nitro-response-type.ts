const PLUGIN_ID = '#markless-router/response-type';

interface ResponseTypeNitro {
	readonly options: {
		readonly preset?: string;
		readonly exportConditions?: readonly string[];
		readonly virtual: Record<string, string>;
		readonly plugins: string[];
	};
}

/**
 * The `Response` standard gives a body made from text, form fields or a typed `Blob` its content type. On every host the
 * answer an endpoint returns carries that type in its headers, whichever `Response` class the host's server uses.
 */
export function responseTypeModule() {
	return {
		name: 'markless-router:response-type',
		setup({ options }: ResponseTypeNitro) {
			// A file written at build time gets its type from its name, as `feed.xml` does.
			if (options.preset === 'nitro-prerender') return;
			options.virtual[PLUGIN_ID] = options.exportConditions?.includes('bun')
				? bunResponseSource
				: responseTypeSource;
			options.plugins.push(PLUGIN_ID);
		},
	};
}

// Nitro's Response for Node hosts leaves the body's type out of `headers` until its body is asked for.
const responseTypeSource = `export default function responseType(nitroApp) {
	const { fetch } = nitroApp;
	nitroApp.fetch = async (request) => {
		const response = await fetch(request);
		if (!response.headers.has('content-type')) void response.body;
		return response;
	};
}
`;

// Bun keeps the type of a text body out of `headers`, so a copy with more headers loses it.
const bunResponseSource = `const NativeResponse = globalThis.Response;
class TextTypedResponse extends NativeResponse {
	constructor(body, init) {
		super(body, init);
		if (typeof body === 'string' && !this.headers.has('content-type'))
			this.headers.set('content-type', 'text/plain;charset=UTF-8');
	}
	static [Symbol.hasInstance](value) {
		if (this === TextTypedResponse) return value instanceof NativeResponse;
		return Function.prototype[Symbol.hasInstance].call(this, value);
	}
}
export default function responseType() {
	globalThis.Response = TextTypedResponse;
}
`;
