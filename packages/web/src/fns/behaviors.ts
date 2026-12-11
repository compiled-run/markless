// The behavior runtime, reached only through globalThis.__marklessBehaviors, which a compiled module installs when its analysis found attach or onVisible.
export { activateAuthoredBehaviors, createBehaviorRuntime } from '../resume-behaviors.ts';
