export type Reply = {
	words: string;
	face: number;
};

type Line = Reply & { you: string };

// Faces: 0 glad, 1 tired, 2 cross, 3 asleep.
const talk: Line[] = [
	{
		you: 'Fort to base. Come in. Over.',
		words: 'Base here. Over.',
		face: 0,
	},
	{
		you: 'The fort needs snacks. Over.',
		words: 'Copy. Ask nicely. Over.',
		face: 0,
	},
	{
		you: 'Please can we have snacks? Over.',
		words: 'Copy. One biscuit. Over.',
		face: 1,
	},
	{
		you: 'Fort to base, copy? Over.',
		words: 'Copy. Over.',
		face: 1,
	},
	{
		you: 'Copy that copy. Over.',
		words: 'Please stop saying over.',
		face: 2,
	},
	{
		you: 'Base, are you awake? Over.',
		words: 'No. Over and out.',
		face: 3,
	},
];

const silence: Line = {
	you: '',
	words: '',
	face: 0,
};

const line = (sent: number) =>
	talk[sent % talk.length] ?? silence;

export const say = (sent: number) =>
	line(sent).you;

// Base is slower to answer every time you call.
export function answer(sent: number) {
	const { words, face } = line(sent);
	const wait = Math.min(300 + sent * 500, 2500);
	return new Promise<Reply>((resolve) => {
		setTimeout(
			() => resolve({ words, face }),
			wait,
		);
	});
}
