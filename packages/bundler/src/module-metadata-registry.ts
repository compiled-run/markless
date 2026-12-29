import { PropFlowRegistry } from './prop-flow.ts';
import type { MarklessEnvironment, MarklessTransformManifest } from './types.ts';

type CaptureMetadata = NonNullable<MarklessTransformManifest['captureMetadata']>;
type CaptureManifest = Pick<MarklessTransformManifest, 'captureMetadata'>;

/**
 * One source's publication ledger.
 *
 * `begun` and `published` are cumulative facts about this source's emitted
 * variants and answer the barrier every reader shares. `expected` and `pending`
 * are one importer's own wait list for its own seal - a prediction of the claim
 * routes it is about to force - and answer only `sealSourceSymbolClaims`.
 * `activeModules` is what is in flight right now.
 */
type SourceClaimPublication = {
	active: number;
	activeModules: Set<string>;
	begun: Set<string>;
	expected: Set<string>;
	failed: Map<string, unknown>;
	finalized: Set<string>;
	pending: Set<string>;
	published: Set<string>;
	revision: number;
	sealed: boolean;
	waiters: Array<() => void>;
};

function publicationKey(environment: MarklessEnvironment, source: string): string {
	return `${environment}\0${source}`;
}

/**
 * Capture data follows authored source identity. Symbol claims follow the exact
 * emitted module identity that owns the corresponding loadSymbol route. The
 * publication ledger is per environment: a client compile of a source says
 * nothing about whether this build's server compile of it has published.
 */
export class ModuleMetadataRegistry {
	readonly #captureManifestsBySource = new Map<string, CaptureManifest>();
	readonly #provisionalCaptureSources = new Set<string>();
	readonly #captureMetadataDrops = new Map<string, number>();
	readonly #symbolClaimsByEmittedModule = new Map<string, MarklessTransformManifest>();
	// Owners by resolver, each with its position in the map above: a per-source read scanned every owner in the build.
	readonly #claimOwnersByResolver = new Map<string, Set<string>>();
	readonly #claimOrder = new Map<string, number>();
	#nextClaimOrder = 0;
	readonly #sourceClaimPublications = new Map<string, SourceClaimPublication>();
	// Which source is blocked on which (a load or the barrier), so a cycle is read, not deadlocked.
	readonly #waits = new Map<string, Map<string, number>>();
	// The files each source renders components from, whatever the environment.
	readonly #componentChildren = new Map<string, ReadonlyArray<string>>();
	readonly propFlow = new PropFlowRegistry();

	#publication(environment: MarklessEnvironment, source: string): SourceClaimPublication {
		const key = publicationKey(environment, source);
		const existing = this.#sourceClaimPublications.get(key);
		if (existing) return existing;
		const created: SourceClaimPublication = {
			active: 0,
			activeModules: new Set<string>(),
			begun: new Set<string>(),
			expected: new Set<string>(),
			failed: new Map<string, unknown>(),
			finalized: new Set<string>(),
			pending: new Set<string>(),
			published: new Set<string>(),
			revision: 0,
			sealed: false,
			waiters: [],
		};
		this.#sourceClaimPublications.set(key, created);
		return created;
	}

	// Every state change wakes every waiter; each one re-checks its own condition.
	static #changed(publication: SourceClaimPublication): void {
		publication.revision += 1;
		for (const resolve of publication.waiters.splice(0)) resolve();
	}

	// Complete: every emitted variant that has ever begun publishing has finished
	// at least one publication, so the claims they own are all in the registry.
	static #complete(publication: SourceClaimPublication): boolean {
		for (const emittedModule of publication.begun) {
			if (!publication.published.has(emittedModule)) return false;
		}
		return true;
	}

	// Still worth waiting for: a variant is compiling right now and has never
	// published, so its claims are genuinely missing rather than a generation old.
	static #awaited(publication: SourceClaimPublication): boolean {
		for (const emittedModule of publication.activeModules) {
			if (!publication.published.has(emittedModule)) return true;
		}
		return false;
	}

	// Nothing will finish a variant whose compile threw, so its waiter rethrows instead of hanging.
	static #throwFailure(
		publication: SourceClaimPublication,
		emittedModules: Iterable<string>,
	): void {
		for (const emittedModule of emittedModules) {
			if (publication.failed.has(emittedModule)) throw publication.failed.get(emittedModule);
		}
	}

	clear(): void {
		this.#captureManifestsBySource.clear();
		this.#symbolClaimsByEmittedModule.clear();
		this.#claimOwnersByResolver.clear();
		this.#claimOrder.clear();
		this.#sourceClaimPublications.clear();
		this.#waits.clear();
		this.#componentChildren.clear();
		this.propFlow.clear();
	}

	/** Records the files `source` renders components from; returns the cycle back to `source` they close, if any. */
	recordComponentChildren(
		source: string,
		children: ReadonlyArray<string>,
	): ReadonlyArray<string> | undefined {
		this.#componentChildren.set(source, children);
		const path: string[] = [];
		const visited = new Set<string>();
		const reaches = (current: string): boolean => {
			for (const child of this.#componentChildren.get(current) ?? []) {
				path.push(child);
				if (child === source) return true;
				if (!visited.has(child)) {
					visited.add(child);
					if (reaches(child)) return true;
				}
				path.pop();
			}
			return false;
		};
		return reaches(source) ? [source, ...path] : undefined;
	}

	// A first pass numbers symbols before linking mints more, so it never replaces a final compile's metadata.
	recordCaptureMetadata(
		source: string,
		manifest: CaptureManifest,
		options: { readonly provisional?: boolean } = {},
	): void {
		if (
			options.provisional &&
			this.#captureManifestsBySource.has(source) &&
			!this.#provisionalCaptureSources.has(source)
		)
			return;
		if (manifest.captureMetadata) this.#captureManifestsBySource.set(source, manifest);
		else this.#captureManifestsBySource.delete(source);
		if (options.provisional) this.#provisionalCaptureSources.add(source);
		else this.#provisionalCaptureSources.delete(source);
	}

	captureMetadataForSource(source: string): CaptureMetadata | undefined {
		return this.#captureManifestsBySource.get(source)?.captureMetadata;
	}

	/** How often an edit dropped the source's capture metadata. */
	captureMetadataDrops(source: string): number {
		return this.#captureMetadataDrops.get(source) ?? 0;
	}

	deleteCaptureMetadata(source: string): void {
		this.#captureMetadataDrops.set(source, this.captureMetadataDrops(source) + 1);
		this.#captureManifestsBySource.delete(source);
		this.#provisionalCaptureSources.delete(source);
	}

	recordSymbolClaims(emittedModule: string, manifest: MarklessTransformManifest): void {
		const previous = this.#symbolClaimsByEmittedModule.get(emittedModule);
		if (previous) this.#unindexClaimOwner(emittedModule, previous);
		else this.#claimOrder.set(emittedModule, this.#nextClaimOrder++);
		this.#symbolClaimsByEmittedModule.set(emittedModule, manifest);
		const resolverId = manifest.resolver.virtualModuleId;
		const owners = this.#claimOwnersByResolver.get(resolverId);
		if (owners) owners.add(emittedModule);
		else this.#claimOwnersByResolver.set(resolverId, new Set([emittedModule]));
	}

	deleteSymbolClaims(emittedModule: string): void {
		const previous = this.#symbolClaimsByEmittedModule.get(emittedModule);
		if (!previous) return;
		this.#unindexClaimOwner(emittedModule, previous);
		this.#claimOrder.delete(emittedModule);
		this.#symbolClaimsByEmittedModule.delete(emittedModule);
	}

	#unindexClaimOwner(emittedModule: string, manifest: MarklessTransformManifest): void {
		const resolverId = manifest.resolver.virtualModuleId;
		const owners = this.#claimOwnersByResolver.get(resolverId);
		owners?.delete(emittedModule);
		if (owners?.size === 0) this.#claimOwnersByResolver.delete(resolverId);
	}

	hasSymbolClaims(emittedModule: string): boolean {
		return this.#symbolClaimsByEmittedModule.has(emittedModule);
	}

	beginSourceSymbolClaims(
		environment: MarklessEnvironment,
		source: string,
		emittedModule: string,
	): void {
		const publication = this.#publication(environment, source);
		publication.sealed = false;
		publication.finalized.delete(emittedModule);
		publication.failed.delete(emittedModule);
		if (publication.expected.has(emittedModule)) publication.pending.add(emittedModule);
		publication.begun.add(emittedModule);
		publication.activeModules.add(emittedModule);
		publication.active += 1;
		ModuleMetadataRegistry.#changed(publication);
	}

	expectSourceSymbolClaims(
		environment: MarklessEnvironment,
		source: string,
		emittedModules: Iterable<string>,
	): void {
		const publication = this.#publication(environment, source);
		for (const emittedModule of emittedModules) {
			publication.expected.add(emittedModule);
			if (!publication.finalized.has(emittedModule)) publication.pending.add(emittedModule);
		}
		publication.sealed = false;
		ModuleMetadataRegistry.#changed(publication);
	}

	finishSourceSymbolClaims(
		environment: MarklessEnvironment,
		source: string,
		emittedModule: string,
	): void {
		const publication = this.#sourceClaimPublications.get(publicationKey(environment, source));
		if (!publication || publication.active === 0) {
			throw new Error(
				`MARKLESS_SOURCE_SYMBOL_CLAIMS_FINAL_WITHOUT_START: Source ${JSON.stringify(source)} published final claims without an active emitted variant.`,
			);
		}
		publication.active -= 1;
		publication.activeModules.delete(emittedModule);
		publication.finalized.add(emittedModule);
		publication.failed.delete(emittedModule);
		publication.published.add(emittedModule);
		publication.pending.delete(emittedModule);
		ModuleMetadataRegistry.#changed(publication);
	}

	/** True when the source's latest compile in this environment threw and no compile of it is running now. */
	compileFailedAndIdle(environment: MarklessEnvironment, source: string): boolean {
		const publication = this.#sourceClaimPublications.get(publicationKey(environment, source));
		return !!publication && publication.failed.size > 0 && publication.activeModules.size === 0;
	}

	/** The error the source's latest compile threw, in any environment, if nothing has published since. */
	compileFailure(source: string): unknown {
		for (const [key, publication] of this.#sourceClaimPublications) {
			if (key.slice(key.indexOf('\0') + 1) !== source) continue;
			for (const failure of publication.failed.values()) return failure;
		}
		return undefined;
	}

	/**
	 * Drops an edited module's claims and the ledger entry that remembers it ever
	 * published them, so the transform that recompiles it counts as a first
	 * publication the barrier waits on rather than a republication it waves past.
	 * Displacement between emitted siblings is not this: those owners ceded their
	 * routes on purpose and stay published.
	 */
	invalidateSourceSymbolClaims(source: string, emittedModule: string): void {
		this.deleteSymbolClaims(emittedModule);
		for (const [key, publication] of this.#sourceClaimPublications) {
			if (key.slice(key.indexOf('\0') + 1) !== source) continue;
			publication.begun.delete(emittedModule);
			publication.published.delete(emittedModule);
			publication.finalized.delete(emittedModule);
			ModuleMetadataRegistry.#changed(publication);
		}
	}

	// A compile that threw publishes nothing; release it so readers stop waiting.
	// The variant stays unpublished, so the barrier still fails closed.
	releaseSourceSymbolClaims(
		environment: MarklessEnvironment,
		source: string,
		emittedModule: string,
		failure?: unknown,
	): void {
		const publication = this.#sourceClaimPublications.get(publicationKey(environment, source));
		if (!publication || !publication.activeModules.has(emittedModule)) return;
		publication.active -= 1;
		publication.activeModules.delete(emittedModule);
		if (failure !== undefined) publication.failed.set(emittedModule, failure);
		ModuleMetadataRegistry.#changed(publication);
	}

	/** True for a variant importers wait for while no compile of it runs. */
	nothingCompiles(environment: MarklessEnvironment, source: string, emittedModule: string): boolean {
		const publication = this.#sourceClaimPublications.get(publicationKey(environment, source));
		return (
			!!publication?.pending.has(emittedModule) && !publication.activeModules.has(emittedModule)
		);
	}

	/** An expected variant nothing will compile: whoever waits for it gets the error instead. */
	refuseSourceSymbolClaims(
		environment: MarklessEnvironment,
		source: string,
		emittedModule: string,
		failure: unknown,
	): void {
		const publication = this.#sourceClaimPublications.get(publicationKey(environment, source));
		if (!publication || !this.nothingCompiles(environment, source, emittedModule)) return;
		publication.failed.set(emittedModule, failure);
		ModuleMetadataRegistry.#changed(publication);
	}

	async sealSourceSymbolClaims(environment: MarklessEnvironment, source: string): Promise<void> {
		const publication = this.#sourceClaimPublications.get(publicationKey(environment, source));
		if (!publication || publication.sealed) return;
		for (;;) {
			while (publication.active > 0 || publication.pending.size > 0) {
				ModuleMetadataRegistry.#throwFailure(publication, publication.pending);
				await new Promise<void>((resolve) => publication.waiters.push(resolve));
			}
			const revision = publication.revision;
			await new Promise<void>((resolve) => setTimeout(resolve, 0));
			if (
				publication.revision === revision &&
				publication.active === 0 &&
				publication.pending.size === 0
			) {
				break;
			}
		}
		publication.sealed = true;
	}

	/**
	 * The barrier, waited on instead of asserted: blocks until every emitted
	 * variant of the source in flight in this environment has published. A source
	 * with no record here has not begun compiling in this environment; the caller
	 * must have loaded it first. Returns `false` without waiting when `waiter` is
	 * itself (transitively) what the source is blocked on: that cycle can never
	 * publish first, so the caller reads what the first passes left.
	 */
	async awaitSourceClaimsPublished(
		environment: MarklessEnvironment,
		source: string,
		waiter?: string,
	): Promise<boolean> {
		if (waiter !== undefined && this.waitsOn(environment, source, waiter)) return false;
		const publication = this.#sourceClaimPublications.get(publicationKey(environment, source));
		if (!publication || !ModuleMetadataRegistry.#awaited(publication)) return true;
		await this.whileWaiting(environment, waiter, source, async () => {
			while (ModuleMetadataRegistry.#awaited(publication)) {
				await new Promise<void>((resolve) => publication.waiters.push(resolve));
			}
		});
		return true;
	}

	/** Whether `awaitSourceClaimsPublished` would wait right now. */
	claimsStillPublishing(
		environment: MarklessEnvironment,
		source: string,
		waiter: string,
	): boolean {
		if (this.waitsOn(environment, source, waiter)) return false;
		const publication = this.#sourceClaimPublications.get(publicationKey(environment, source));
		return publication !== undefined && ModuleMetadataRegistry.#awaited(publication);
	}

	// Every variant this environment began has published, and at least one began.
	sourceClaimsPublished(environment: MarklessEnvironment, source: string): boolean {
		const publication = this.#sourceClaimPublications.get(publicationKey(environment, source));
		return (
			publication !== undefined &&
			publication.begun.size > 0 &&
			ModuleMetadataRegistry.#complete(publication)
		);
	}

	// True when `from` is, or is blocked (transitively) on, `to`.
	waitsOn(environment: MarklessEnvironment, from: string, to: string): boolean {
		const target = publicationKey(environment, to);
		const seen = new Set<string>();
		const pending = [publicationKey(environment, from)];
		for (let key = pending.pop(); key !== undefined; key = pending.pop()) {
			if (key === target) return true;
			if (seen.has(key)) continue;
			seen.add(key);
			pending.push(...(this.#waits.get(key)?.keys() ?? []));
		}
		return false;
	}

	async whileWaiting<T>(
		environment: MarklessEnvironment,
		waiter: string | undefined,
		target: string,
		work: () => Promise<T>,
	): Promise<T> {
		if (waiter === undefined) return await work();
		const from = publicationKey(environment, waiter);
		const to = publicationKey(environment, target);
		const edges = this.#waits.get(from) ?? new Map<string, number>();
		this.#waits.set(from, edges);
		edges.set(to, (edges.get(to) ?? 0) + 1);
		try {
			return await work();
		} finally {
			const count = (edges.get(to) ?? 1) - 1;
			if (count > 0) edges.set(to, count);
			else edges.delete(to);
			if (edges.size === 0) this.#waits.delete(from);
		}
	}

	symbolClaimManifests(): IterableIterator<MarklessTransformManifest> {
		return this.#symbolClaimsByEmittedModule.values();
	}

	symbolClaimMap(): ReadonlyMap<string, MarklessTransformManifest> {
		return this.#symbolClaimsByEmittedModule;
	}

	/** The claims routed through these resolvers, in the order `symbolClaimMap` lists them. */
	symbolClaimMapForResolvers(
		resolverIds: Iterable<string>,
	): ReadonlyMap<string, MarklessTransformManifest> {
		const owners = new Set<string>();
		for (const resolverId of resolverIds)
			for (const owner of this.#claimOwnersByResolver.get(resolverId) ?? [])
				owners.add(owner);
		const order = this.#claimOrder;
		return new Map(
			[...owners]
				.sort((left, right) => order.get(left)! - order.get(right)!)
				.map((owner) => [owner, this.#symbolClaimsByEmittedModule.get(owner)!]),
		);
	}

	/**
	 * The publication barrier every reader shares: an emitted sibling that has
	 * begun publishing must have finished a publication before its source's claims
	 * may be read, so the merged manifest is a complete set rather than half of
	 * one. A sibling compiling again has already published once, so a second
	 * importer forcing it - ordinary in a dev server serving several importers at
	 * once - is not a barrier failure. One importer's expectation list is not part
	 * of this: that is its own `sealSourceSymbolClaims` wait, not a fact about the
	 * source, and enforcing it here made the read order-dependent. Merging the
	 * claims is the `claim-manifest` compiler pass, not this registry.
	 */
	assertSourceClaimsSealed(environment: MarklessEnvironment, source: string): void {
		const publication = this.#sourceClaimPublications.get(publicationKey(environment, source));
		if (!publication || ModuleMetadataRegistry.#complete(publication)) return;
		const unpublished = [...publication.begun].filter(
			(emittedModule) => !publication.published.has(emittedModule),
		);
		// A variant whose compile threw is unpublished for that reason; its error is the one to show.
		ModuleMetadataRegistry.#throwFailure(publication, unpublished);
		throw new Error(
			`MARKLESS_SOURCE_SYMBOL_CLAIMS_UNSEALED: Source ${JSON.stringify(source)} claims were consumed before final publication completed. Emitted variants that have not published: ${unpublished.map((emittedModule) => JSON.stringify(emittedModule)).join(', ')}.`,
		);
	}

	emittedSymbolClaimMap(
		emittedModules: Iterable<string>,
	): ReadonlyMap<string, MarklessTransformManifest> {
		const emitted = new Set(emittedModules);
		return new Map(
			[...this.#symbolClaimsByEmittedModule].filter(([owner]) => emitted.has(owner)),
		);
	}
}
