// The first deploy to Cloudflare, one press at a time: what the terminal says, what the reader answers, and what the question means. Its words are in scripts/guides/cloudflare-first-deploy.txt.
type Stage = {
	readonly says: readonly string[];
	readonly asks?: string;
	readonly answer?: string;
	readonly press: string;
	readonly means: string;
};

export const FIRST_DEPLOY: readonly Stage[] = [
	{ says: [], press: 'Run it', means: 'Try it here first. Nothing is sent.' },
	{ says: ['Attempting to login via OAuth...', 'Opening a link in your default browser'], press: 'Sign in', means: 'Your browser opens.' },
	{ says: ['Successfully logged in.', 'Uploaded my-app'], asks: 'Would you like to register a workers.dev subdomain now?', answer: 'yes', press: 'Yes', means: 'Your free web address.' },
	{ says: [], asks: 'What would you like your workers.dev subdomain to be?', answer: 'your-name', press: 'your-name', means: 'Any name you like.' },
	{ says: [], asks: 'Creating a workers.dev subdomain for your account at https://your-name.workers.dev. Ok to proceed?', answer: 'yes', press: 'Yes', means: 'This is how it will look.' },
	{ says: ['Deployed my-app triggers'], press: 'Run it again', means: "You're live! That's your link." },
];

export const FIRST_LINK = 'https://my-app.your-name.workers.dev';
