import type { atlas } from './atlas.ts';

export const art: ReturnType<typeof atlas> = {
	"coast": "#p0",
	"shore": "#p1",
	"borders": "#p2",
	"water": {
		"waves": "#p3",
		"rose": "#p4",
		"needle": "#p5"
	},
	"hills": {
		"peaks": "#p6",
		"snow": "#p7",
		"ridges": "#p8",
		"shade": "#p9"
	},
	"woods": {
		"trees": "#pa",
		"ink": "#pb"
	},
	"patch": "#pc",
	"slip": "#pd",
	"slipInk": "#pe",
	"scribble": "#pf",
	"spot": "#pg",
	"ring": "#ph",
	"screen": "#pi",
	"edge": "#pj",
	"rule": "#pk",
	"dots": "#pl",
	"stamp": {
		"paper": "#pm",
		"picture": "#pn",
		"edge": "#po",
		"redact": [
			"#pp",
			"#pq",
			"#pr"
		]
	}
};
