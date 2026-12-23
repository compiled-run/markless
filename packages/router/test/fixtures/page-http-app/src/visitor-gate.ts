// The page and the release endpoint are separate server bundles, so the gate lives on globalThis.
type Gate = { open?: () => void; opened?: Promise<void> };
const gate = globalThis as { __visitorArmGate?: Gate };

export function holdVisitorArm() {
	if (gate.__visitorArmGate) return;
	const next: Gate = {};
	next.opened = new Promise<void>((resolve) => (next.open = resolve));
	gate.__visitorArmGate = next;
}

export async function visitorArmData() {
	await gate.__visitorArmGate?.opened;
	return { ready: 'yes' };
}

export function releaseVisitorArm() {
	const current = gate.__visitorArmGate;
	gate.__visitorArmGate = undefined;
	current?.open?.();
	return Boolean(current);
}
