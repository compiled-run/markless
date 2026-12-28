// Written by brace-places.test.ts from brace-places-ink.ts. Run `vp test -u` to refresh.
import type { drawing } from './brace-places-ink.ts';

export const art: ReturnType<typeof drawing> = {
	"inText": {
		"paper": "#p0",
		"cover": "#p1",
		"pink": "#p2",
		"hatch": "#p1",
		"ink": "#p3",
		"fine": "#p4",
		"labels": [
			{
				"key": "code",
				"x": 24,
				"y": 22,
				"text": "<p>{cool}% cool</p>",
				"tilt": -1
			},
			{
				"key": "page",
				"x": 72,
				"y": 97,
				"text": "40% cool",
				"tilt": -3
			}
		]
	},
	"inAttribute": {
		"paper": "#p1",
		"cover": "#p1",
		"pink": "#p5",
		"hatch": "#p1",
		"ink": "#p6",
		"fine": "#p7",
		"labels": [
			{
				"key": "code",
				"x": 18,
				"y": 22,
				"text": "style={'--cool:' + cool}",
				"tilt": -1
			}
		]
	},
	"asHandler": {
		"paper": "#p1",
		"cover": "#p8",
		"pink": "#p9",
		"hatch": "#pa",
		"ink": "#pb",
		"fine": "#p1",
		"labels": [
			{
				"key": "code",
				"x": 50,
				"y": 22,
				"text": "onClick={push}",
				"tilt": -1
			}
		]
	}
};
