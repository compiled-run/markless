import type { NativeScript } from '@markless/serializer';

/**
 * A JavaScript engine as a host runs a payload's script: one persistent global scope; `evaluate` runs source as a script,
 * lets the Promise jobs it queued run, and returns `String()` of the completion value. A throw is thrown back.
 */
export type NativeScriptEngine = { readonly evaluate: (source: string) => string };

/** The shared parts each engine holds, by id. */
const sharedLoaded = new WeakMap<NativeScriptEngine, Set<string>>();

/** Evaluates a payload's script in `engine`: each shared part it runs on once per engine, then its own source. */
export function loadNativeScript(engine: NativeScriptEngine, script: NativeScript): void {
	let held = sharedLoaded.get(engine);
	if (!held) sharedLoaded.set(engine, (held = new Set()));
	for (const part of script.shared ?? []) {
		if (held.has(part.id)) continue;
		engine.evaluate(part.source);
		held.add(part.id);
	}
	engine.evaluate(script.source);
}
