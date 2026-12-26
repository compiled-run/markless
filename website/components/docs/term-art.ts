// Written by term.test.ts from term-ink.ts. Run `vp test -u` to refresh.
import type { drawing } from './term-ink.ts';

export const art: ReturnType<typeof drawing> = {
	"width": 200,
	"height": 128,
	"elements": {
		"paper": "#p0",
		"cover": "#p1",
		"pink": "#p2",
		"hatch": "#p3",
		"ink": "#p4",
		"fine": "#p5",
		"labels": [
			{
				"key": "h1",
				"x": 139,
				"y": 30,
				"text": "<h1>",
				"tilt": -4
			},
			{
				"key": "p",
				"x": 140,
				"y": 60,
				"text": "<p>",
				"tilt": 3
			},
			{
				"key": "button",
				"x": 138,
				"y": 93,
				"text": "<button>",
				"tilt": -3
			}
		]
	},
	"events": {
		"paper": "#p1",
		"cover": "#p6",
		"pink": "#p7",
		"hatch": "#p8",
		"ink": "#p9",
		"fine": "#pa",
		"labels": [
			{
				"key": "onclick",
				"x": 14,
				"y": 22,
				"text": "onClick",
				"tilt": -5
			}
		]
	},
	"values": {
		"paper": "#pb",
		"cover": "#p1",
		"pink": "#pc",
		"hatch": "#p1",
		"ink": "#pd",
		"fine": "#pe",
		"labels": [
			{
				"key": "value",
				"x": 138,
				"y": 56,
				"text": "value",
				"tilt": -3
			}
		]
	},
	"instructions": {
		"paper": "#pf",
		"cover": "#p1",
		"pink": "#p1",
		"hatch": "#p1",
		"ink": "#pg",
		"fine": "#ph",
		"labels": [
			{
				"key": "one",
				"x": 31,
				"y": 40,
				"text": "1",
				"tilt": -4
			},
			{
				"key": "two",
				"x": 31,
				"y": 66,
				"text": "2",
				"tilt": 2
			},
			{
				"key": "three",
				"x": 31,
				"y": 92,
				"text": "3",
				"tilt": -3
			},
			{
				"key": "block",
				"x": 138,
				"y": 66,
				"text": "@{ }",
				"tilt": -3
			}
		]
	},
	"component": {
		"paper": "#pi",
		"cover": "#p1",
		"pink": "#p1",
		"hatch": "#pj",
		"ink": "#pk",
		"fine": "#pl",
		"labels": [
			{
				"key": "avatar",
				"x": 10,
				"y": 32,
				"text": "<Avatar />",
				"tilt": -4
			}
		]
	},
	"pagesFolder": {
		"paper": "#pm",
		"cover": "#p1",
		"pink": "#p1",
		"hatch": "#pn",
		"ink": "#po",
		"fine": "#pp",
		"labels": [
			{
				"key": "pages",
				"x": 23,
				"y": 22,
				"text": "pages",
				"tilt": -2
			},
			{
				"key": "menu",
				"x": 31,
				"y": 50,
				"text": "menu.tsui",
				"tilt": 1
			},
			{
				"key": "shop",
				"x": 36,
				"y": 78,
				"text": "shop",
				"tilt": -1
			},
			{
				"key": "hats",
				"x": 46,
				"y": 106,
				"text": "hats.tsui",
				"tilt": 1
			},
			{
				"key": "menu-address",
				"x": 146,
				"y": 48,
				"text": "/menu",
				"tilt": -3
			},
			{
				"key": "hats-address",
				"x": 134,
				"y": 104,
				"text": "/shop/hats",
				"tilt": -2
			}
		]
	},
	"middleware": {
		"paper": "#pq",
		"cover": "#p1",
		"pink": "#pr",
		"hatch": "#p1",
		"ink": "#ps",
		"fine": "#pt",
		"labels": [
			{
				"key": "request",
				"x": 14,
				"y": 62,
				"text": "/menu",
				"tilt": -3
			},
			{
				"key": "file",
				"x": 74,
				"y": 116,
				"text": "middleware",
				"tilt": -2
			},
			{
				"key": "page",
				"x": 164,
				"y": 104,
				"text": "page",
				"tilt": 2
			}
		]
	},
	"inText": {
		"paper": "#pu",
		"cover": "#p1",
		"pink": "#pv",
		"hatch": "#p1",
		"ink": "#pw",
		"fine": "#px",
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
		"pink": "#py",
		"hatch": "#p1",
		"ink": "#pz",
		"fine": "#p10",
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
		"cover": "#p6",
		"pink": "#p11",
		"hatch": "#p8",
		"ink": "#p12",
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

/** The sprite id of an empty outline, for a card with no sketch. */
export const BLANK_INK = "#p1";
