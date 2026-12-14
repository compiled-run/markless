import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { PROOF_URL_SCHEME } from '../src/harness/proof-app.ts';

/**
 * A visible text or accessible name, whole, by how it starts (`{ "startsWith": "Groceries" }`, for a text ending in a run's date),
 * or by a part of it (`{ "contains": "1 in cart" }`, for a name inside a control's: iOS names a button from all its content, as the
 * web names a link, where Android keeps each part its own node).
 */
export type LadderText = string | { readonly startsWith: string } | { readonly contains: string };

/** Whether a text a screen shows is the one `text` names. */
export const readsAs = (shown: string, text: LadderText): boolean =>
	typeof text === 'string' ? shown === text : 'startsWith' in text ? shown.startsWith(text.startsWith) : shown.includes(text.contains);

/** `text` as a message names it: in quotes, `"Groceries…"` for a text named by how it starts, `"…1 in cart…"` by a part. */
export const describeText = (text: LadderText): string =>
	typeof text === 'string'
		? JSON.stringify(text)
		: 'startsWith' in text
			? `${JSON.stringify(text.startsWith).slice(0, -1)}…"`
			: `"…${JSON.stringify(text.contains).slice(1, -1)}…"`;

/** One person's action between two looks at the screen. Every target is a visible text or an accessible name. */
export type LadderAction =
	| { readonly tap: LadderText }
	| {
			readonly type: {
				readonly field: string;
				readonly text: string;
				/** Leave the keyboard up afterwards, so the screenshot after the step shows what it covers. */
				readonly keepKeyboard?: true;
				/** Type after what the field holds instead of clearing it first: clearing presses Backspace, which a tag field reads. */
				readonly append?: true;
			};
	  }
	/**
	 * Close the open system sheet the platform's way: `swipe` pulls it down; `back` is Android's back gesture (an edge
	 * swipe). iOS has no back for a sheet, so there `back` is the pull down too.
	 */
	| { readonly dismissSheet: 'swipe' | 'back' }
	/** Pull the open system sheet up to its next resting height. */
	| { readonly swipe: 'up' }
	/**
	 * A drag across the screen from one point to another, each `[x, y]` in percent of the screen; with `until`, repeated
	 * (up to 80 times) until that text or accessible name is on screen.
	 */
	| {
			readonly swipe: {
				readonly from: readonly [number, number];
				readonly to: readonly [number, number];
				readonly until?: string;
			};
	  }
	/** The keyboard's return key in the text field with this accessible name. */
	| { readonly submit: string }
	/** The keyboard's delete key in the text field with this accessible name, its text cursor at the end. */
	| { readonly erase: string }
	/**
	 * The clear control of the focused search field with this accessible name: Chrome's cancel button on the web, the hosts'
	 * clear control (`CLEAR_BUTTON_LABEL`) on the phones.
	 */
	| { readonly clear: string }
	/** Two quick taps on this text or accessible name: the second press's `event.detail` is 2. */
	| { readonly doubleTap: LadderText }
	/** Opens the `<select>` with this accessible name and picks the option with this label from its list. */
	| { readonly choose: { readonly field: string; readonly option: string } }
	/** Scroll until this text is on screen. */
	| { readonly scrollTo: string }
	| {
			readonly relaunch: true;
			readonly permissions?: Readonly<Partial<Record<DevicePermission, 'unset'>>>;
	  }
	| { readonly wait: number }
	/** Answers the system's permission prompt, as a person does. */
	| { readonly answer: 'allow' | 'deny' }
	/**
	 * The device's live value changes. The test builds' devices take it from a `PROOF_LINK` link (a simulator cannot go
	 * offline by itself); the web test fires the browser's own event.
	 */
	| { readonly device: Readonly<Record<'network.online', boolean>> }
	/** Closes the system screen on top of the app (the share sheet) without choosing anything, as a person does. */
	| { readonly dismiss: true }
	/**
	 * In the system Settings screen the app opened, taps these texts in order (each platform words its own screen),
	 * then comes back to the app.
	 */
	| { readonly settings: Readonly<Record<'ios' | 'android', readonly string[]>> }
	/** The platform's own way back: the edge-swipe gesture, or the back button (iOS navigation bar, Android system back). */
	| { readonly back: 'gesture' | 'button' }
	/** The device's light or dark appearance, switched in the system while the app runs (`prefers-color-scheme` on the web). */
	| { readonly appearance: 'light' | 'dark' }
	/** The phone turned upright or on its side while the app runs (the browser's viewport, its width and height swapped). */
	| { readonly orientation: 'portrait' | 'landscape' }
	/** Escape on the web, the back gesture on Android; iOS has none a flow can perform, so the step runs on Android only. */
	| { readonly escape: true }
	/** A press that starts and ends on the topmost overlay element itself, beside what it holds (a modal's backdrop). */
	| { readonly pressBackdrop: true }
	/**
	 * A tap at a point of the screen, `[x, y]` in percent of it, on the element showing `on` there (a box drawn over another, as
	 * a sticky header over the rows scrolled beneath it); the web test checks Chrome's element at that point is inside it.
	 */
	| { readonly tapAt: { readonly point: readonly [number, number]; readonly on: string } }
	/**
	 * A finger pressed on the element showing `on`, dragged toward `direction` and lifted. `scrolls` says the drag runs along
	 * a box that scrolls that way, so the platform takes the touch for the scroll (the web's `pointercancel`); the phones and
	 * the browser find that out for themselves, the reference ladder, which lays nothing out, is told.
	 */
	| {
			readonly drag: {
				readonly on: string;
				readonly direction: 'right' | 'up';
				readonly scrolls?: true;
			};
	  }
	/**
	 * Moves the slider (`<input type="range">`) with this accessible name to its end, as a finger does from its thumb (a
	 * rung starts the slider at its midpoint, where the thumb is); the web presses End or Home on it.
	 */
	| { readonly slide: { readonly field: string; readonly to: 'max' | 'min' } }
	/**
	 * A finger held still on the element showing this text, then lifted: Chrome on Android raises `contextmenu` for it,
	 * Safari on iOS does not, so a rung says what each shows with `visibleOn`.
	 */
	| { readonly longPress: string };

/** Where a phone flow presses the backdrop: above a centred surface, below the status bar. */
export const BACKDROP_POINT = '50%,8%';

/** The accessible name of a search field's clear control: UIKit's for its clear button, which the Android host gives its own. */
export const CLEAR_BUTTON_LABEL = 'Clear text';

/** Permissions a rung sets or clears, by the name Maestro's `launchApp` takes. */
export type DevicePermission = 'location' | 'camera' | 'microphone';

/** The link a phone test build answers by setting a live device value (both shells: `markless-proof://device/<name>?value=<json>`). */
export const deviceLink = (name: string, value: unknown): string =>
	`markless-proof://device/${name}?value=${encodeURIComponent(JSON.stringify(value))}`;

/** The prompt button each answer taps, as Maestro text patterns matching iOS's and Android's own wording. */
export const PERMISSION_BUTTONS = {
	allow: 'Allow While Using App|While using the app|Allow',
	deny: 'Don.t Allow|Don.t allow',
} as const;

/** The most swipes a `swipe` with `until` makes before its step's checks fail it. */
export const SWIPES_UNTIL = 80;

/** What the screen shows after a step's action (or at launch, for the first step). */
export type LadderStep = {
	readonly do?: LadderAction;
	/** Texts or accessible names that are on screen. */
	readonly visible: readonly LadderText[];
	/** Texts or accessible names that are not on screen. */
	readonly absent?: readonly LadderText[];
	/** Texts or accessible names the page holds but that are scrolled out of sight. */
	readonly offScreen?: readonly string[];
	/** Texts the page holds but its styles do not show at this size (`display: none` in this band). */
	readonly hidden?: readonly string[];
	/** Controls, by text or accessible name, that are on screen and cannot be activated. */
	readonly disabled?: readonly string[];
	/** Texts that are on screen in this order, top to bottom. */
	readonly order?: readonly string[];
	/**
	 * Texts on screen in this order, top to bottom, where styles rather than document order put them there (absolute
	 * positions, flex `order`): the browser and the phones check it; the reference runtime, which has no layout, does not.
	 */
	readonly placed?: readonly string[];
	/**
	 * Texts, each also in `visible`, beside a Mac window's buttons: in their band at the window's top and under none of them, as
	 * an app whose app.json asks for `mac.titlebar: "hiddenInset"` lays out. The Mac journey checks it; the phones and the web, which
	 * have no window buttons, check the texts through `visible`.
	 */
	readonly clearOfWindowControls?: readonly string[];
	/** Text fields, by accessible name, and the value each holds. */
	readonly fields?: Readonly<Record<string, string>>;
	/** The screen's title: the system navigation bar's on a phone, `document.title` on the web. */
	readonly title?: string;
	/**
	 * What the web shows instead, where a browser cannot do what a native stack does; `why` says what differs. With
	 * `leaves`, the action leaves the site (a Back with no earlier entry) and the web column stops there.
	 */
	readonly onWeb?: {
		readonly why: string;
		readonly visible?: readonly string[];
		readonly absent?: readonly string[];
		readonly order?: readonly string[];
		readonly leaves?: true;
	};
	/**
	 * Every device call the app has made since launch, in order (`haptics.tap`). Web tests record them from the
	 * browser APIs `@markless/device` calls; phone test builds show them in the label `DEVICE_CALLS_ID`.
	 */
	readonly calls?: readonly string[];
	/**
	 * The system is asking the person for this permission. Phones show the app under the prompt but Maestro reads only
	 * the prompt's window, so on phones the step asserts the prompt and its screenshot shows the rest; the web and the
	 * reference runtime check every expectation.
	 */
	readonly prompt?: DevicePermission;
	/**
	 * A system screen covers the app: the share sheet, or the Settings app. As with `prompt`, phones assert only the
	 * screen, which a test can see but not look into further than its own texts.
	 */
	readonly system?: keyof typeof SYSTEM_SCREENS;
	/** Phones only: whether the page's camera session runs, from the test build's label `CAMERA_STATE_ID`. */
	readonly camera?: 'on' | 'off';
	/** Phones only: whether a recorder holds the microphone, from the test build's label `MICROPHONE_STATE_ID`. */
	readonly microphone?: 'on' | 'off';
	/**
	 * Android only: texts an `<iframe>`'s web view shows from the page it loads. The payload does not hold them, a browser
	 * test reads only the page around the frame, and Maestro's iOS driver did not read into a WKWebView (2026-11-20).
	 */
	readonly embedded?: readonly string[];
	/** Texts on screen on one platform only: a `platform` check shows a different arm on each. */
	readonly visibleOn?: Readonly<Partial<Record<'ios' | 'android' | 'web', readonly string[]>>>;
	/**
	 * The validation message shown for the field a blocked submit focused: on the web the browser's bubble, read as the
	 * focused field's `validationMessage`; on a phone the host's message, on screen.
	 */
	readonly invalid?: string;
	/**
	 * Phones and the reference runtime: how many times the app has started its script engine since launch, from the test
	 * build's label `ENGINE_STARTS_ID`. A page whose handlers are all data never starts one.
	 */
	readonly engineStarts?: number;
};

/** Each system prompt's title, as a Maestro text pattern matching iOS's and Android's wording. */
export const PERMISSION_PROMPTS = {
	location: 'Allow .?Proof.? to (use your|access this device.s) location\\?',
	camera: 'Allow .?Proof.? to (access your camera|take pictures and record video)\\?',
	microphone: 'Allow .?Proof.? to (access your microphone|record audio)\\?',
} as const;

/** Each system screen a rung opens, as a Maestro text pattern matching what iOS and Android show on it. */
export const SYSTEM_SCREENS = {
	share: 'Markless proof|markless\\.dev',
	// iOS 27's simulator opens Settings at its root, not at the app's page.
	settings: 'ALLOW .?PROOF.? TO ACCESS|Allow .?Proof.? to access|App info|Apple Account',
} as const;

/** The test-build label where a phone shell lists the device calls it received; its text is `callsText(calls)`. */
export const DEVICE_CALLS_ID = 'markless-device-calls';
/** The test-build label where a phone shell shows whether a camera session runs: `camera on` or `camera off`. */
export const CAMERA_STATE_ID = 'markless-camera';
/** The test-build label where a phone shell shows whether a recorder holds the microphone: `microphone on` or `off`. */
export const MICROPHONE_STATE_ID = 'markless-microphone';
/** The test-build label where a phone shell shows how many times the app started its script engine: `engine starts: <n>`. */
export const ENGINE_STARTS_ID = 'markless-engine-starts';
export const engineStartsText = (starts: number): string => `engine starts: ${starts}`;
/** Whether a rung's phone steps read the shell's test labels; a shell shows them only then. */
export const readsTestLabels = (rung: LadderRung): boolean =>
	rung.steps.some(
		(step) =>
			step.calls !== undefined ||
			step.camera !== undefined ||
			step.microphone !== undefined ||
			step.engineStarts !== undefined,
	);
/**
 * The port of the test's echo server, which a rung with `server: 'echo'` fetches from (`echo-server.ts`). Fixed, since
 * the rung's App.tsrx names it, and below every OS's ephemeral range (Linux 32768-60999, macOS and Windows 49152-65535),
 * where any outgoing connection on the machine can already hold it.
 */
export const ECHO_SERVER_PORT = 28761;
/**
 * The port an app rung's own web server listens on while the rung runs on phones (`server: 'app'`), so its `api/` routes
 * answer at the origin its app.json names. Fixed and below the ephemeral ranges, as the echo server's.
 */
export const APP_SERVER_PORT = 28762;
/** The port each test server listens on. */
export const SERVER_PORTS = { echo: ECHO_SERVER_PORT, app: APP_SERVER_PORT } as const;
export const callsText = (calls: readonly string[]): string =>
	`calls: ${calls.length === 0 ? 'none' : calls.join(', ')}`;

export type LadderRung = {
	/** A number for the one-screen ladder, `N1`... for the navigation ladder, `D<n>` for the device ladder. */
	readonly rung: number | string;
	readonly name: string;
	/**
	 * Pressed-state checks of a styled page (`--held-check`): while a finger holds the element with this text, the page shows the
	 * interaction state whose `:active` matches `node`, and once the finger lifts, its assignment again.
	 */
	readonly held?: readonly { readonly text: string; readonly node: string }[];
	/** The route pattern App.tsrx is the page for, relative to the app root; the index route when absent. */
	readonly route?: string;
	/** The path the app opens at; `/` when absent. */
	readonly start?: string;
	/** Pages under `pages/` the phones do not build, each refused by name: the app builds without them, and a link to one opens the not-found page. */
	readonly refusedPages?: readonly string[];
	/**
	 * The text of the first element the screens and the browser leave below the first screen. The reference runtime has no
	 * layout, so it raises `visible` only for elements before that one in document order.
	 */
	readonly belowFold?: string;
	/** How the app opens at `start`: a launch argument (the default) or a deep link the system hands the app. */
	readonly open?: 'launch' | 'link';
	/** Where the device says it is, set before launch (Maestro `setLocation`; the web test's geolocation). */
	readonly location?: { readonly latitude: number; readonly longitude: number };
	/** Permissions at the first launch; `unset` leaves the system to ask (Maestro grants every permission otherwise). */
	readonly permissions?: Readonly<Partial<Record<DevicePermission, 'allow' | 'deny' | 'unset'>>>;
	/**
	 * What every file picker answers at once: each file's name, its text saved as UTF-8, and the MIME type the phones derive
	 * from the name's extension (a launch argument on phones, the web test's file chooser), as the system picker is not the
	 * proof's to drive.
	 */
	readonly pick?: ReadonlyArray<{ readonly name: string; readonly text: string; readonly type: string }>;
	/**
	 * The web build, where `@markless/device` is absent: the steps it shows instead (a device action has nothing to
	 * act on there), and texts that must not appear in any file of the built output (removed at build time).
	 */
	readonly web?: {
		readonly steps?: readonly LadderStep[];
		readonly absentFromOutput?: readonly string[];
		/** Console errors the browser logs as part of what the rung proves (a 404 answer it loads), each once per time. */
		readonly consoleErrors?: readonly string[];
	};
	/**
	 * The test runs the echo server (`ECHO_SERVER_PORT`) while the rung runs, on the web and on phones; or, for an app rung,
	 * the app's own web build, whose `api/` routes answer at `APP_SERVER_PORT`.
	 */
	readonly server?: keyof typeof SERVER_PORTS;
	readonly steps: readonly LadderStep[];
};

export const proofsDir = import.meta.dirname;

/** Rungs no phone runs: the compiler refuses the page on purpose (`compiler`), or Dragon refuses its styles (`dragon`). */
export const PHONE_REFUSED_RUNGS: Readonly<Record<string, 'compiler' | 'dragon'>> = {
	'j7-page-refused': 'compiler',
	'y4-sheet-beside-drawer': 'dragon',
	'u102-drawer-swipe': 'dragon',
};

export const rungFolders = (): string[] =>
	readdirSync(proofsDir, { withFileTypes: true })
		.filter(
			(entry) =>
				entry.isDirectory() && /^((\d\d|[dp]\d)[a-z]?|[fjrtuy]\d+)-/.test(entry.name),
		)
		.filter((entry) => !isApp(entry.name))
		.map((entry) => entry.name)
		.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

/** A rung that is an app of several routes (`pages/`) rather than one screen (`App.tsrx`). */
const isApp = (folder: string): boolean => existsSync(join(proofsDir, folder, 'pages'));

/** The navigation ladder: each folder an app (`pages/`) of several routes; a `j<n>`, `r<n>` or `u<n>` rung with `pages/` too. */
export const navRungFolders = (): string[] =>
	readdirSync(proofsDir, { withFileTypes: true })
		.filter(
			(entry) =>
				entry.isDirectory() &&
				(/^n\d+-/.test(entry.name) || (/^[jru]\d+-/.test(entry.name) && isApp(entry.name))),
		)
		.map((entry) => entry.name)
		.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

/** The styles ladder: each folder an app of several pages whose styles reach the phone through Dragon. */
export const styleRungFolders = (): string[] =>
	readdirSync(proofsDir, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && /^s\d+-/.test(entry.name))
		.map((entry) => entry.name)
		.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

/** The styled-sheet ladder: each folder an app whose page opens a system sheet with styled content. */
export const sheetStyleRungFolders = (): string[] =>
	readdirSync(proofsDir, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && /^z\d+-/.test(entry.name))
		.map((entry) => entry.name)
		.sort();

/** Every proof folder the flows are written for: the one-screen ladder, the navigation, styles and styled-sheet ladders. */
export const allRungFolders = (): string[] => [
	...rungFolders(),
	...navRungFolders(),
	...styleRungFolders(),
	...sheetStyleRungFolders(),
];

/** An action that changes only how the screen looks, so no text can witness it; the screenshots after it do. */
export const looksOnly = (action: LadderAction | undefined): boolean =>
	action !== undefined && 'appearance' in action;

export const readRung = (folder: string): LadderRung =>
	JSON.parse(readFileSync(join(proofsDir, folder, 'expected.json'), 'utf8')) as LadderRung;

const escapeSelector = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `text` as a regular expression over a whole label, the way Maestro (with DOT_MATCHES_ALL) reads a selector. */
export const selector = (text: LadderText): string =>
	typeof text === 'string'
		? escapeSelector(text)
		: 'startsWith' in text
			? `^${escapeSelector(text.startsWith)}.*`
			: `.*${escapeSelector(text.contains)}.*`;

const textKey = (text: LadderText): string => JSON.stringify(text);

/**
 * The expectations of `step` that the previous step's screen contradicts. An action step needs at
 * least one, or a look taken before the action lands would pass; a relaunch is the exception, since
 * it ends only once the app is back.
 */
export function changeWitness(previous: LadderStep, step: LadderStep): LadderStep {
	const wasShown = new Set(previous.visible.map(textKey));
	const wasAbsent = new Set(
		[...(previous.absent ?? []), ...(previous.offScreen ?? []), ...(previous.hidden ?? [])].map(
			textKey,
		),
	);
	const order = step.order?.join('\n') !== previous.order?.join('\n') ? step.order : undefined;
	const placed = step.placed?.join('\n') !== previous.placed?.join('\n') ? step.placed : undefined;
	const fields = Object.fromEntries(
		Object.entries(step.fields ?? {}).filter(
			([name, value]) => previous.fields?.[name] !== value,
		),
	);
	const calls =
		step.calls && step.calls.join('\n') !== previous.calls?.join('\n') ? step.calls : undefined;
	return {
		visible: step.visible.filter((text) => wasAbsent.has(textKey(text))),
		absent: (step.absent ?? []).filter((text) => wasShown.has(textKey(text))),
		...((step.hidden ?? []).some((text) => wasShown.has(textKey(text))) && {
			hidden: (step.hidden ?? []).filter((text) => wasShown.has(textKey(text))),
		}),
		...((step.offScreen ?? []).some((text) => wasShown.has(textKey(text))) && {
			offScreen: (step.offScreen ?? []).filter((text) => wasShown.has(textKey(text))),
		}),
		...(order && { order }),
		...(placed && { placed }),
		...(Object.keys(fields).length > 0 && { fields }),
		...(step.title !== undefined && step.title !== previous.title && { title: step.title }),
		...(calls && { calls }),
		...(step.camera && step.camera !== previous.camera && { camera: step.camera }),
		...(step.microphone &&
			step.microphone !== previous.microphone && { microphone: step.microphone }),
		...(step.invalid !== undefined &&
			step.invalid !== previous.invalid && { invalid: step.invalid }),
		...(step.engineStarts !== undefined &&
			step.engineStarts !== previous.engineStarts && { engineStarts: step.engineStarts }),
	};
}

export const witnessCount = (witness: LadderStep): number =>
	witness.visible.length +
	(witness.absent?.length ?? 0) +
	(witness.offScreen?.length ?? 0) +
	(witness.hidden?.length ?? 0) +
	(witness.order ? 1 : 0) +
	(witness.placed ? 1 : 0) +
	Object.keys(witness.fields ?? {}).length +
	(witness.calls ? 1 : 0) +
	(witness.camera ? 1 : 0) +
	(witness.microphone ? 1 : 0) +
	(witness.engineStarts === undefined ? 0 : 1) +
	(witness.title === undefined ? 0 : 1) +
	(witness.invalid !== undefined ? 1 : 0);

const assertions = (step: LadderStep): unknown[] =>
	step.prompt
		? [{ assertVisible: { text: PERMISSION_PROMPTS[step.prompt] } }]
		: step.system
			? [{ assertVisible: { text: SYSTEM_SCREENS[step.system] } }]
			: [
					...screenAssertions(step),
					...platformAssertions(step),
					...(step.embedded
						? [
								{
									runFlow: {
										when: { platform: MAESTRO_PLATFORM.android },
										commands: step.embedded.map((text) => ({
											assertVisible: selector(text),
										})),
									},
								},
							]
						: []),
				];

const MAESTRO_PLATFORM = { ios: 'iOS', android: 'Android' } as const;

const platformAssertions = (step: LadderStep): unknown[] =>
	(['ios', 'android'] as const).flatMap((platform) => {
		const texts = step.visibleOn?.[platform];
		return texts
			? [
					{
						runFlow: {
							when: { platform: MAESTRO_PLATFORM[platform] },
							commands: texts.map((text) => ({ assertVisible: selector(text) })),
						},
					},
				]
			: [];
	});

const screenAssertions = (step: LadderStep): unknown[] => [
	...step.visible.map((text) => ({ assertVisible: selector(text) })),
	...[...(step.absent ?? []), ...(step.offScreen ?? []), ...(step.hidden ?? [])].map((text) => ({
		assertNotVisible: selector(text),
	})),
	...(step.disabled ?? []).map((text) => ({
		assertVisible: { text: selector(text), enabled: false },
	})),
	...[step.order ?? [], step.placed ?? []].flatMap((texts) =>
		texts.slice(1).map((text, index) => ({
			assertVisible: { text: selector(text), below: selector(texts[index]!) },
		})),
	),
	...Object.values(step.fields ?? {}).map((value) => ({ assertVisible: selector(value) })),
	...(step.title === undefined ? [] : [{ assertVisible: selector(step.title) }]),
	...(step.calls
		? [{ assertVisible: { id: DEVICE_CALLS_ID, text: selector(callsText(step.calls)) } }]
		: []),
	...(step.camera
		? [{ assertVisible: { id: CAMERA_STATE_ID, text: `camera ${step.camera}` } }]
		: []),
	...(step.microphone
		? [{ assertVisible: { id: MICROPHONE_STATE_ID, text: `microphone ${step.microphone}` } }]
		: []),
	...(step.invalid !== undefined ? [{ assertVisible: selector(step.invalid) }] : []),
	...(step.engineStarts === undefined
		? []
		: [{ assertVisible: { id: ENGINE_STARTS_ID, text: engineStartsText(step.engineStarts) } }]),
];

/** The back button's label as the flow copied it just before tapping: the title of the page Back goes to. */
const BACK_TITLE = '${maestro.copiedText}';
/** The top entry of iOS's back-button history menu: it carries the back button's label, and it is not the button. */
const backMenuEntry = () => ({ text: BACK_TITLE, id: '(?!BackButton$).*' });

/**
 * Back by the button on iOS. On a loaded simulator iOS can hold the tap past its long-press time, which opens the
 * button's history menu instead of going Back. The menu's top entry is the page Back goes to, so choosing it lands where
 * Back lands. The flow first looks for `destination`, which answers at once after a plain Back, and goes on to the menu
 * only when that page is not on screen. There it taps only an entry with the button's label that is not the button, so
 * it never presses Back a second time.
 */
export const iosBack = (destination: LadderText): unknown[] => [
	onPlatform('iOS', [
		{ evalScript: '${output.backLanded = false}' },
		{ copyTextFrom: { id: 'BackButton' } },
		{ tapOn: { id: 'BackButton' } },
	]),
	{
		runFlow: {
			when: { platform: 'iOS', visible: selector(destination) },
			commands: [{ evalScript: '${output.backLanded = true}' }],
		},
	},
	backMenuChoice(),
];

/** The menu path, a top-level command of its own so Maestro's record says whether it ran: the report counts those steps. */
export const backMenuChoice = () => ({
	runFlow: {
		when: { platform: 'iOS', true: '${output.backLanded !== true}' },
		commands: [{ runFlow: { when: { visible: backMenuEntry() }, commands: [{ tapOn: backMenuEntry() }] } }],
	},
});

const onPlatform = (platform: 'iOS' | 'Android', commands: unknown[]) => ({
	runFlow: { when: { platform }, commands },
});

/** The left-edge swipe both platforms read as Back (iOS's interactive pop, Android's back gesture). */
const EDGE_SWIPE = { swipe: { start: '1%, 50%', end: '85%, 50%', duration: 400 } };

// Inside the sheet at either resting height on both phones. iOS springs a slow pull back, and hands a pull past full height to the content's scroll.
const pullDown = () => ({ swipe: { start: '50%, 56%', end: '50%, 96%', duration: 150 } });
const pullUp = { swipe: { start: '50%, 56%', end: '50%, 20%', duration: 600 } };
// Android's back gesture with gesture navigation (the Pixel 7 AVD's default): a swipe in from the left edge.
const backGesture = { swipe: { start: '1%, 50%', end: '85%, 50%', duration: 300 } };

const actionCommands = (action: LadderAction, step: LadderStep): unknown[] => {
	if ('tap' in action) return [{ tapOn: selector(action.tap) }];
	if ('type' in action)
		return [
			{ tapOn: selector(action.type.field) },
			...(action.type.append ? [] : ['eraseText']),
			{ inputText: action.type.text },
			...(action.type.keepKeyboard ? [] : ['hideKeyboard']),
		];
	if ('submit' in action) return [{ tapOn: selector(action.submit) }, { pressKey: 'Enter' }];
	if ('erase' in action) return [{ tapOn: selector(action.erase) }, { pressKey: 'Backspace' }];
	if ('clear' in action) return [{ tapOn: selector(CLEAR_BUTTON_LABEL) }];
	if ('doubleTap' in action) return [{ doubleTapOn: selector(action.doubleTap) }];
	if ('choose' in action)
		return [
			{ tapOn: selector(action.choose.field) },
			{ tapOn: { text: selector(action.choose.option) } },
		];
	if ('relaunch' in action)
		return [
			'stopApp',
			action.permissions ? { launchApp: { permissions: action.permissions } } : 'launchApp',
		];
	if ('answer' in action) return [{ tapOn: { text: PERMISSION_BUTTONS[action.answer] } }];
	if ('dismiss' in action)
		// iOS 27 shows the share sheet as a card that closes on a tap outside it; Android's closes on Back.
		return [
			{ runFlow: { when: { platform: 'iOS' }, commands: [{ tapOn: { point: '50%,25%' } }] } },
			{ runFlow: { when: { platform: 'Android' }, commands: ['back'] } },
		];
	if ('settings' in action)
		return [
			...(['ios', 'android'] as const).map((platform) => ({
				runFlow: {
					when: { platform: MAESTRO_PLATFORM[platform] },
					commands: action.settings[platform].flatMap((text) => [
						{ scrollUntilVisible: { element: { text: selector(text) } } },
						{ tapOn: selector(text) },
					]),
				},
			})),
			// Back to the app as it was: the Settings app stays open behind it.
			{ launchApp: { stopApp: false } },
		];
	if ('device' in action)
		// iOS confirms a custom-scheme link with "Open in “Proof”?"; Android opens it at once.
		return Object.entries(action.device).flatMap(([name, value]) => [
			{ openLink: deviceLink(name, value) },
			{ tapOn: { text: 'Open', optional: true } },
		]);
	if ('dismissSheet' in action)
		return action.dismissSheet === 'swipe'
			? [pullDown()]
			: [onPlatform('Android', [backGesture]), onPlatform('iOS', [pullDown()])];
	// The screenshot after the step records the height it came to rest at.
	if ('swipe' in action && action.swipe === 'up')
		return [pullUp, { waitForAnimationToEnd: { timeout: 5000 } }];
	if ('scrollTo' in action)
		return [
			{
				scrollUntilVisible: {
					element: { text: selector(action.scrollTo) },
					direction: 'DOWN',
				},
			},
		];
	if ('appearance' in action)
		// iOS cross-fades to the new appearance; the screenshot after the step is its only record.
		return [
			{ setDarkMode: action.appearance === 'dark' ? 'enabled' : 'disabled' },
			{ waitForAnimationToEnd: { timeout: 5000 } },
		];
	if ('orientation' in action)
		return [
			{ setOrientation: action.orientation === 'portrait' ? 'PORTRAIT' : 'LANDSCAPE_LEFT' },
			{ waitForAnimationToEnd: { timeout: 5000 } },
		];
	if ('back' in action)
		return action.back === 'gesture'
			? [EDGE_SWIPE]
			: [
					...(step.visible[0] === undefined
						? [onPlatform('iOS', [{ tapOn: { id: 'BackButton' } }])]
						: iosBack(step.visible[0])),
					onPlatform('Android', [{ pressKey: 'back' }]),
				];
	if ('swipe' in action) {
		const at = ([x, y]: readonly [number, number]) => `${x}%, ${y}%`;
		const swipe = { swipe: { start: at(action.swipe.from), end: at(action.swipe.to) } };
		if (!action.swipe.until) return [swipe];
		return [
			{
				repeat: {
					times: SWIPES_UNTIL,
					while: { notVisible: selector(action.swipe.until) },
					commands: [swipe],
				},
			},
		];
	}
	if ('drag' in action)
		return [
			{
				swipe: {
					from: { text: selector(action.drag.on) },
					direction: action.drag.direction === 'right' ? 'RIGHT' : 'UP',
					duration: 800,
				},
			},
		];
	if ('slide' in action)
		return [
			{
				swipe: {
					from: { text: selector(action.slide.field) },
					direction: action.slide.to === 'max' ? 'RIGHT' : 'LEFT',
					duration: 800,
				},
			},
		];
	if ('longPress' in action) return [{ longPressOn: { text: selector(action.longPress) } }];
	if ('escape' in action) return ['back'];
	if ('pressBackdrop' in action) return [{ tapOn: { point: BACKDROP_POINT } }];
	if ('tapAt' in action)
		return [{ tapOn: { point: `${action.tapAt.point[0]}%,${action.tapAt.point[1]}%` } }];
	return [
		{
			extendedWaitUntil: {
				visible: selector(step.visible[0]!),
				timeout: action.wait + 10_000,
			},
		},
	];
};

/** The Maestro commands of each step in order: step 0 launches the app, every later step is its action then its checks. */
export function flowSteps(
	rung: LadderRung,
	app: { readonly navigationBar?: boolean } = {},
): unknown[][] {
	if (app.navigationBar === false) {
		if (rung.steps.some((step) => step.do && 'back' in step.do && step.do.back === 'button'))
			throw new Error(
				'an app with no navigation bar has no Back button to press; its steps go back with the gesture',
			);
		// The phones show no title bar to read; the web still checks `document.title`.
		rung = { ...rung, steps: rung.steps.map(({ title: _title, ...step }) => step) };
	}
	// iOS's clearState reinstalls the app and launches it before FrontBoard knows it; the runner installs each rung's app fresh.
	const cleared = onPlatform('Android', ['clearState']);
	const options = {
		...((rung.start || rung.pick) && {
			arguments: {
				...(rung.start && { route: rung.start }),
				...(rung.pick && { pick: JSON.stringify(rung.pick) }),
			},
		}),
		...(rung.permissions && { permissions: rung.permissions }),
	};
	const launch =
		rung.open === 'link'
			? [
					cleared,
					'launchApp',
					'stopApp',
					{ openLink: `${PROOF_URL_SCHEME}://app${rung.start ?? '/'}` },
					// iOS asks before an outside caller opens an app by its URL scheme, until the simulator remembers the answer.
					onPlatform('iOS', [{ tapOn: { text: 'Open', optional: true } }]),
				]
			: [
					cleared,
					Object.keys(options).length > 0 ? { launchApp: options } : 'launchApp',
				];
	// A rung that switches the appearance starts in light, whatever the device was left in.
	const appearance = rung.steps.some((step) => looksOnly(step.do))
		? [{ setDarkMode: 'disabled' }]
		: [];
	// A rung that turns the phone starts upright, whatever the device was left in.
	const upright = rung.steps.some((step) => step.do && 'orientation' in step.do)
		? [{ setOrientation: 'PORTRAIT' }]
		: [];
	// The Settings app keeps its place between runs; stopping it makes it open at its root every time.
	const visitsSettings = rung.steps.some((step) => step.do && 'settings' in step.do);
	return rung.steps.map((step, index) => {
		const commands = [
			...(index === 0 && visitsSettings
				? [
						{
							runFlow: {
								when: { platform: 'iOS' },
								commands: [{ stopApp: 'com.apple.Preferences' }],
							},
						},
					]
				: []),
			...(index === 0 && rung.location ? [{ setLocation: rung.location }] : []),
			...(index === 0 ? [...launch, ...appearance, ...upright] : []),
			...(step.do ? actionCommands(step.do, step) : []),
			...(index > 0
				? assertions({
						...changeWitness(rung.steps[index - 1]!, step),
						...(step.prompt && { prompt: step.prompt }),
						...(step.system && { system: step.system }),
					})
				: []),
			...assertions(step),
		];
		return step.do && 'escape' in step.do
			? [{ runFlow: { when: { platform: 'Android' }, commands } }]
			: commands;
	});
}

/** The one Maestro flow for a rung, written from its expected.json so the two never drift. */
export function renderFlow(
	folder: string,
	rung: LadderRung,
	app: { readonly navigationBar?: boolean } = {},
): string {
	return `${stringify({ appId: '${APP_ID}', name: folder })}---\n${stringify(flowSteps(rung, app).flat())}`;
}
