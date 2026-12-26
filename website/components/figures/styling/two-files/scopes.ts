// The class Markless adds to a file's elements, read from a real compile of a one-rule component at that path; used only when freezing the art.
import { compileTsrxModule } from '../../../../../packages/compiler/src/index.ts';

const SOURCE = `export default function Card() @{
	<div class="card">
		<style>
			.card { background: pink; }
		</style>
	</div>
}
`;

export async function scopeOf(filename: string): Promise<string> {
	const result = await compileTsrxModule({ filename, source: SOURCE, symbols: [] });
	const scope = result.publicRenderPlan.styleScopes[0]?.scopeId;
	if (!scope) throw new Error(`No added class for ${filename}`);
	return scope;
}

/** The two files both figures draw, keyed by the card each one makes. */
export async function scopesOfFiles() {
	return { profile: await scopeOf('src/profile.tsui'), product: await scopeOf('src/product.tsui') };
}
