import { releaseVisitorArm } from '../src/visitor-gate.ts';

export default function release() {
	return { released: releaseVisitorArm() };
}
