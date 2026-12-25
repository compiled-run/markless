// What an agent may do without asking, in the words of T3's composer (runtimeModeConfig.ts).
import { DEFAULT_RUNTIME_MODE, type RuntimeMode } from '@t3tools/contracts';

export interface AccessMode {
	readonly mode: RuntimeMode;
	readonly label: string;
	readonly description: string;
}

export const ACCESS_MODES: readonly AccessMode[] = [
	{ mode: 'approval-required', label: 'Supervised', description: 'Ask before commands and file changes.' },
	{ mode: 'auto-accept-edits', label: 'Auto-accept edits', description: 'Auto-approve edits, ask before other actions.' },
	{ mode: 'auto', label: 'Auto', description: 'Supported providers approve routine actions; others still ask.' },
	{ mode: 'full-access', label: 'Full access', description: 'Allow commands and edits without prompts.' },
];

export function accessMode(mode: string): AccessMode {
	return ACCESS_MODES.find((each) => each.mode === mode) ?? ACCESS_MODES[0]!;
}

/** The mode picked for `key` and not sent yet, or `current`: the open thread's own, '' for a new one. */
export function accessOf(picked: Readonly<Record<string, RuntimeMode>>, key: string, current: RuntimeMode | ''): RuntimeMode {
	return picked[key] ?? (current || DEFAULT_RUNTIME_MODE);
}
