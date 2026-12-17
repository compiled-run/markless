// Usage: node scripts/source-reach/newly-shipped.ts <base source-reach.json> <head source-reach.json> [--json] [--only-needs-server]
// Prints each app file that only server code reached at base and browser code reaches at head, with its import chain from a page.
import { readFileSync } from 'node:fs';
import {
	type NewlyShipped,
	type SourceReach,
	newlyShipped,
} from '../../packages/bundler/src/build/source-reach.ts';

function describe(notice: NewlyShipped): string {
	const before = [
		notice.before.api.length > 0 ? `API routes ${notice.before.api.join(', ')}` : '',
		notice.before.render.length > 0
			? `the server render of ${notice.before.render.join(', ')}`
			: '',
	].filter(Boolean);
	return [
		`${notice.file} now reaches the browser; before, only ${before.join(' and ')} ran it.`,
		...notice.chain.map((step, index) => `  ${index === 0 ? '' : '-> '}${step}`),
	].join('\n');
}

const args = process.argv.slice(2);
const files = args.filter((arg) => !arg.startsWith('--'));
if (files.length !== 2) {
	console.error(
		'Usage: node scripts/source-reach/newly-shipped.ts <base.json> <head.json> [--json] [--only-needs-server]',
	);
	process.exit(2);
}
const [base, head] = files.map((file) => JSON.parse(readFileSync(file!, 'utf8')) as SourceReach);
const notices = newlyShipped(base!, head!, {
	onlyNeedsServer: args.includes('--only-needs-server'),
});
if (args.includes('--json')) console.log(JSON.stringify(notices, null, '\t'));
else if (notices.length > 0) console.log(notices.map(describe).join('\n\n'));
