/** Says which storage() keys a failed render read. Never what they hold: that is the visitor's own text. */
export function savedValueHint(error: unknown, keys: Iterable<string>): string {
	const failure = error instanceof Error ? error.name : 'An error';
	const names = [...keys].map((key) => `storage('${key}')`).join(', ');
	return (
		`[markless] ${failure} came from a render that read values this visitor saved earlier: ${names}. ` +
		'A saved value may not fit the code any more, for example after a release that stores it in another form. ' +
		'Catch the error where the value is read, as around JSON.parse(saved), and use a starting value instead.'
	);
}
