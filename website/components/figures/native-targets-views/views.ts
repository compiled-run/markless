// Each element on the game's start screen and the view each phone's host makes for it, from the iOS and Android hosts in packages/mobile.
export interface Layer {
	readonly tag: string;
	readonly ios: string;
	readonly android: string;
	/** Where its label sits, in the phone drawing's units. */
	readonly y: number;
}

export const LAYERS = [
	{ tag: '<main>', ios: 'UIView', android: 'FrameLayout', y: 24 },
	{ tag: '<h1>', ios: 'UILabel', android: 'TextView', y: 136 },
	{ tag: '<iframe>', ios: 'WKWebView', android: 'WebView', y: 300 },
	{ tag: '<input>', ios: 'UITextField', android: 'EditText', y: 446 },
	{ tag: '<button>', ios: 'UIButton', android: 'Button', y: 548 },
] as const satisfies readonly Layer[];
