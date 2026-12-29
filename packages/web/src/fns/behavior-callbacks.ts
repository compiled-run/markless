// The behavior runtime for a page whose analysis found an attach or onVisible that calls one of its component's props.
import * as behaviors from '../resume-behaviors.ts';
import { callbackLoader } from './callback-loader.ts';

export const createBehaviorRuntime: typeof behaviors.createBehaviorRuntime = (input) =>
	behaviors.createBehaviorRuntime({ ...input, loadSymbol: callbackLoader(input.loadSymbol, input) });

export const activateAuthoredBehaviors: typeof behaviors.activateAuthoredBehaviors = (output, view, loadSymbol, page) =>
	behaviors.activateAuthoredBehaviors(output, view, callbackLoader(loadSymbol), page);
