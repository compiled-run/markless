import { describe, expect, it } from 'vitest';
import { transformHtmlSource } from '../../src/vite/html-transform.ts';
import { parseSource } from '../../src/vite/tsrx-ast.ts';

describe('html transform', () => {
	it('appends html attribute helper from document.tsx root Html props', () => {
		const source = `import { Html } from "@markless/router";
import type { PageProps } from "@markless/router";

export default (props: PageProps) => {
  return (
    <Html lang="en" data-path={props.url.pathname} data-status={String(props.status)} data-marklessRouter>
      <head />
      <body>
        {props.children}
      </body>
    </Html>
  );
};
`;

		const transformed = transform(source);

		expect(transformed).toContain('export default (props: PageProps)');
		expect(transformed).toContain(
			'export function __marklessRouterHtmlAttributes(props: PageProps)',
		);
		expect(transformed).toContain('"lang": "en"');
		expect(transformed).toContain('"data-path": props.url.pathname');
		expect(transformed).toContain('"data-status": String(props.status)');
		expect(transformed).toContain('"data-marklessRouter": true');
		expect(transformed).not.toContain('marklessRouter-html');
		expect(transformed).not.toContain('html.replace');
	});

	it('appends html attribute helper from document.jsx root Html props', () => {
		const source = `import { Html } from "@markless/router";

export default (props) => {
  return (
    <Html lang="en" data-path={props.url.pathname}>
      <body>
        {props.children}
      </body>
    </Html>
  );
};
`;

		const transformed = transform(source, '/project/document.jsx');

		expect(transformed).toContain('export function __marklessRouterHtmlAttributes(props)');
		expect(transformed).toContain('"data-path": props.url.pathname');
	});

	it('rejects document.tsx when the default component root is not Html', () => {
		expect(() =>
			transform(
				`import { Html } from "@markless/router";

export default () => {
  return <body />;
};
`,
			),
		).toThrow(
			'MarklessRouter expected document.tsx or document.jsx to return <Html> at the top level',
		);
	});

	it('rejects Html attributes that capture render-time locals', () => {
		expect(() =>
			transform(
				`import { Html } from "@markless/router";

export default (props) => {
  const section = props.url.pathname.split("/")[1] || "home";

  return (
    <Html lang="en" data-section={section}>
      <body>
        {props.children}
      </body>
    </Html>
  );
};
`,
			),
		).toThrow('MarklessRouter cannot use "section" in <Html data-section={...}>');
	});

	it('allows Html attributes that name their own locals, types and destructured props', () => {
		const transformed = transform(`export default ({ url, tags }: PageProps) => (
  <Html lang={String(url.lang as Lang)} data-tags={tags.map((tag) => tag.id).join()}><body /></Html>
);
`);
		expect(transformed).toContain('"lang": String(url.lang as Lang)');
		expect(transformed).toContain('"data-tags": tags.map((tag) => tag.id).join()');
	});

	it('rejects Html spread attributes', () => {
		expect(() =>
			transform(
				`import { Html } from "@markless/router";

export default (props) => {
  return (
    <Html {...props.html}>
      <body>
        {props.children}
      </body>
    </Html>
  );
};
`,
			),
		).toThrow('MarklessRouter does not support spreading props onto <Html> yet');
	});
});

function transform(source: string, id = '/project/document.tsx') {
	return transformHtmlSource(source, parseSource(source, id));
}
