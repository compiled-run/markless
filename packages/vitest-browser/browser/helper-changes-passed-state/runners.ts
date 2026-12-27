export type Runner = { readonly id: number; at: number };

export function step(runners: Runner[]) {
	for (const runner of runners) runner.at++;
}

export function join(runners: Runner[]) {
	runners.push({ id: runners.length + 1, at: 0 });
}

export function apply(runners: Runner[], change: (runners: Runner[]) => void) {
	change(runners);
}
