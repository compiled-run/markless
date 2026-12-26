export type Door = 'red' | 'blue';

export type Room = {
	kind: 'dragon' | 'toilet';
	name: string;
};

const behind: Record<Door, Room> = {
	red: {
		kind: 'dragon',
		name: "The Dragon's Hoard",
	},
	blue: {
		kind: 'toilet',
		name: 'The Royal Privy',
	},
};

const loads: Record<Door, number> = {
	red: 2000,
	blue: 1500,
};

const tips: Record<Door, string> = {
	red: 'Tip: the red door is red.',
	blue: 'Tip: doors open.',
};

// The room arrives once the game has loaded it.
export function open(door: Door) {
	return new Promise<Room>((resolve) => {
		const ready = () => resolve(behind[door]);
		setTimeout(ready, loads[door]);
	});
}

export const tip = (door: Door) => tips[door];

export function where(
	door: Door,
	inside: boolean,
) {
	if (!inside) return 'In the corridor';
	return `Behind the ${door} door`;
}
