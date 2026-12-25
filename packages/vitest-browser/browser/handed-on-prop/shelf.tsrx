export function Shelf({ books, name, onPick }: {
	readonly books: readonly string[];
	readonly name: string;
	readonly onPick: (picked: string) => void;
}) @{
	<p>
		<button data-pick={name} onClick={() => onPick(`${name} ${books?.[0]} of ${books?.length}`)}>pick</button>
		<i data-count={name}>{books.length}</i>
	</p>
}

export function Pair({ name, onTake, onEnd }: {
	readonly name: string;
	readonly onTake: (picked: string) => void;
	readonly onEnd: () => void;
}) @{
	<button data-pick={name} onClick={() => { onTake(`taken ${name}`); onEnd(); }}>pair</button>
}
