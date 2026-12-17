import { useRequest } from 'nitro/context';

// The visitor's language, read the way a load can read any header: from the request being answered.
export function greeting() {
	const language = useRequest().headers.get('accept-language')?.split(',')[0] ?? 'en';
	return { language, text: language.startsWith('fr') ? 'bonjour' : 'hello' };
}
