// The words on each host's sign-up page and where they sit on it, in the real page's pixels; the words a person last read there are in scripts/guides/<host>-sign-up.txt.
interface Words {
	readonly says: string;
	/** From the form's left edge, or from the window's right edge for the words at the top. */
	readonly x: number;
	/** The middle of the line. */
	readonly y: number;
	readonly look?: 'title' | 'quiet' | 'link' | 'send' | 'tiny';
	readonly from?: 'right';
}

export const SIGN_UPS = {
	cloudflare: [
		{ says: 'English', x: 207, y: 38, from: 'right' },
		{ says: 'Support', x: 104, y: 38, from: 'right' },
		{ says: 'Build, protect, and connect with', x: 0, y: 83, look: 'title' },
		{ says: 'Cloudflare', x: 0, y: 120, look: 'title' },
		{ says: 'Continue with Google', x: 158, y: 188 },
		{ says: 'Continue with Apple', x: 162, y: 244 },
		{ says: 'Continue with GitHub', x: 158, y: 300 },
		{ says: 'Email', x: 0, y: 367 },
		{ says: 'Password', x: 0, y: 448 },
		{ says: 'Save email and login method on this device', x: 26, y: 559 },
		{ says: 'Let us know you are human', x: 0, y: 594, look: 'quiet' },
		{ says: 'Verify you are human', x: 52, y: 645 },
		{ says: 'CLOUDFLARE', x: 361, y: 652, look: 'tiny' },
		{ says: "By continuing, I agree to Cloudflare's terms,", x: 0, y: 717 },
		{ says: 'privacy policy, and cookie policy.', x: 0, y: 740 },
		{ says: 'Sign up', x: 194, y: 783, look: 'send' },
		{ says: 'Already have an account?', x: 84, y: 836, look: 'quiet' },
		{ says: 'Log in', x: 322, y: 836 },
	],
} as const satisfies Record<string, readonly Words[]>;
