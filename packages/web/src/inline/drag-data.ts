import { PROTOCOL_EVENT_HOST_ATTRIBUTE } from '../../../serializer/src/protocol.ts';
import { INLINE_DEFER_LOADER_SOURCE } from './defer.ts';

type DragRoot = HTMLElement & {
	__mL?: object;
	__mResume?: Promise<DragResumeModule>;
	__marklessDelegatedDispatch?: boolean | string;
	__marklessPrimedHover?: Element;
};
type DragResumeModule = {
	resumeContainerEvent(input: {
		readonly root: DragRoot;
		readonly event: 0;
		readonly element: Element;
	}): Promise<void> | void;
};

/** The drag function as authored; a build serves it minified. */
export function authoredDragDataSource(): string {
	return keepDragData.toString();
}

/**
 * The call a served page appends after its boot, only when its records name `dragstart` or `drop`.
 * A browser takes and gives a drag's data only while it sends those events, so a pointer over something draggable
 * wakes the page before the drag. One call serves the document, streamed arms and pages swapped in later included.
 */
export function createInlineDragDataSource(
	eventNames: ReadonlyArray<string>,
	drag = authoredDragDataSource(),
	moduleLoader = INLINE_DEFER_LOADER_SOURCE,
): string {
	if (!eventNames.some((name) => name === 'dragstart' || name === 'drop')) return '';
	const draggable = `[${PROTOCOL_EVENT_HOST_ATTRIBUTE.replace(':', '\\:')}*="dragstart"]`;
	return `;(${drag})(${JSON.stringify(draggable)},${moduleLoader});`;
}

// Serialized into the page: everything it needs is a parameter.
function keepDragData(
	draggable: string,
	loadModule: (url: string) => Promise<DragResumeModule>,
): void {
	const page = globalThis as typeof globalThis & { __mDrag?: true };
	if (page.__mDrag) return;
	page.__mDrag = true;
	// Firefox answers null to a handler that is the first to read it once this listener has returned.
	const keep = (event: Event) => void (event as DragEvent).dataTransfer;
	addEventListener('dragstart', keep, true);
	addEventListener('drop', keep, true);
	// After the boot's own listener, so a control on the card that wakes the page by itself is the one it wakes for.
	addEventListener('pointerover', (event) => {
		const host = (event.target as Element).closest?.(draggable);
		const root = host?.closest<DragRoot>('[data-async-container]');
		if (!host || !root || root.__marklessDelegatedDispatch) return;
		const resumeModuleUrl = root
			.querySelector('script[data-markless-resume-module]')
			?.getAttribute('data-markless-resume-module');
		if (!resumeModuleUrl) return;
		const life = (root.__mL ||= {});
		root.__marklessDelegatedDispatch = true;
		root.__marklessPrimedHover = host;
		void (root.__mResume ||= loadModule(resumeModuleUrl).catch((error) => {
			throw ((root.__mResume = undefined), error);
		})).then((module) => {
			if (root.__mL === life) return module.resumeContainerEvent({ root, event: 0, element: host });
		});
	});
}
