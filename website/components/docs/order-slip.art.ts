// Written by start-with-agent.test.ts from order-slip.ts. Run `vp test -u` to refresh.
import type { drawing } from './order-slip.ts';

export const art: ReturnType<typeof drawing> = {
	"width": 460,
	"height": 460,
	"tear": 340,
	"body": {
		"paper": "#p0",
		"shadow": {
			"wash": "#p1",
			"hatch": "#p2"
		},
		"ink": "#p3",
		"curl": "#p4",
		"rules": "#p5",
		"feed": {
			"d": "#p6",
			"length": 390.1
		},
		"torn": {
			"paper": "#p7",
			"ink": "#p8"
		}
	},
	"stamps": [
		{
			"key": 0,
			"x": 44,
			"y": 180,
			"turn": -2.2,
			"wash": "#p9",
			"ink": "#pa",
			"tone": "#pb"
		},
		{
			"key": 1,
			"x": 230,
			"y": 180,
			"turn": 1.8,
			"wash": "#pc",
			"ink": "#pd",
			"tone": "#pe"
		},
		{
			"key": 2,
			"x": 44,
			"y": 258,
			"turn": 1.4,
			"wash": "#pf",
			"ink": "#pg",
			"tone": "#ph"
		},
		{
			"key": 3,
			"x": 230,
			"y": 258,
			"turn": -2,
			"wash": "#pi",
			"ink": "#pj",
			"tone": "#pk"
		}
	],
	"stub": {
		"paper": "#pl",
		"shadow": {
			"wash": "#pm",
			"hatch": "#pn"
		},
		"ink": "#po",
		"holes": "#pp",
		"notches": "#pq",
		"tone": "#pr",
		"rip": {
			"d": "#ps",
			"length": 464
		}
	},
	"scissors": "#pt"
};
