// How many times each statement ran in this process, as the fixture's SQL tool counts them.
export default function sqlRuns() {
	return Response.json((globalThis as { [key: symbol]: unknown })[Symbol.for('fixture:sql-runs')] ?? {});
}
