import { withoutTrailingSlash } from 'ufo';
import { stringify } from 'yaml';

export function describe(path: string, counts: Record<string, number>): string {
	return `${withoutTrailingSlash(path)} ${stringify(counts).trim()}`;
}
