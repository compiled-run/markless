// Written by object.test.ts from object.ts. Run the figure tests with -u to refresh.
import type { drawing } from './object.ts';

export const art: ReturnType<typeof drawing> = {
	"card": {
		"shadow": "#p0",
		"shadowHatch": "#p1",
		"body": "#p2",
		"ink": "#p3",
		"band": "#p4",
		"photo": "#p5",
		"photoHatch": "#p6",
		"photoInk": "#p7",
		"face": "#p8",
		"rules": "#p9",
		"pencil": "#pa",
		"washes": {
			"name": {
				"wash": "#pb",
				"pool": "#pc",
				"edge": "#pd"
			},
			"age": {
				"wash": "#pe",
				"pool": "#pf",
				"edge": "#pg"
			}
		},
		"strikes": {
			"name": {
				"d": "#ph",
				"length": 54
			},
			"age": {
				"d": "#pi",
				"length": 30
			}
		}
	},
	"alias": {
		"shadow": "#pj",
		"shadowHatch": "#pk",
		"body": "#pl",
		"ink": "#pm",
		"band": "#pn",
		"portrait": {
			"photo": "#p5",
			"frame": "#po",
			"backdrop": "#p6",
			"shirt": "#pp",
			"skin": "#pq",
			"hair": "#pr",
			"ink": "#ps",
			"hatch": "#pt",
			"disguise": {
				"skin": "#pu",
				"dark": "#pv",
				"fur": "",
				"ink": "#pw",
				"hatch": "#px"
			}
		},
		"rules": "#py",
		"pencil": "#pz",
		"washes": {
			"long": {
				"wash": "#p10",
				"pool": "#p11",
				"edge": "#p12"
			},
			"short": {
				"wash": "#p13",
				"pool": "#p14",
				"edge": "#p15"
			},
			"age": {
				"wash": "#p16",
				"pool": "#p17",
				"edge": "#p18"
			}
		},
		"strikes": {
			"long": {
				"d": "#p19",
				"length": 148
			},
			"short": {
				"d": "#p1a",
				"length": 44
			},
			"age": {
				"d": "#p1b",
				"length": 30
			}
		}
	},
	"form": {
		"shadow": "#p1c",
		"shadowHatch": "#p1d",
		"sheet": "#p1e",
		"ink": "#p1f",
		"band": "#p1g",
		"boxes": {
			"name": "#p1h",
			"age": "#p1i"
		},
		"boxInk": {
			"name": "#p1j",
			"age": "#p1k"
		},
		"rules": "#p1l",
		"pencil": "#p1m",
		"wash": {
			"wash": "#p1n",
			"pool": "#p1o",
			"edge": "#p1p"
		},
		"imprint": "#p1q",
		"strike": {
			"d": "#p1r",
			"length": 30
		}
	},
	"stamp": {
		"wood": "#p1s",
		"rubber": "#p1t",
		"ink": "#p1u",
		"shade": "#p1v",
		"rubberHatch": "#p1w",
		"contact": "#p1x"
	},
	"button": {
		"width": 150,
		"height": 50,
		"face": "#p1y",
		"side": "#p1z",
		"wash": "#p20",
		"ink": "#p21"
	},
	"layout": {
		"ROWS": {
			"label": 150,
			"old": 200,
			"now": 262,
			"name": 104,
			"age": 176
		},
		"SIZES": {
			"label": 13,
			"old": 15,
			"now": 34
		},
		"SLOTS": {
			"gone": 84,
			"first": 132,
			"second": 172,
			"newest": 214
		},
		"LINES": {
			"name": 104,
			"age": 226,
			"label": 54,
			"value": 140
		},
		"TRAIL_SIZES": {
			"old": 17,
			"now": 34
		},
		"ALIAS_ROWS": {
			"x": 150,
			"old": 200,
			"ageOld": 186,
			"nameLabel": 68,
			"name": 106,
			"ageLabel": 148,
			"age": 186
		},
		"ALIAS_CARD": {
			"w": 500,
			"h": 232
		}
	}
};
