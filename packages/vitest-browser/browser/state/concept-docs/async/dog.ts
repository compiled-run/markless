const sticks = ['a twig', 'a branch', 'the whole tree'];

export const fetchStick = (throws: number) =>
	new Promise<string>((resolve) => setTimeout(() => resolve(sticks[throws - 1] ?? 'nothing'), 300));
