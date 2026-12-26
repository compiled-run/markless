// Tests measure gzip and brotli bytes, and those bytes depend on the compressor the Node binary was built with.

/** The Node major versions the workflow's actions/setup-node steps install. */
export function workflowNodeMajors(doc) {
	const majors = new Set();
	for (const job of Object.values(doc?.jobs ?? {}))
		for (const step of job.steps ?? []) {
			if (typeof step.uses !== 'string' || !step.uses.startsWith('actions/setup-node@')) continue;
			const major = /^v?(\d+)/.exec(String(step.with?.['node-version'] ?? ''))?.[1];
			if (major) majors.add(Number(major));
		}
	return [...majors];
}

/** Why this Node cannot reproduce CI's results, or null when it can. */
export function nodeBuildProblem({ version, execPath, zlib, sharedZlib, sharedBrotli }, majors) {
	const problems = [];
	const major = Number(/^v?(\d+)/.exec(version)?.[1]);
	if (majors.length && !majors.includes(major))
		problems.push(`it is Node ${version}, and CI runs Node ${majors.join(' or ')}`);
	if (sharedZlib || sharedBrotli)
		problems.push(
			`it was built against the system's ${[sharedZlib && `zlib (${zlib})`, sharedBrotli && 'brotli'].filter(Boolean).join(' and ')}, and CI runs the official Node build, which bundles its own, so gzip and brotli byte counts differ`,
		);
	if (!problems.length) return null;
	const wanted = majors.length ? `an official Node ${majors.join(' or ')} build` : 'an official Node build';
	return [
		`ci:local refuses ${execPath}: ${problems.join('; ')}. Its results would not match CI, red or green.`,
		`To fix: put ${wanted} (fnm, nvm or nodejs.org) ahead of it on PATH, then run the command again. Homebrew's node is built against the system zlib.`,
	].join('\n');
}

/** The facts about the running Node binary that nodeBuildProblem reads. */
export function runningNode() {
	return {
		version: process.version,
		execPath: process.execPath,
		zlib: process.versions.zlib,
		sharedZlib: Boolean(process.config.variables.node_shared_zlib),
		sharedBrotli: Boolean(process.config.variables.node_shared_brotli),
	};
}
