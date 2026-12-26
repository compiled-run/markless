// Run as a child process: upgrades the app in argv[2] and kills itself at the step argv[3] names.
import { applyPlan } from '../../src/upgrade-tsui/apply.ts';
import { planUpgrade, toolsOf } from '../../src/upgrade-tsui/plan.ts';
import { readProject } from '../../src/upgrade-tsui/project-files.ts';

const [, , root = '', stopAt = ''] = process.argv;
const project = readProject(root);
applyPlan(root, project.git, planUpgrade(project, await toolsOf(root, project)), (step) => {
	if (step === stopAt) process.kill(process.pid, 'SIGKILL');
});
