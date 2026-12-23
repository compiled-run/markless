import { markupNodes } from './markup-nodes.ts';
import {
	RuntimePayloadError,
	type EncodedPayloadScripts,
	type RuntimePayloadType,
} from '../../serializer/src/protocol-client.ts';
import type { ResumeRuntimeInput } from './resume.ts';
import type {
	ResumeDomCreatedElement,
	ResumeDomElement,
	ResumeDomOwnerDocument,
} from './resume-types.ts';
import { getAlreadyResumedPayload, getRetiredResumedPayload } from './payload-resume-registry.ts';
import type { ResumePayloadScriptsInput, ResumePayloadScriptsResult } from './payload-full.ts';

export type PayloadScriptElement = {
	readonly textContent?: string | null;
	readonly text?: string | null;
	readonly innerHTML?: string | null;
};

export type PayloadScriptDocument = {
	readonly querySelector: (selector: string) => PayloadScriptElement | null;
	readonly __marklessServed?: ArrayLike<PayloadScriptElement & { readonly type?: string }>;
};

export type ResumePayloadDocumentInput = Omit<
	ResumePayloadScriptsInput,
	'stateScript' | 'viewScript'
> & { readonly document: PayloadScriptDocument };

export async function resumeFromPayloadDocumentWith(
	input: ResumePayloadDocumentInput,
	resume: (input: ResumePayloadScriptsInput) => Promise<ResumePayloadScriptsResult>,
): Promise<ResumePayloadScriptsResult> {
	assertPayloadDocumentAccessAllowed(input.root);
	const resumed = getAlreadyResumedPayload(input.root);
	if (resumed) return resumed;
	const retired = getRetiredResumedPayload(input.root);
	if (retired) return retired;
	return resume({
		...input,
		...readPayloadScriptsFromDocument(input.document),
		renderBranchHtml: input.renderBranchHtml ?? documentTemplateBranchHtml(input.document),
	});
}

declare const __MARKLESS_DEV_ENABLED__: boolean;

function assertPayloadDocumentAccessAllowed(root: ResumePayloadDocumentInput['root']): void {
	if (
		(typeof __MARKLESS_DEV_ENABLED__ === 'undefined' || __MARKLESS_DEV_ENABLED__) &&
		(root as typeof root & { readonly __marklessLinkedRenderDataBoot?: boolean })
			.__marklessLinkedRenderDataBoot === true
	) {
		throw new Error(
			'MARKLESS_LINKED_RENDER_DATA_PAYLOAD_ACCESS: linked render-data wake must not read markless/state or markless/view payload scripts.',
		);
	}
}

export function readPayloadScriptsFromDocument(
	document: PayloadScriptDocument,
): EncodedPayloadScripts {
	return {
		stateScript: readPayloadScriptFromDocument(document, 'markless/state'),
		viewScript: readPayloadScriptFromDocument(document, 'markless/view'),
	};
}

function readPayloadScriptFromDocument(
	document: PayloadScriptDocument,
	type: RuntimePayloadType,
): string {
	const selector = `script[type="${type}"]`;
	// The boot's list still holds a script code outside Markless took out while the wake's files loaded.
	const element =
		document.querySelector(selector) ??
		Array.from(document.__marklessServed ?? []).find((served) => served.type === type);
	if (!element)
		throw new RuntimePayloadError({
			code: 'MARKLESS_PAYLOAD_INVALID',
			severity: 'error',
			phase: 'payload',
			title: 'Invalid Markless payload',
			payloadType: type,
			payloadScript: '',
			message: `Missing ${type} payload script.`,
			why: `Browser resume requires the ${selector} script to exist before decoding.`,
			suggestions: [{ message: `Include a ${selector} script in the rendered document.` }],
			docsUrl: 'https://markless.dev/errors/MARKLESS_PAYLOAD_INVALID',
		});
	const text = element.textContent ?? element.text ?? element.innerHTML;
	if (text == null)
		throw new RuntimePayloadError({
			code: 'MARKLESS_PAYLOAD_INVALID',
			severity: 'error',
			phase: 'payload',
			title: 'Invalid Markless payload',
			payloadType: type,
			payloadScript: '',
			message: `Missing ${type} payload script content.`,
			why: `Browser resume found ${selector}, but it did not expose text content.`,
			suggestions: [{ message: `Render JSON payload content inside ${selector}.` }],
			docsUrl: 'https://markless.dev/errors/MARKLESS_PAYLOAD_INVALID',
		});
	return `<script type="${type}">${text}</script>`;
}

// Accepts either the host document or a root element inside it — the element
// form reaches its document through ownerDocument.
export function documentTemplateBranchHtml(
	document: PayloadScriptDocument | ResumeDomElement,
): ResumeRuntimeInput['renderBranchHtml'] {
	const documentLike = document as {
		readonly createElement?: (tagName: string) => ResumeDomCreatedElement;
		readonly ownerDocument?: ResumeDomOwnerDocument;
	};
	const host = documentLike.createElement ? documentLike : documentLike.ownerDocument;
	if (!host?.createElement) return undefined;
	return (html, parent) =>
		markupNodes(host.createElement!('template'), html, parent as Parameters<typeof markupNodes>[2]);
}
