// Written by wired.test.ts from wired.ts. Run `vp test -u` to refresh.
import type { drawing } from './wired.ts';

export const art: ReturnType<typeof drawing> = {
	"views": [
		{
			"key": "wide",
			"width": 680,
			"height": 513,
			"fonts": {
				"finding": 15,
				"press": 16,
				"name": 13.5,
				"caption": 13.4
			},
			"shadow": {
				"wash": "#p0",
				"hatch": "#p1",
				"core": "#p2"
			},
			"card": {
				"key": "card",
				"tier": "source",
				"shell": "#p3",
				"paper": "#p4",
				"face": "#p5",
				"fine": "#p3",
				"tone": "#p3",
				"deep": "#p3",
				"pencil": "#p3",
				"pink": "#p6",
				"yellow": "#p7",
				"pool": "#p8",
				"edge": "#p9",
				"ink": "#pa",
				"texts": [],
				"screens": [],
				"matrix": "matrix(3.455 -0.212 -0.089 2.498 47.358 35.353)"
			},
			"glass": {
				"shadow": "#pb",
				"ringShadow": "#pc",
				"lens": "#pd",
				"band": "#pe",
				"tone": "#pf",
				"handle": "#pg",
				"ink": "#ph"
			},
			"findings": [
				{
					"key": "finding-0",
					"text": "<button>",
					"x": 44.8,
					"y": 226.9,
					"lead": "#pi"
				},
				{
					"key": "finding-1",
					"text": "shows the status",
					"x": 269.6,
					"y": 45.2,
					"lead": "#pj"
				},
				{
					"key": "finding-2",
					"text": "onClick → mark ready",
					"x": 188.6,
					"y": 242.3,
					"lead": "#pk"
				}
			],
			"parts": [
				{
					"key": "plan",
					"tier": "source",
					"shell": "#p3",
					"paper": "#pl",
					"face": "#pm",
					"fine": "#p3",
					"tone": "#p3",
					"deep": "#p3",
					"pencil": "#p3",
					"pink": "#pn",
					"yellow": "#po",
					"pool": "#pp",
					"edge": "#pq",
					"ink": "#pr",
					"texts": [],
					"screens": [
						{
							"key": "status",
							"m": "matrix(2.59 -0.01 -0.037 2.121 281.817 263.56)"
						}
					]
				},
				{
					"key": "mac",
					"tier": "native",
					"shell": "#ps",
					"paper": "#p3",
					"face": "#pt",
					"fine": "#pu",
					"tone": "#pv",
					"deep": "#pw",
					"pencil": "#p3",
					"pink": "#px",
					"yellow": "#py",
					"pool": "#pz",
					"edge": "#p10",
					"ink": "#p11",
					"texts": [],
					"screens": [
						{
							"key": "status",
							"m": "matrix(1.966 -0.098 -0.089 1.669 492.398 129.725)"
						}
					]
				},
				{
					"key": "browser",
					"tier": "native",
					"shell": "#p3",
					"paper": "#p12",
					"face": "#p13",
					"fine": "#p14",
					"tone": "#p15",
					"deep": "#p3",
					"pencil": "#p3",
					"pink": "#p16",
					"yellow": "#p17",
					"pool": "#p18",
					"edge": "#p19",
					"ink": "#p1a",
					"texts": [
						{
							"key": "url",
							"text": "beanshop.example",
							"m": "matrix(1.439 -0.005 0.097 1.039 491.422 17.858)",
							"size": 5.6,
							"kind": "url"
						}
					],
					"screens": [
						{
							"key": "status",
							"m": "matrix(1.984 -0.007 0.11 1.439 460.206 23.548)"
						}
					]
				},
				{
					"key": "iphone",
					"tier": "native",
					"shell": "#p1b",
					"paper": "#p3",
					"face": "#p1c",
					"fine": "#p1d",
					"tone": "#p3",
					"deep": "#p1e",
					"pencil": "#p3",
					"pink": "#p1f",
					"yellow": "#p1g",
					"pool": "#p1h",
					"edge": "#p1i",
					"ink": "#p1j",
					"texts": [],
					"screens": [
						{
							"key": "status",
							"m": "matrix(1.926 -0.008 0.143 1.61 507.692 307.103)"
						}
					]
				},
				{
					"key": "slot",
					"tier": "wanted",
					"shell": "#p3",
					"paper": "#p3",
					"face": "#p3",
					"fine": "#p3",
					"tone": "#p3",
					"deep": "#p3",
					"pencil": "#p1k",
					"pink": "#p3",
					"yellow": "#p3",
					"pool": "#p3",
					"edge": "#p3",
					"ink": "#p3",
					"texts": [],
					"screens": []
				}
			],
			"planNote": {
				"x": 207.1,
				"y": 402.6
			},
			"planWire": {
				"d": "#p1l",
				"length": 44.4
			},
			"planTag": {
				"shell": "#p3",
				"paper": "#p1m",
				"face": "#p3",
				"fine": "#p3",
				"tone": "#p1n",
				"deep": "#p3",
				"pencil": "#p3",
				"pink": "#p3",
				"yellow": "#p3",
				"pool": "#p3",
				"edge": "#p3",
				"ink": "#p1o",
				"texts": [
					{
						"key": "tag",
						"text": "status",
						"m": "matrix(2.681 -0.011 -0.152 2.271 173.863 336.293)",
						"size": 3.3,
						"kind": "tag"
					}
				],
				"screens": [],
				"origin": [
					193.3,
					279.9
				]
			},
			"arrows": [
				{
					"key": "browser",
					"status": "native",
					"d": "#p1p",
					"path": "#p1q",
					"word": "click",
					"stack": true,
					"x": 394.9,
					"y": 41.1,
					"top": 24.1,
					"length": 357.8
				},
				{
					"key": "iphone",
					"status": "native",
					"d": "#p1r",
					"path": "#p1s",
					"word": "touchUpInside",
					"stack": true,
					"x": 408.6,
					"y": 333.7,
					"top": 316.7,
					"length": 167.4
				},
				{
					"key": "mac",
					"status": "native",
					"d": "#p1t",
					"path": "#p1u",
					"word": "action",
					"stack": true,
					"x": 422.3,
					"y": 219.6,
					"top": 202.6,
					"length": 218
				},
				{
					"key": "slot",
					"status": "wanted",
					"d": "#p1v",
					"path": "#p1w",
					"word": "?",
					"stack": false,
					"x": 436.4,
					"y": 391.1,
					"top": 391.1,
					"length": 86.2
				}
			],
			"labels": [
				{
					"key": "browser",
					"name": "BROWSER",
					"x": 535.9,
					"y": 105.1
				},
				{
					"key": "iphone",
					"name": "IPHONE",
					"x": 581.3,
					"y": 395.4
				},
				{
					"key": "mac",
					"name": "MAC",
					"x": 565,
					"y": 280.3
				}
			],
			"adapter": {
				"x": 419.8,
				"y": 498.9
			}
		},
		{
			"key": "tall",
			"width": 360,
			"height": 833,
			"fonts": {
				"finding": 15,
				"press": 16,
				"name": 13.5,
				"caption": 13.4
			},
			"shadow": {
				"wash": "#p1x",
				"hatch": "#p1y",
				"core": "#p1z"
			},
			"card": {
				"key": "card",
				"tier": "source",
				"shell": "#p3",
				"paper": "#p20",
				"face": "#p21",
				"fine": "#p3",
				"tone": "#p3",
				"deep": "#p3",
				"pencil": "#p3",
				"pink": "#p22",
				"yellow": "#p23",
				"pool": "#p24",
				"edge": "#p25",
				"ink": "#p26",
				"texts": [],
				"screens": [],
				"matrix": "matrix(3.375 -0.164 0.059 2.189 28.752 39.403)"
			},
			"glass": {
				"shadow": "#p27",
				"ringShadow": "#p28",
				"lens": "#p29",
				"band": "#p2a",
				"tone": "#p2b",
				"handle": "#p2c",
				"ink": "#p2d"
			},
			"findings": [
				{
					"key": "finding-0",
					"text": "<button>",
					"x": 60,
					"y": 213.1,
					"lead": "#p2e"
				},
				{
					"key": "finding-1",
					"text": "shows the status",
					"x": 198,
					"y": 22,
					"lead": "#p2f"
				},
				{
					"key": "finding-2",
					"text": "onClick → mark ready",
					"x": 110.3,
					"y": 230,
					"lead": "#p2g"
				}
			],
			"parts": [
				{
					"key": "plan",
					"tier": "source",
					"shell": "#p3",
					"paper": "#p2h",
					"face": "#p2i",
					"fine": "#p3",
					"tone": "#p3",
					"deep": "#p3",
					"pencil": "#p3",
					"pink": "#p2j",
					"yellow": "#p2k",
					"pool": "#p2l",
					"edge": "#p2m",
					"ink": "#p2n",
					"texts": [],
					"screens": [
						{
							"key": "status",
							"m": "matrix(2.512 -0.009 0.073 1.856 223.567 248.825)"
						}
					]
				},
				{
					"key": "mac",
					"tier": "native",
					"shell": "#p2o",
					"paper": "#p3",
					"face": "#p2p",
					"fine": "#p2q",
					"tone": "#p2r",
					"deep": "#p2s",
					"pencil": "#p3",
					"pink": "#p2t",
					"yellow": "#p2u",
					"pool": "#p2v",
					"edge": "#p2w",
					"ink": "#p2x",
					"texts": [],
					"screens": [
						{
							"key": "status",
							"m": "matrix(1.623 -0.089 0.141 1.227 21.999 510.826)"
						}
					]
				},
				{
					"key": "browser",
					"tier": "native",
					"shell": "#p3",
					"paper": "#p2y",
					"face": "#p2z",
					"fine": "#p30",
					"tone": "#p31",
					"deep": "#p3",
					"pencil": "#p3",
					"pink": "#p32",
					"yellow": "#p33",
					"pool": "#p34",
					"edge": "#p35",
					"ink": "#p36",
					"texts": [
						{
							"key": "url",
							"text": "beanshop.example",
							"m": "matrix(1.392 -0.005 -0.056 1.121 58.403 409.719)",
							"size": 5.6,
							"kind": "url"
						}
					],
					"screens": [
						{
							"key": "status",
							"m": "matrix(1.629 -0.006 -0.087 1.317 27.381 415.869)"
						}
					]
				},
				{
					"key": "iphone",
					"tier": "native",
					"shell": "#p37",
					"paper": "#p3",
					"face": "#p38",
					"fine": "#p39",
					"tone": "#p3",
					"deep": "#p3a",
					"pencil": "#p3",
					"pink": "#p3b",
					"yellow": "#p3c",
					"pool": "#p3d",
					"edge": "#p3e",
					"ink": "#p3f",
					"texts": [],
					"screens": [
						{
							"key": "status",
							"m": "matrix(1.607 -0.007 -0.085 1.47 28.408 668.834)"
						}
					]
				},
				{
					"key": "slot",
					"tier": "wanted",
					"shell": "#p3",
					"paper": "#p3",
					"face": "#p3",
					"fine": "#p3",
					"tone": "#p3",
					"deep": "#p3",
					"pencil": "#p3g",
					"pink": "#p3",
					"yellow": "#p3",
					"pool": "#p3",
					"edge": "#p3",
					"ink": "#p3",
					"texts": [],
					"screens": []
				}
			],
			"planNote": {
				"x": 156.3,
				"y": 373.4
			},
			"planWire": {
				"d": "#p3h",
				"length": 41.3
			},
			"planTag": {
				"shell": "#p3",
				"paper": "#p3i",
				"face": "#p3",
				"fine": "#p3",
				"tone": "#p3j",
				"deep": "#p3",
				"pencil": "#p3",
				"pink": "#p3",
				"yellow": "#p3",
				"pool": "#p3",
				"edge": "#p3",
				"ink": "#p3k",
				"texts": [
					{
						"key": "tag",
						"text": "status",
						"m": "matrix(2.604 -0.01 -0.035 1.993 122.467 312.554)",
						"size": 3.3,
						"kind": "tag"
					}
				],
				"screens": [],
				"origin": [
					138.5,
					263.2
				]
			},
			"arrows": [
				{
					"key": "browser",
					"status": "native",
					"d": "#p3l",
					"path": "#p3m",
					"word": "click",
					"stack": true,
					"x": 221.1,
					"y": 422.8,
					"top": 405.8,
					"length": 292.6
				},
				{
					"key": "iphone",
					"status": "native",
					"d": "#p3n",
					"path": "#p3o",
					"word": "touchUpInside",
					"stack": true,
					"x": 249.2,
					"y": 681.5,
					"top": 664.5,
					"length": 574.7
				},
				{
					"key": "mac",
					"status": "native",
					"d": "#p3p",
					"path": "#p3q",
					"word": "action",
					"stack": false,
					"x": 236.4,
					"y": 572.9,
					"top": 572.9,
					"length": 454.9
				},
				{
					"key": "slot",
					"status": "wanted",
					"d": "#p3r",
					"path": "#p3s",
					"word": "?",
					"stack": false,
					"x": 253.9,
					"y": 722,
					"top": 722,
					"length": 481.6
				}
			],
			"labels": [
				{
					"key": "browser",
					"name": "BROWSER",
					"x": 84.1,
					"y": 492.6
				},
				{
					"key": "iphone",
					"name": "IPHONE",
					"x": 84.6,
					"y": 751.9
				},
				{
					"key": "mac",
					"name": "MAC",
					"x": 82.9,
					"y": 641.1
				}
			],
			"adapter": {
				"x": 267.8,
				"y": 818.5
			}
		}
	]
};
