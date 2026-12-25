export type File = { readonly id: string; readonly isPicture: boolean };
export type Turn = {
	readonly id: string;
	readonly notes: readonly string[];
	readonly files: readonly File[];
};

export const TURNS: Turn[] = [
	{
		id: 'a',
		notes: ['first'],
		files: [
			{ id: 'red', isPicture: true },
			{ id: 'plan', isPicture: false },
		],
	},
	{ id: 'b', notes: [], files: [{ id: 'blue', isPicture: true }] },
];
