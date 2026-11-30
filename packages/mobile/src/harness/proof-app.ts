import type { NativeAppPayload, NativeViewPayload } from '@markless/serializer';

/** The one app id both shells install under, so one flow.yaml (`appId: ${APP_ID}`) runs on iOS and Android. */
export const PROOF_APP_ID = 'dev.markless.proof';

/** The Maestro env variable a rung's flow names its app by. */
export const PROOF_APP_ID_VARIABLE = 'APP_ID';

export const PROOF_APP_NAME = 'Proof';

/** The URL scheme both shells register, so a flow can open the app at a deep link (`markless-proof://app/orders/42`). */
export const PROOF_URL_SCHEME = 'markless-proof';

/** Where both shells read the build's bytes: inside the iOS bundle, inside the APK's assets. */
export const PROOF_PAYLOAD_PATH = 'markless/payload.json';
export const PROOF_STYLE_PATH = 'markless/style.json';
/** An app's per-route style files, which the index at PROOF_STYLE_PATH names; a phone reads one when it opens the route. */
export const PROOF_STYLE_ROUTES_FOLDER = 'markless/styles';
/** The packaged images' manifest: each `<img src>` the app shows, its file and its natural size. */
export const PROOF_IMAGES_PATH = 'markless/images.json';
/** Where the packaged images' files are, each named by its SHA-256 and format. */
export const PROOF_IMAGES_FOLDER = 'markless-images';
export const PROOF_FONTS_FOLDER = 'markless-fonts';
/** Present only in a build whose flow reads the shell's test labels (device calls, camera, microphone, engine starts). */
export const PROOF_TEST_LABELS_PATH = 'markless/test-labels';

export const ANDROID_SHELL_ACTIVITY = 'dev.markless.proof.ShellActivity';

export type ProofPlatform = 'ios' | 'android';
export const PROOF_PLATFORMS: ReadonlyArray<ProofPlatform> = ['ios', 'android'];

/** The link scheme both shells answer: `markless-proof://device/<live value>?value=<json>` sets a test build's device value. */
export const PROOF_LINK_SCHEME = PROOF_URL_SCHEME;

type StyleTarget = { readonly planRepeats?: ReadonlyArray<unknown>; readonly routes?: ReadonlyArray<Record<string, unknown>> };

/** One phone's style target as its shell carries it, each route read from the file the index names for it. */
export function shippedStyle(assets: ReadonlyMap<string, Uint8Array>): StyleTarget | undefined {
	const read = (path: string): Record<string, unknown> => {
		const bytes = assets.get(path);
		if (bytes === undefined) throw new Error(`the style index names ${path}, which the app does not carry`);
		return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
	};
	if (!assets.has(PROOF_STYLE_PATH)) return undefined;
	const style = read(PROOF_STYLE_PATH) as { readonly targets?: Readonly<Record<string, StyleTarget>> };
	const target = Object.values(style.targets ?? {})[0];
	if (target?.routes === undefined) return target;
	return { ...target, routes: target.routes.map((route) => (typeof route['file'] === 'string' ? read(route['file']) : route)) };
}

/**
 * Whether the app's styles lay text out on the phone: a list's rows, or a page text that follows state, which the plan lays
 * out around its current string. Either needs Dragon's HarfBuzz shim in the APK.
 */
export function stylesShapeText(assets: ReadonlyMap<string, Uint8Array>): boolean {
	if (!assets.has(PROOF_STYLE_PATH)) return false;
	const android = shippedStyle(assets);
	if ([android, ...(android?.routes ?? [])].some((page) => ((page?.['planRepeats'] as ReadonlyArray<unknown> | undefined) ?? []).length > 0)) return true;
	const payload = assets.get(PROOF_PAYLOAD_PATH);
	if (!payload) return false;
	const read = JSON.parse(new TextDecoder().decode(payload)) as NativeViewPayload | NativeAppPayload;
	const pages = 'routes' in read ? read.routes.map((route) => route.page) : [read];
	return pages.some((page) =>
		page.nodes.some((node) => node.kind === 'text' && !node.row && node.parts.some((part) => !('text' in part))),
	);
}
