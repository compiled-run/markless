import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, test } from 'vitest';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const checker = join(repoRoot, 'scripts/ci/check-workflow.mjs');
const yaml = createRequire(join(repoRoot, 'packages/cli/package.json'))('yaml') as {
	parse(source: string): Workflow;
	stringify(value: unknown): string;
};
type Step = { 'continue-on-error'?: boolean; id?: string; name?: string; if?: string; env?: Record<string, string>; run?: string; uses?: string; with?: Record<string, string | boolean> };
type Job = { 'continue-on-error'?: boolean; if?: string; needs?: string[]; 'runs-on'?: string; env?: Record<string, string>; steps?: Step[] };
type Workflow = { jobs: Record<string, Job> };

const source = readFileSync(join(repoRoot, '.github/workflows/ci.yml'), 'utf8');
const scratch = mkdtempSync(join(tmpdir(), 'check-workflow-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

let variant = 0;
function problems(edit: (workflow: Workflow) => void): string {
	const workflow = yaml.parse(source);
	edit(workflow);
	const file = join(scratch, String(variant++), 'ci.yml');
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, yaml.stringify(workflow));
	try {
		execFileSync(process.execPath, [checker, file], { encoding: 'utf8', stdio: 'pipe' });
		return '';
	} catch (error) {
		return String((error as { stderr?: string }).stderr ?? '');
	}
}
const gateStep = (workflow: Workflow) =>
	workflow.jobs.test!.steps!.find((step) => step.id === 'gate')!;

describe('merge-queue-only lanes', () => {
	test('the committed workflow passes', () => {
		expect(problems(() => {})).toBe('');
	});

	test('a lane that skips pull requests but is missing from the gate list fails the check', () => {
		const found = problems((workflow) => {
			workflow.jobs['website-boxes']!.if = "github.event_name != 'pull_request'";
		});
		expect(found).toContain('does not list `website-boxes=${{needs.website-boxes.result}}`');
	});

	test('a lane dropped from the gate list fails the check', () => {
		const found = problems((workflow) => {
			const step = gateStep(workflow);
			step.env!.QUEUE_ONLY_RESULTS = step
				.env!.QUEUE_ONLY_RESULTS!.split(/\s+/)
				.filter((entry) => !entry.startsWith('build-scale='))
				.join(' ');
		});
		expect(found).toContain('does not list `build-scale=${{needs.build-scale.result}}`');
	});

	test('a lane without a content hash that the gate stops needing fails the check', () => {
		const found = problems((workflow) => {
			const gate = workflow.jobs.test!;
			gate.needs = gate.needs!.filter((name) => name !== 'package-manager-matrix');
		});
		expect(found).toContain('Job `test` does not need lane `package-manager-matrix`');
	});

	test('any other event condition on a lane fails the check', () => {
		const found = problems((workflow) => {
			workflow.jobs['build-warnings']!.if = "github.event_name == 'merge_group'";
		});
		expect(found).toContain(
			'Lane `build-warnings` gates on the event in a form the gate cannot hold to account',
		);
	});

	test('a required check that skips pull requests fails the check', () => {
		const found = problems((workflow) => {
			workflow.jobs.typecheck!.if = "github.event_name != 'pull_request'";
		});
		expect(found).toContain(
			'Job `typecheck` skips pull requests, but every pull request needs it to report.',
		);
	});

	test('a gate that reads the list on the wrong event fails the check', () => {
		const found = problems((workflow) => {
			const step = gateStep(workflow);
			step.run = step.run!.replace('"$EVENT" != "pull_request"', '"$EVENT" = "merge_group"');
		});
		expect(found).toContain('must read `QUEUE_ONLY_RESULTS` whenever');
	});

	test('receipts left on for pull requests while the box lanes skip them fails the check', () => {
		const found = problems((workflow) => {
			workflow.jobs.test!.env!.RUN_RECEIPTS = '${{ needs.lanes.outputs.run_receipts }}';
		});
		expect(found).toContain('has to set `RUN_RECEIPTS` false on them');
	});
});

test('a lane split over a matrix that saves its own marker fails the check', () => {
	const found = problems((workflow) => {
		const save = { name: 'Save the marker', uses: 'actions/cache/save@v4' };
		workflow.jobs['perf-guards']!.steps!.push(save);
	});
	expect(found).toContain('Lane `perf-guards` saves a cache marker from inside its own matrix');
});

describe('self-hosted routing', () => {
	test('a job listed for the PC under another job\'s name fails the check', () => {
		const found = problems((workflow) => {
			const job = workflow.jobs['build-scale']!;
			job['runs-on'] = job['runs-on']!.replace(' build-scale ', ' build-warnings ');
		});
		expect(found).toContain('Job `build-scale` is routed to a self-hosted runner under the name `build-warnings`');
	});

	test('a job sent to the PC without the job list fails the check', () => {
		const found = problems((workflow) => {
			workflow.jobs['build-scale']!['runs-on'] =
				"${{ github.event_name == 'merge_group' && vars.MERGE_QUEUE_LINUX_RUNNER || 'ubuntu-26.04' }}";
		});
		expect(found).toContain('Job `build-scale` runs on');
	});

	test('a step that needs root in a job a self-hosted runner can take fails the check', () => {
		const found = problems((workflow) => {
			const step = workflow.jobs.browser!.steps!.find(
				(each) => each.name === 'Install Playwright system dependencies',
			)!;
			step.if = "steps.lane.outputs.run == 'true'";
		});
		expect(found).toContain('Step `Install Playwright system dependencies` in `browser` needs root');
	});

	test('a job reading the runner image from lanes that runs elsewhere fails the check', () => {
		const found = problems((workflow) => {
			workflow.jobs['prepare-playwright']!['runs-on'] =
				"${{ github.event_name == 'merge_group' && contains(format(' {0} ', vars.MERGE_QUEUE_LINUX_JOBS), ' prepare-playwright ') && vars.MERGE_QUEUE_LINUX_RUNNER || 'ubuntu-26.04' }}";
		});
		expect(found).toContain("Job `prepare-playwright` keys a cache on `lanes`'s runner image");
	});

	test('a job the PC can take that keys its browser cache on lanes\' image fails the check', () => {
		const found = problems((workflow) => {
			const step = workflow.jobs.browser!.steps!.find((each) => each.id === 'playwright-cache')!;
			step.with!.key = String(step.with!.key).replace('steps.lane.outputs.image_os', 'needs.lanes.outputs.image_os');
		});
		expect(found).toContain("Job `browser` keys a cache on `lanes`'s runner image");
	});

	test('a job the PC can take that keys its browser cache on its own image probe passes', () => {
		expect(problems(() => {})).not.toContain("Job `browser` keys a cache on `lanes`'s runner image");
	});
});

test('a check that may fail without failing its job fails the check, as a step or as a job', () => {
	const found = problems((workflow) => {
		const steps = structuredClone(workflow.jobs.unit!.steps!);
		workflow.jobs.unit!.steps = steps;
		steps.find((step) => step.run?.includes('test'))!['continue-on-error'] = true;
		workflow.jobs.typecheck!['continue-on-error'] = true;
	});
	for (const name of ['unit', 'typecheck'])
		expect(found).toContain(`\`continue-on-error\` is set in job \`${name}\``);
});

describe('a checkout gets a second round', () => {
	// The steps are shared YAML anchors, so a job gets copies of its own before one is changed.
	const checkoutOf = (workflow: Workflow, name: string) => {
		const steps = structuredClone(workflow.jobs[name]!.steps!);
		workflow.jobs[name]!.steps = steps;
		const at = steps.findIndex((step) => step.id === 'checkout');
		expect(at).toBeGreaterThan(-1);
		return { steps, at };
	};
	const names = Object.entries(yaml.parse(source).jobs)
		.filter(([, job]) => job.steps?.some((step) => step.uses?.startsWith('actions/checkout')))
		.map(([name]) => name);

	test('a job without the second checkout fails the check, whichever job it is', () => {
		const found = problems((workflow) => {
			for (const name of names) {
				const { steps, at } = checkoutOf(workflow, name);
				steps.splice(at + 1, 1);
			}
		});
		for (const name of names) expect(found).toContain(`Job \`${name}\` does not follow its checkout`);
	});

	test('a plain checkout in a job fails the check', () => {
		const found = problems((workflow) => {
			const { steps, at } = checkoutOf(workflow, 'unit');
			steps.splice(at, 2, { uses: 'actions/checkout@v4', with: { 'persist-credentials': false } });
		});
		expect(found).toContain('Job `unit` has a checkout without `id: checkout`');
	});

	test('a second checkout with other settings fails the check', () => {
		const found = problems((workflow) => {
			const { steps, at } = checkoutOf(workflow, 'perf-guards');
			steps[at + 1]!.with = { 'persist-credentials': false };
		});
		expect(found).toContain('Job `perf-guards` checks out with other settings the second time.');
	});
});
