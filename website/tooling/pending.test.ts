import { expect, it } from 'vitest';
import { dropPending } from './pending.ts';

it('cuts a pending part and its import whole on a page with emoji before them', () => {
	const page = `import Kept from './kept.tsui';
// 🙄
import Gone from './gone.tsui';

# Hello 🎉

<Pending>

<Gone />

</Pending>

<Kept /> stays.
`;
	expect(dropPending(page)).toBe(`import Kept from './kept.tsui';
// 🙄


# Hello 🎉



<Kept /> stays.
`);
});
