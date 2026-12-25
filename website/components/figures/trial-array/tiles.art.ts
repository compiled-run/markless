// Written by trial-array.test.ts from trial-array.ts. Run this test with -u to refresh.
import type { drawing } from './trial-array.ts';

export const tiles: ReturnType<typeof drawing>['tiles'] = {
	"width": 640,
	"height": 236,
	"base": 178,
	"size": 58,
	"track": {
		"slots": [
			40,
			106,
			172,
			238,
			304,
			370,
			436
		],
		"entry": 547,
		"exit": 547,
		"hop": 74,
		"lift": {
			"push": 92,
			"pop": 92
		}
	},
	"pencil": "#p0",
	"rack": {
		"fill": "#p1",
		"ink": "#p2",
		"shade": "#p3"
	},
	"index": [
		{
			"x": 69,
			"i": 0
		},
		{
			"x": 135,
			"i": 1
		},
		{
			"x": 201,
			"i": 2
		},
		{
			"x": 267,
			"i": 3
		},
		{
			"x": 333,
			"i": 4
		},
		{
			"x": 399,
			"i": 5
		},
		{
			"x": 465,
			"i": 6
		}
	],
	"indexY": 198,
	"tile": {
		"fill": "#p4",
		"ink": "#p5",
		"shade": "#p6",
		"lx": 29,
		"ly": 161
	},
	"pieces": [
		{
			"id": "s1",
			"letter": "S"
		},
		{
			"id": "t1",
			"letter": "T"
		},
		{
			"id": "o1",
			"letter": "O"
		},
		{
			"id": "p1",
			"letter": "P"
		},
		{
			"id": "s2",
			"letter": "S"
		},
		{
			"id": "e1",
			"letter": "E"
		},
		{
			"id": "a1",
			"letter": "A"
		}
	],
	"bag": {
		"mouth": "#p7",
		"mouthInk": "#p8",
		"fill": "#p9",
		"ink": "#pa",
		"shade": "#pb"
	}
};
