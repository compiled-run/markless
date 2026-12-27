import type { InputOptions } from 'rolldown';
import { transform } from 'rolldown/utils';
import type { Plugin } from 'vite';
import {
	createClientGraphGate,
	NO_RUNTIME_PARTS,
	RUNTIME_PARTS,
	runtimePartDefines,
	runtimePartNames,
	undecidedCodeMeta,
	type RuntimePart,
	type RuntimeParts,
	type ClientGraphGate,
} from '../build/runtime-parts.ts';
import { pathname } from '../virtual-ids.ts';

type GraphContext = {
	resolve(
		id: string,
		importer?: string,
		options?: { readonly isEntry?: boolean },
	): Promise<{ readonly id: string; readonly external?: unknown } | null>;
};

type LateRuntimeParts = {
	/** `compiled` says which parts the client build that just ran compiled into its runtime. */
	readonly plugin: Plugin<{ compiled(): RuntimeParts }>;
	/** `waitOut`: an import nobody found ends no wait, for a build that succeeded although one was missing. */
	begin(waitOut?: boolean): ClientGraphGate;
	end(): void;
	/** Runs a compile the graph waits for. */
	compile<T>(run: () => Promise<T>): Promise<T>;
	expect(id: string): void;
	/** The parts the last build's runtime was compiled with. */
	shipped(): RuntimeParts;
	/** Whether the last build was taken for failed, so if it succeeded it has to run again. */
	gaveUp(): boolean;
};

/** Decides the runtime's optional parts inside the one client build, once every module of the app is compiled. */
export function lateRuntimeParts(
	needed: () => RuntimeParts,
	told: (part: RuntimePart) => boolean,
	relink: (busy: boolean) => Promise<void>,
	warn: (message: string) => void,
): LateRuntimeParts {
	let gate: ClientGraphGate | undefined;
	let shipped = NO_RUNTIME_PARTS;
	let gaveUp = false;
	let waitsOut = false;
	const transformed = new Set<string>();
	const resolver = (context: GraphContext) => (id: string) => context.resolve(id);
	const plugin: Plugin<{ compiled(): RuntimeParts }> = {
		name: 'markless:late-runtime-parts',
		apply: 'build',
		enforce: 'post',
		sharedDuringBuild: true,
		api: {
			compiled: (): RuntimeParts =>
				gate?.decided() ??
				(Object.fromEntries(runtimePartNames.map((part) => [part, told(part)])) as RuntimeParts),
		},
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		buildStart(options) {
			gate?.enter(entriesOf(options.input), (entry) =>
				this.resolve(entry, undefined, { isEntry: true }),
			);
		},
		// Last of all, so asked only for an import no other plugin found.
		resolveId: {
			order: 'post',
			handler(source, importer, { custom }) {
				// Before its importer is transformed, or with `custom`, a plugin is only trying the import.
				if (!gate || waitsOut || importer === undefined || custom || !transformed.has(importer)) return null;
				// An app that reads the bundler's messages itself may let a package stay missing, never a file.
				const { onLog, onwarn } = this.environment.config.build.rolldownOptions;
				if (/^[./]/.test(source) || (!onLog && !onwarn)) gate.fail();
				return null;
			},
		},
		transform: {
			order: 'post',
			async handler(code, id) {
				if (!gate) return null;
				transformed.add(id);
				// Only routes modules here: the bundler's own define reads the constants from the syntax tree.
				if (!Object.values(RUNTIME_PARTS).some((constant) => code.includes(constant)))
					return null;
				const parts = await gate.hold(id, resolver(this));
				const result = await transform(pathname(id), code, {
					define: runtimePartDefines((part) => parts[part]),
					sourcemap: true,
				});
				if (result.errors.length > 0) this.error(result.errors[0]!.message);
				return {
					code: result.code,
					map: result.map ?? null,
					meta: undecidedCodeMeta(code),
				};
			},
		},
		moduleParsed(module) {
			gate?.parsed(module, resolver(this));
		},
		buildEnd() {
			gate?.settle();
		},
	};
	return {
		plugin,
		begin(waitOut = false) {
			waitsOut = waitOut;
			shipped = NO_RUNTIME_PARTS;
			transformed.clear();
			gate = createClientGraphGate(needed, relink, (error) =>
				warn(
					`markless: which optional runtime parts this app needs could not be decided while its modules were read, so the client may build twice: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
				),
			);
			return gate;
		},
		end() {
			gate?.close();
			shipped = gate?.decided() ?? NO_RUNTIME_PARTS;
			gaveUp = gate?.gaveUp() ?? false;
			gate = undefined;
		},
		compile: (run) => (gate ? gate.compile(run) : run()),
		expect: (id) => gate?.expect(id),
		shipped: () => shipped,
		gaveUp: () => gaveUp,
	};
}

function entriesOf(input: InputOptions['input']): string[] {
	if (input === undefined) return [];
	if (typeof input === 'string') return [input];
	return Array.isArray(input) ? input : Object.values(input);
}
