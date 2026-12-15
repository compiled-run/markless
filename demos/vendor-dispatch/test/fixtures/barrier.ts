export type Barrier = {
	arrive(): Promise<void>;
	leave(): void;
};

export function barrier(parties: number): Barrier {
	let waiting: Array<() => void> = [];

	function releaseWhenEveryoneArrived() {
		if (waiting.length < parties) return;
		const released = waiting;
		waiting = [];
		for (const release of released) release();
	}

	return {
		arrive() {
			return new Promise<void>((resolve) => {
				waiting.push(resolve);
				releaseWhenEveryoneArrived();
			});
		},
		leave() {
			parties -= 1;
			releaseWhenEveryoneArrived();
		},
	};
}
