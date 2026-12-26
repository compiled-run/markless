export const jobs = [
	{ id: 1, title: 'Fix the lift', state: 'open' },
	{ id: 2, title: 'Paint the hall', state: 'done' },
	{ id: 3, title: 'Lift the rug', state: 'done' },
	{ id: 4, title: 'Clean the windows', state: 'open' },
];

export async function listJobs(url: URL) {
	await new Promise((done) => setTimeout(done, 5));
	const state = url.searchParams.get('state') || '';
	const q = url.searchParams.get('q') || '';
	return jobs.filter((job) => (!state || job.state === state) && job.title.includes(q));
}
