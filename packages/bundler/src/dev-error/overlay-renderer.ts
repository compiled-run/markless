// Self-contained: shipped as its own source text into the overlay and the error page, so it may reference nothing outside itself.
import type {
	MarklessDevDiagnostic,
	MarklessDevErrorPayload,
	MarklessDevFixChoice,
	MarklessDevFrame,
	MarklessDevFrameLine,
} from './index.ts';

export type OverlayVariant = 'focus' | 'pair' | 'change';

export interface OverlayRenderOptions {
	readonly openInEditor: string;
	readonly variant: OverlayVariant;
	/** Present only where the page holds the dev server's socket. */
	readonly onApply?: (applyId: string) => Promise<{ readonly ok: boolean; readonly reason?: string }>;
}

export function renderMarklessDevError(
	panel: HTMLElement,
	payload: MarklessDevErrorPayload,
	options: OverlayRenderOptions,
): void {
	const doc = panel.ownerDocument;
	const el = <K extends keyof HTMLElementTagNameMap>(
		parent: Node,
		tag: K,
		className?: string,
		text?: string,
	): HTMLElementTagNameMap[K] => {
		const node = doc.createElement(tag);
		if (className) node.className = className;
		if (text !== undefined) node.textContent = text;
		parent.appendChild(node);
		return node;
	};
	const editorLink = (
		parent: Node,
		filename: string,
		line: number,
		column: number,
		text: string,
	) => {
		const link = el(parent, 'a', 'path', text);
		link.href = new URL(
			`${options.openInEditor}?file=${encodeURIComponent(`${filename}:${line}:${column}`)}`,
			doc.baseURI,
		).href;
		link.title = `${filename}:${line}:${column}`;
		return link;
	};
	const codeLines = (
		parent: Node,
		lines: ReadonlyArray<MarklessDevFrameLine>,
		sign?: '-' | '+',
	) => {
		for (const line of lines) {
			const row = el(
				parent,
				'span',
				`row${line.mark || line.inSpan ? ' marked' : ''}${sign ? (sign === '-' ? ' removed' : ' added') : ''}`,
			);
			el(row, 'span', 'gutter', sign ?? String(line.number)).setAttribute(
				'aria-hidden',
				'true',
			);
			const code = el(row, 'span', 'code');
			const cuts = new Set([0, line.text.length]);
			for (const [from, to] of line.colours ?? []) cuts.add(from).add(to);
			if (line.mark) cuts.add(line.mark[0]).add(line.mark[1]);
			const points = [...cuts].filter((cut) => cut <= line.text.length).sort((a, b) => a - b);
			for (let index = 0; index + 1 < points.length; index += 1) {
				const from = points[index]!;
				const to = points[index + 1]!;
				const colour = line.colours?.find(
					([start, end]) => start <= from && to <= end,
				)?.[2];
				const marked = line.mark && line.mark[0] <= from && to <= line.mark[1];
				const piece = el(
					code,
					marked ? 'mark' : 'span',
					colour ? `t-${colour}` : undefined,
					line.text.slice(from, to),
				);
				if (marked && from === line.mark![0])
					piece.setAttribute(
						'aria-label',
						`marked: ${line.text.slice(line.mark![0], line.mark![1])}`,
					);
			}
			if (!line.text.length) code.textContent = ' ';
		}
	};
	const frameBlock = (parent: Node, frame: MarklessDevFrame, quiet = false) => {
		const figure = el(parent, 'figure', `frame${quiet ? ' quiet' : ''}`);
		const caption = el(figure, 'figcaption');
		el(caption, 'span', 'label', frame.label);
		editorLink(
			caption,
			frame.filename,
			frame.line,
			frame.column,
			`${frame.path}:${frame.line}`,
		);
		codeLines(el(el(figure, 'pre'), 'code'), frame.lines);
		return figure;
	};
	const changeBlock = (parent: Node, diagnostic: MarklessDevDiagnostic) => {
		const choices = diagnostic.fix?.choices ?? [];
		if (!choices.length && !diagnostic.suggestion && !diagnostic.fix?.noEditReason) return;
		const section = el(parent, 'section', 'change');
		el(section, 'h2', undefined, 'Suggested change');
		if (diagnostic.suggestion && !choices.length)
			el(section, 'p', 'suggestion', diagnostic.suggestion);
		if (!choices.length) {
			if (diagnostic.fix?.noEditReason)
				el(section, 'p', 'quiet', diagnostic.fix.noEditReason);
			return;
		}
		const view = el(section, 'div', 'diff');
		const actions = el(section, 'div', 'actions');
		const status = el(doc.createDocumentFragment(), 'p', 'status');
		status.setAttribute('role', 'status');
		let selected = choices[0]!;
		const apply = options.onApply && el(actions, 'button', 'apply');
		if (apply) {
			apply.type = 'button';
			apply.addEventListener('click', async () => {
				if (!selected.applyId) return;
				apply.disabled = true;
				status.textContent = 'Applying…';
				const result = await options.onApply!(selected.applyId).catch(() => ({
					ok: false,
					reason: 'The dev server did not answer.',
				}));
				status.textContent = result.ok
					? `Changed ${selected.path}. The page reloads once it compiles.`
					: (result.reason ?? 'The change was not applied.');
				if (!result.ok) apply.disabled = false;
			});
		}
		actions.append(status);
		const show = (choice: MarklessDevFixChoice) => {
			selected = choice;
			view.replaceChildren();
			el(view, 'p', 'diff-path', choice.path);
			const code = el(el(view, 'pre'), 'code');
			codeLines(code, choice.before, '-');
			codeLines(code, choice.after, '+');
			if (apply) {
				apply.textContent = `Apply to ${choice.path}`;
				apply.hidden = !choice.applyId;
			}
		};
		if (choices.length > 1) {
			const group = el(section, 'div', 'choices');
			group.setAttribute('role', 'radiogroup');
			group.setAttribute('aria-label', 'Element to wrap with');
			section.insertBefore(group, view);
			choices.forEach((choice, index) => {
				const label = el(group, 'label');
				const input = el(label, 'input');
				input.type = 'radio';
				input.name = `markless-fix-${diagnostic.code}`;
				input.checked = index === 0;
				input.addEventListener('change', () => show(choice));
				label.append(` ${choice.label}`);
			});
		}
		show(choices[0]!);
	};
	const notes = (parent: Node, diagnostic: MarklessDevDiagnostic) => {
		const footer = el(parent, 'footer', 'notes');
		if (diagnostic.why) {
			const why = el(footer, 'p');
			el(why, 'strong', undefined, 'Why: ');
			why.append(diagnostic.why);
		}
		if (diagnostic.docsUrl) {
			try {
				const url = new URL(diagnostic.docsUrl);
				if (url.protocol === 'http:' || url.protocol === 'https:') {
					const link = el(el(footer, 'p'), 'a', undefined, `About ${diagnostic.code}`);
					link.href = url.href;
				}
			} catch {
				// An invalid documentation URL is left out.
			}
		}
	};
	const frameless = (parent: Node, diagnostic: MarklessDevDiagnostic) => {
		if (diagnostic.frames?.length) return false;
		if (diagnostic.filename && diagnostic.line != null && diagnostic.column != null)
			editorLink(
				el(parent, 'p'),
				diagnostic.filename,
				diagnostic.line,
				diagnostic.column,
				`${diagnostic.filename}:${diagnostic.line}:${diagnostic.column}`,
			);
		if (diagnostic.frame) el(el(parent, 'pre', 'plain'), 'code', undefined, diagnostic.frame);
		return true;
	};
	const body = (parent: Node, diagnostic: MarklessDevDiagnostic) => {
		const [first, ...rest] = diagnostic.frames ?? [];
		if (options.variant === 'change') {
			changeBlock(parent, diagnostic);
			el(parent, 'p', 'message', diagnostic.message);
			if (!frameless(parent, diagnostic))
				for (const frame of diagnostic.frames!) frameBlock(parent, frame, true);
		} else if (options.variant === 'pair') {
			el(parent, 'p', 'message', diagnostic.message);
			if (!frameless(parent, diagnostic)) {
				const pair = el(parent, 'div', 'pair');
				const left = el(pair, 'div');
				frameBlock(left, first!);
				changeBlock(left, diagnostic);
				const right = el(pair, 'div');
				for (const frame of rest) frameBlock(right, frame, true);
			} else changeBlock(parent, diagnostic);
		} else {
			el(parent, 'p', 'message', diagnostic.message);
			if (!frameless(parent, diagnostic)) frameBlock(parent, first!);
			changeBlock(parent, diagnostic);
			for (const frame of rest) frameBlock(parent, frame, true);
		}
		notes(parent, diagnostic);
	};

	panel.replaceChildren();
	panel.className = `panel variant-${options.variant}`;
	const primary: MarklessDevDiagnostic = payload.diagnostics[0] ?? {
		code: 'MARKLESS_DEV_RUNTIME_ERROR',
		message: payload.details,
	};
	const header = el(panel, 'header');
	const heading = el(
		header,
		'h1',
		undefined,
		primary.title ??
			(payload.kind === 'runtime' ? 'The page threw an error' : 'This file did not compile'),
	);
	heading.id = 'markless-dev-error-title';
	el(header, 'span', 'badge', primary.code);
	body(panel, primary);
	for (const diagnostic of payload.diagnostics.slice(1)) {
		const more = el(panel, 'details', 'more');
		el(more, 'summary', undefined, diagnostic.title ?? diagnostic.message);
		body(more, diagnostic);
	}
	const technical = el(panel, 'details', 'more');
	el(technical, 'summary', undefined, 'Technical details');
	el(
		el(technical, 'pre', 'plain'),
		'code',
		undefined,
		[payload.details, payload.stack].filter(Boolean).join('\n\n'),
	);
}

export const OVERLAY_RENDERER_SOURCE = String(renderMarklessDevError);

export const OVERLAY_VARIANT_STORAGE_KEY = 'markless:dev-overlay-variant';

// The variant choice is for comparing layouts before one is picked.
export const overlayVariantSource = `const variant = (() => { try { const value = localStorage.getItem(${JSON.stringify(OVERLAY_VARIANT_STORAGE_KEY)}); return value === 'pair' || value === 'change' ? value : 'focus'; } catch { return 'focus'; } })();`;

export const OVERLAY_STYLES = `
*{box-sizing:border-box}
.panel{--red:#c9362b;--muted:color-mix(in srgb,CanvasText 62%,transparent);--line:color-mix(in srgb,CanvasText 14%,transparent);--code-bg:color-mix(in srgb,CanvasText 5%,Canvas);width:min(64rem,100%);max-height:calc(100vh - 2rem);overflow:auto;padding:clamp(1rem,2.5vw,2rem);border:1px solid var(--line);border-top:4px solid var(--red);border-radius:.5rem;background:Canvas;color:CanvasText;box-shadow:0 1rem 3rem #0006;font:15px/1.5 system-ui,sans-serif}
.panel:focus{outline:none}
header{display:flex;align-items:baseline;justify-content:space-between;gap:1rem;margin-bottom:.25rem}
h1{margin:0;font-size:1.3rem;line-height:1.3;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.badge{flex:none;font:500 .72rem ui-monospace,monospace;color:var(--muted)}
.message{margin:.25rem 0 1rem;color:color-mix(in srgb,CanvasText 85%,transparent)}
h2{margin:1rem 0 .35rem;font-size:.8rem;font-weight:600;color:var(--muted)}
.suggestion{margin:.2rem 0 .5rem}
.quiet,.notes{color:var(--muted)}
a{color:LinkText}
figure{margin:0 0 1rem;border:1px solid var(--line);border-radius:.4rem;overflow:hidden}
figure.quiet{opacity:.85}
figcaption{display:flex;gap:.6rem;align-items:baseline;padding:.35rem .75rem;border-bottom:1px solid var(--line);font-size:.85rem}
figcaption .label{font-weight:600}.path{font:.8rem ui-monospace,monospace;text-decoration:none}.path:hover{text-decoration:underline}
pre{margin:0;padding:.5rem 0;background:var(--code-bg);font:.83rem/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;overflow-x:auto}
pre code{display:block}
.row{display:grid;grid-template-columns:3.2rem 1fr}
.gutter{padding-right:.9rem;text-align:right;color:var(--muted);user-select:none}
.code{white-space:pre-wrap;overflow-wrap:anywhere;padding-right:.75rem}
.row.marked{background:color-mix(in srgb,var(--red) 7%,transparent)}
mark{background:none;color:inherit;text-decoration:underline wavy var(--red);text-underline-offset:3px;text-decoration-skip-ink:none}
.removed{background:color-mix(in srgb,#d1242f 11%,transparent)}.added{background:color-mix(in srgb,#1a7f37 13%,transparent)}
.removed .gutter{color:#d1242f}.added .gutter{color:#1a7f37}
.diff{border:1px solid var(--line);border-radius:.4rem;overflow:hidden;margin-bottom:1rem}
.diff-path{margin:0;padding:.35rem .75rem;border-bottom:1px solid var(--line);font:.8rem ui-monospace,monospace;color:var(--muted)}
.choices{display:flex;gap:1rem;margin:.25rem 0 .5rem;font:.85rem ui-monospace,monospace}
.actions{display:flex;align-items:center;gap:.75rem;margin:-.4rem 0 1rem}.actions .status{margin:0;color:var(--muted);font-size:.85rem}
.apply{padding:.35rem .8rem;border:1px solid color-mix(in srgb,#1a7f37 60%,transparent);border-radius:.35rem;background:color-mix(in srgb,#1a7f37 14%,Canvas);color:inherit;font:600 .85rem system-ui,sans-serif;cursor:pointer}.apply:disabled{opacity:.6;cursor:default}.apply:focus-visible{outline:2px solid LinkText;outline-offset:2px}
.pair{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:1rem}
@media (max-width:52rem){.pair{grid-template-columns:1fr}}
.variant-change .change h2{margin-top:.75rem}
.notes{margin-top:.5rem;padding-top:.5rem;border-top:1px solid var(--line);font-size:.85rem}.notes p{margin:.25rem 0}
details.more{margin-top:.75rem;border-top:1px solid var(--line);padding-top:.5rem}
summary{cursor:pointer;font-weight:600;font-size:.9rem}
pre.plain{padding:.75rem;white-space:pre-wrap;overflow-wrap:anywhere}
.t-keyword,.t-control{color:light-dark(#8250df,#d2a8ff)}.t-tag{color:light-dark(#116329,#7ee787)}.t-attribute{color:light-dark(#0550ae,#79c0ff)}.t-string{color:light-dark(#0a3069,#a5d6ff)}.t-number{color:light-dark(#953800,#ffa657)}.t-comment{color:var(--muted);font-style:italic}
`;
