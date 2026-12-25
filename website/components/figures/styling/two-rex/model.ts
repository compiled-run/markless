// The two owners, what each whistle does, and the sentence the live region speaks after it.
export type Owner = 'ann' | 'bo';

/** The class Markless adds to each file's elements, as the compiler made it for that file. */
export type Scopes = { readonly ann: string; readonly bo: string };

export const OWNERS: Record<Owner, { readonly file: string; readonly name: string; readonly side: string }> = {
	ann: { file: 'ann.tsrx', name: 'Ann', side: 'left' },
	bo: { file: 'bo.tsrx', name: 'Bo', side: 'right' },
};

/** The owner's rule as her file writes it, and as Markless ships it once you have heard it. */
export function ruleOf(owner: Owner, scopes: Scopes, heard: boolean): string {
	return heard ? '.rex.' + scopes[owner] : '.rex';
}

/** The second line on a dog's tag: its added class, once its owner has called it. */
export function tagOf(owner: Owner, scopes: Scopes, heard: boolean): string {
	return heard ? scopes[owner] : '';
}

export function describeCall(owner: Owner, scopes: Scopes, home: boolean): string {
	const { name, side } = OWNERS[owner];
	const other = owner === 'ann' ? OWNERS.bo.name : OWNERS.ann.name;
	if (!home) return `${name} lets her Rex go back to the stick.`;
	return `${name} whistles for Rex. Only her own Rex runs to the ${side} gate and sits; its tag reads rex ${scopes[owner]}, the same class her rule .rex.${scopes[owner]} asks for. ${other}'s Rex stays where it is.`;
}
