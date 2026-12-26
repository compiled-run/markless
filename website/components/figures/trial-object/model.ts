// The object figures' values: one person, one view state per figure, the press that changes one field, and what the live region says.
export const START_PERSON = { name: 'Jack', age: 24 } as const;
export const NAMES = ['Jack', 'Ada', 'Grace'] as const;
/** The stamped form keeps this many struck-out ages beside the newest one. */
export const TRAIL = 2;
/** The alias cards: the same person under his real name and the name he uses undercover. */
export const ALIAS_PERSON = { name: 'Lalo', age: 41 } as const;
export const ALIASES = ['Lalo', 'Jorge de Guzman'] as const;
export type Variant = 'reink' | 'rename' | 'compare' | 'stamp' | 'alias' | 'alias-two';
export const isAlias = (variant: Variant) => variant === 'alias' || variant === 'alias-two';
/** How long one press plays, in milliseconds; a press sooner than this after the last accepted one is ignored. */
export const DURATION: Record<Variant, number> = { reink: 900, rename: 900, compare: 900, stamp: 1000, alias: 900, 'alias-two': 900 };
export const gapOf = (variant: Variant) => DURATION[variant] + 40;

export type Field = 'age' | 'name';
export type Beat = 'rest' | 'odd' | 'even';

/** The person shown, the earlier values still drawn crossed out, which field the last press changed, the beat that restarts its motion, and when it started. */
export interface View {
	readonly name: string;
	readonly age: number;
	/** Earlier ages, oldest first, at most TRAIL; the card figures draw only the last one. */
	readonly pastAges: readonly number[];
	/** The name before the last rename, or '' before any. */
	readonly pastName: string;
	readonly field: Field | 'none';
	readonly beat: Beat;
	readonly at: number;
}

export const START: View = { name: START_PERSON.name, age: START_PERSON.age, pastAges: [], pastName: '', field: 'none', beat: 'rest', at: -1e9 };

export const ALIAS_START: View = { ...START, name: ALIAS_PERSON.name, age: ALIAS_PERSON.age };
/** The joke-shop glasses and moustache are on exactly when the card shows the undercover name. */
export const disguised = (view: View) => view.name !== ALIAS_PERSON.name;
export const startOf = (variant: Variant) => (isAlias(variant) ? ALIAS_START : START);

export const nextName = (name: string, names: readonly string[] = NAMES) => names[(names.indexOf(name) + 1) % names.length]!;
const flip = (beat: Beat): Beat => (beat === 'odd' ? 'even' : 'odd');

/** Birthday adds one to the age; rename moves to the next name in `names`. The other field is carried over untouched. A press while the last one is still playing changes nothing. */
export function press(view: View, field: Field, now: number, gap: number, names: readonly string[] = NAMES): View {
	if (now - view.at < gap) return view;
	const moved = { beat: flip(view.beat), at: now, field };
	if (field === 'age') return { ...view, ...moved, age: view.age + 1, pastAges: [...view.pastAges, view.age].slice(-TRAIL) };
	return { ...view, ...moved, name: nextName(view.name, names), pastName: view.name };
}

/** The struck-out age a card shows, or '' before any birthday. */
export const crossedAge = (view: View) => (view.pastAges.length === 0 ? '' : String(view.pastAges[view.pastAges.length - 1]));

/** The stamped form's trail, positional: two struck slots then the newest; a slot with nothing yet is ''. */
export const trailSlots = (view: View) => {
	const past = view.pastAges.map(String);
	return { first: past.length === TRAIL ? past[0]! : '', second: past.length > 0 ? past[past.length - 1]! : '' };
};

/** The age that slid off the start of the trail on the last press, or '' when nothing dropped. */
export const droppedAge = (view: View) => (view.field === 'age' && view.age - START_PERSON.age > TRAIL ? String(view.age - TRAIL - 1) : '');

export function describe(view: View, variant: Variant): string {
	if (view.field === 'none') return `Reset. The name is ${view.name} and the age is ${view.age}.`;
	if (variant === 'compare') return `Age is now ${view.age}. The left card wrote both lines again; the right card wrote only the age.`;
	if (isAlias(variant) && view.field === 'name')
		return disguised(view) ? `Name is now ${view.name}, and the glasses and moustache are on. The face and the age were not touched.` : `Name is now ${view.name}, and the disguise is off. The face and the age were not touched.`;
	if (view.field === 'age') return `Age is now ${view.age}. The name was not touched.`;
	return `Name is now ${view.name}. The age was not touched.`;
}
