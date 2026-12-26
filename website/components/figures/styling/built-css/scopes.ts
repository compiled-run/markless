// The class Markless adds to a file, read from a real compile of each file's rule at its path; used only when freezing the art and in the test.
import { compileTsrxModule } from '../../../../../packages/compiler/src/index.ts';
import { FILES, type File, type Scopes } from './model.ts';

const source = (colour: string) => `export default function Card() @{
	<article class="card">
		<style>
			.card {
				background: ${colour};
			}
		</style>
	</article>
}
`;

/** The added class and the scoped CSS the compiler makes of one file's rule. */
export async function compiled(file: File): Promise<{ scope: string; css: string }> {
	const { path, colour } = FILES[file];
	const result = await compileTsrxModule({ filename: path, source: source(colour), symbols: [] });
	const style = result.publicRenderPlan.styleScopes[0];
	if (!style) throw new Error(`No added class for ${path}`);
	return { scope: style.scopeId, css: style.cssText };
}

export async function scopes(): Promise<Scopes> {
	return { profile: (await compiled('profile')).scope, product: (await compiled('product')).scope };
}
