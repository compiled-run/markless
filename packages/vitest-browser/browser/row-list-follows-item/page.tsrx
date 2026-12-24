import { state } from '@markless/core';
import Card from './card.tsrx';
export default function Page() @{
	let jobs = state([{ id: 1, name: 'a', tags: ['t'] }, { id: 5, name: 'b', tags: ['t'] }]);
	<section>
		<button data-replace onClick={() => (jobs = jobs.map((job, i) => (i === 0 ? { ...job, id: 2 } : job)))}>Replace</button>
		<button data-tags onClick={() => (jobs = jobs.map((job, i) => (i === 0 ? { ...job, tags: ['t', 'u'] } : job)))}>Tags</button>
		<button data-field onClick={() => (jobs[0].id = 3)}>Field</button>
		<button data-field-again onClick={() => (jobs[0].id = 4)}>Again</button>
		@for (const job of jobs; key job.name) {
			<div><Card job={job} /></div>
		}
	</section>
}
