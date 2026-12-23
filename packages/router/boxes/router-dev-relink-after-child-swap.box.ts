import { box } from '@async/witness';

const FIXTURE = 'fixtures/router';
const PAGE = `${FIXTURE}/pages/berths.tsrx`;
const LIST = `${FIXTURE}/components/BerthList.tsrx`;
const ROW = `${FIXTURE}/components/BerthRow.tsrx`;
const FLAG = `${FIXTURE}/components/BerthFlag.tsrx`;
const PENNANT = `${FIXTURE}/components/BerthPennant.tsrx`;
const WAIT = { timeoutMs: 30_000 };

// The list hands each row closures over its item; the row only forwards them to the child it imports.
const page = `import { state } from '@markless/core';
import BerthList from '../components/BerthList.tsrx';

export default function Berths() @{
	let moored = state('none');

	<main>
		<h1 data-moored>Moored {moored}</h1>
		<BerthList onMoor={(name: string) => (moored = name)} />
	</main>
}
`;

const list = `import BerthRow from './BerthRow.tsrx';

export default function BerthList({ onMoor }: { readonly onMoor: (name: string) => void }) @{
	const berths = ['north', 'south', 'east'];

	<ul>
		@for (const berth of berths; key berth) {
			<BerthRow name={berth} onMoor={() => onMoor(berth)} onLeave={() => onMoor('away from ' + berth)} />
		}
	</ul>
}
`;

const flagRow = `import BerthFlag from './BerthFlag.tsrx';

export default function BerthRow({ name, onMoor, onLeave }: { readonly name: string; readonly onMoor: () => void; readonly onLeave: () => void }) @{
	<li>
		<BerthFlag label={name} onRaise={onMoor} onLower={onLeave} />
	</li>
}
`;

const pennantRow = `import BerthPennant from './BerthPennant.tsrx';

export default function BerthRow({ name }: { readonly name: string }) @{
	<li>
		<BerthPennant label={name} />
		<small>{name}</small>
	</li>
}
`;

const flag = `export default function BerthFlag({ label, onRaise, onLower }: { readonly label: string; readonly onRaise: () => void; readonly onLower: () => void }) @{
	<span>
		<button data-raise={label} onClick={() => onRaise()}>Raise {label}</button>
		<button data-lower={label} onClick={() => onLower()}>Lower {label}</button>
	</span>
}
`;

const pennant = `import { state } from '@markless/core';

export default function BerthPennant({ label }: { readonly label: string }) @{
	let waves = state(0);

	<button data-wave={label} onClick={() => waves++}>{label} {waves}</button>
}
`;

export default box(
	{
		name: 'router dev: swapping the child a row component forwards closures to relinks the list and page that compose it',
		tags: ['router', 'dev', 'browser', 'hmr', 'link'],
		modes: ['dev'],
	},
	async ({ pipeline, project, browser, expect, receipt }) => {
		await project.edit.create(FLAG, flag);
		await project.edit.create(PENNANT, pennant);
		await project.edit.create(ROW, flagRow);
		await project.edit.create(LIST, list);
		await project.edit.create(PAGE, page);
		await pipeline.dev({
			config: (config) => ({
				...config,
				root: `${config.root}/${FIXTURE}`,
				configFile: `${config.root}/${FIXTURE}/vite.config.ts`,
			}),
		});

		const berths = await browser.visit('/berths');
		await berths.click('[data-raise="south"]', WAIT);
		await expect.page.text(berths, '[data-moored]', 'Moored south', WAIT);

		await project.edit(ROW, { replace: [flagRow, pennantRow] });
		await expect.page.exists(berths, '[data-wave="east"]', WAIT);
		await berths.click('[data-wave="east"]', WAIT);
		await expect.page.text(berths, '[data-wave="east"]', 'east 1', WAIT);

		await project.edit(ROW, { replace: [pennantRow, flagRow] });
		await expect.page.exists(berths, '[data-lower="north"]', WAIT);
		await berths.click('[data-lower="north"]', WAIT);
		await expect.page.text(berths, '[data-moored]', 'Moored away from north', WAIT);

		const fresh = await browser.visit('/berths');
		await fresh.click('[data-raise="east"]', WAIT);
		await expect.page.text(fresh, '[data-moored]', 'Moored east', WAIT);
		await expect.page.outcome(fresh, { consoleErrors: 0, failedRequests: 0 }, WAIT);
		await receipt.capture(
			'the list and page relinked against each swapped child without a restart',
		);
	},
);
