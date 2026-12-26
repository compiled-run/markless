// The class Markless adds to a file's elements, read from a real compile of a one-rule component at that path; used only when freezing the art.
import { compileTsrxModule } from '../../../../../packages/compiler/src/index.ts';

const SOURCE = `export default function Rex() @{
	<p class="rex">
		<style>
			.rex { color: brown; }
		</style>
	</p>
}
`;

export async function scopeOf(filename: string): Promise<string> {
	const result = await compileTsrxModule({ filename, source: SOURCE, symbols: [] });
	const scope = result.publicRenderPlan.styleScopes[0]?.scopeId;
	if (!scope) throw new Error(`No added class for ${filename}`);
	return scope;
}
