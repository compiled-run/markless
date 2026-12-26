// Every designed take there is: loaded only for a take no docs page picked, as the sound rounds and `?fx=` play.
import type { SoundTake } from '../sounds/sheet.ts';
import fx from './fx-takes.json' with { type: 'json' };

type Designed = {
	readonly event: string;
	readonly takes: readonly { readonly take: string; readonly buttonSound?: string; readonly variations: readonly { readonly file: string }[] }[];
};
const events: readonly Designed[] = fx.events;

/** The named takes of one designed event, with their recordings. */
export function takesOf(event: string, takes: readonly string[]): SoundTake[] {
	return (events.find((each) => each.event === event)?.takes ?? [])
		.filter(({ take }) => takes.includes(take))
		.map(({ take, buttonSound, variations }) => ({ take, buttonSound, files: variations.map(({ file }) => file) }));
}
