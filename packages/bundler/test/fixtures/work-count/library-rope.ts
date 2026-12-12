import { CatmullRomCurve3 } from 'three/src/extras/curves/CatmullRomCurve3.js';
import { Vector3 } from 'three/src/math/Vector3.js';

/** A rope hung between two posts and settled under gravity: its points' positions after `steps` steps. */
export function settledRope(points: number, steps: number) {
	const curve = new CatmullRomCurve3([
		new Vector3(0, 2, 0),
		new Vector3(1.5, 1.6, 0.2),
		new Vector3(3, 2, 0),
	]);
	const now = curve.getSpacedPoints(points - 1);
	const before = now.map((point) => point.clone());
	const rest = now[0]!.distanceTo(now[1]!);
	const gravity = new Vector3(0, -9.8 / 3600, 0);
	const pull = new Vector3();
	for (let step = 0; step < steps; step++) {
		for (let i = 1; i < points - 1; i++) {
			const point = now[i]!;
			pull.subVectors(point, before[i]!).multiplyScalar(0.99).add(gravity);
			before[i]!.copy(point);
			point.add(pull);
		}
		for (let pass = 0; pass < 8; pass++)
			for (let i = 0; i < points - 1; i++) {
				pull.subVectors(now[i + 1]!, now[i]!);
				pull.setLength((pull.length() - rest) / 2);
				if (i > 0) now[i]!.add(pull);
				if (i + 1 < points - 1) now[i + 1]!.sub(pull);
			}
	}
	return new Float32Array(now.flatMap((point) => point.toArray()));
}
