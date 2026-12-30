// Written by tooling/guide-steps.test.ts from steps.ts.
export const STEP_LINES = {
	"vite.config.ts": [
		{
			"id": 0,
			"runs": [
				{
					"id": 0,
					"text": "export default",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 1,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 2,
					"text": "defineConfig",
					"style": "color:#6F42C1;--shiki-dark:var(--syntax-fn)"
				},
				{
					"id": 3,
					"text": "({",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 1,
			"runs": [
				{
					"id": 0,
					"text": "\tnitro: {",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 2,
			"runs": [
				{
					"id": 0,
					"text": "\t\tpreset: ",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "'cloudflare-module'",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 2,
					"text": ",",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 3,
			"runs": [
				{
					"id": 0,
					"text": "\t\tcloudflare: {",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 4,
			"runs": [
				{
					"id": 0,
					"text": "\t\t\twrangler: { name: ",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "'my-app'",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 2,
					"text": " },",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 5,
			"runs": [
				{
					"id": 0,
					"text": "\t\t},",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 6,
			"runs": [
				{
					"id": 0,
					"text": "\t},",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 7,
			"runs": [
				{
					"id": 0,
					"text": "\tplugins: [",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "markless",
					"style": "color:#6F42C1;--shiki-dark:var(--syntax-fn)"
				},
				{
					"id": 2,
					"text": "(), ",
					"style": "color:var(--ink)"
				},
				{
					"id": 3,
					"text": "router",
					"style": "color:#6F42C1;--shiki-dark:var(--syntax-fn)"
				},
				{
					"id": 4,
					"text": "()],",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 8,
			"runs": [
				{
					"id": 0,
					"text": "\t",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "// ...",
					"style": "color:#6A737D;--shiki-dark:var(--syntax-comment)"
				}
			]
		},
		{
			"id": 9,
			"runs": [
				{
					"id": 0,
					"text": "});",
					"style": "color:var(--ink)"
				}
			]
		}
	],
	".env": [
		{
			"id": 0,
			"runs": [
				{
					"id": 0,
					"text": "GOOGLE_KEY",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "=",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 2,
					"text": "your-key",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				}
			]
		}
	],
	"api/map.get.ts": [
		{
			"id": 0,
			"runs": [
				{
					"id": 0,
					"text": "import",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 1,
					"text": " { env } ",
					"style": "color:var(--ink)"
				},
				{
					"id": 2,
					"text": "from",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 3,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 4,
					"text": "'cloudflare:workers'",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 5,
					"text": ";",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 1,
			"runs": []
		},
		{
			"id": 2,
			"runs": [
				{
					"id": 0,
					"text": "const",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 1,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 2,
					"text": "maps",
					"style": "color:#005CC5;--shiki-dark:var(--syntax-num)"
				},
				{
					"id": 3,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 4,
					"text": "=",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				}
			]
		},
		{
			"id": 3,
			"runs": [
				{
					"id": 0,
					"text": "\t",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "'https://maps.googleapis.com/maps/api'",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 2,
					"text": ";",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 4,
			"runs": [
				{
					"id": 0,
					"text": "const",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 1,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 2,
					"text": "pizza",
					"style": "color:#005CC5;--shiki-dark:var(--syntax-num)"
				},
				{
					"id": 3,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 4,
					"text": "=",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 5,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 6,
					"text": "'1 Carmine St, NY'",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 7,
					"text": ";",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 5,
			"runs": [
				{
					"id": 0,
					"text": "const",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 1,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 2,
					"text": "home",
					"style": "color:#005CC5;--shiki-dark:var(--syntax-num)"
				},
				{
					"id": 3,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 4,
					"text": "=",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 5,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 6,
					"text": "'1 5th Ave, NY'",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 7,
					"text": ";",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 6,
			"runs": []
		},
		{
			"id": 7,
			"runs": [
				{
					"id": 0,
					"text": "export default function",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 1,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 2,
					"text": "map",
					"style": "color:#6F42C1;--shiki-dark:var(--syntax-fn)"
				},
				{
					"id": 3,
					"text": "() {",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 8,
			"runs": [
				{
					"id": 0,
					"text": "\t",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "const",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 2,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 3,
					"text": "ask",
					"style": "color:#005CC5;--shiki-dark:var(--syntax-num)"
				},
				{
					"id": 4,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 5,
					"text": "= new",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 6,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 7,
					"text": "URLSearchParams",
					"style": "color:#6F42C1;--shiki-dark:var(--syntax-fn)"
				},
				{
					"id": 8,
					"text": "({",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 9,
			"runs": [
				{
					"id": 0,
					"text": "\t\tsize: ",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "'600x400'",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 2,
					"text": ",",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 10,
			"runs": [
				{
					"id": 0,
					"text": "\t\tmarkers: ",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "`${",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 2,
					"text": "pizza",
					"style": "color:var(--ink)"
				},
				{
					"id": 3,
					"text": "}|${",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 4,
					"text": "home",
					"style": "color:var(--ink)"
				},
				{
					"id": 5,
					"text": "}`",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 6,
					"text": ",",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 11,
			"runs": [
				{
					"id": 0,
					"text": "\t\tkey: env.",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "GOOGLE_KEY",
					"style": "color:#005CC5;--shiki-dark:var(--syntax-num)"
				},
				{
					"id": 2,
					"text": ",",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 12,
			"runs": [
				{
					"id": 0,
					"text": "\t});",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 13,
			"runs": [
				{
					"id": 0,
					"text": "\t",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "return",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 2,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 3,
					"text": "fetch",
					"style": "color:#6F42C1;--shiki-dark:var(--syntax-fn)"
				},
				{
					"id": 4,
					"text": "(",
					"style": "color:var(--ink)"
				},
				{
					"id": 5,
					"text": "`${",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 6,
					"text": "maps",
					"style": "color:var(--ink)"
				},
				{
					"id": 7,
					"text": "}/staticmap?${",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 8,
					"text": "ask",
					"style": "color:var(--ink)"
				},
				{
					"id": 9,
					"text": "}`",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 10,
					"text": ");",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 14,
			"runs": [
				{
					"id": 0,
					"text": "}",
					"style": "color:var(--ink)"
				}
			]
		}
	],
	"pages/pizza.tsui": [
		{
			"id": 0,
			"runs": [
				{
					"id": 0,
					"text": "export default function",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 1,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 2,
					"text": "Pizza",
					"style": "color:#6F42C1;--shiki-dark:var(--syntax-fn)"
				},
				{
					"id": 3,
					"text": "() ",
					"style": "color:var(--ink)"
				},
				{
					"id": 4,
					"text": "@{",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				}
			]
		},
		{
			"id": 1,
			"runs": [
				{
					"id": 0,
					"text": "\t<",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "main",
					"style": "color:#22863A;--shiki-dark:var(--syntax-tag)"
				},
				{
					"id": 2,
					"text": ">",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 2,
			"runs": [
				{
					"id": 0,
					"text": "\t\t<",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "h1",
					"style": "color:#22863A;--shiki-dark:var(--syntax-tag)"
				},
				{
					"id": 2,
					"text": ">Where is my pizza?</",
					"style": "color:var(--ink)"
				},
				{
					"id": 3,
					"text": "h1",
					"style": "color:#22863A;--shiki-dark:var(--syntax-tag)"
				},
				{
					"id": 4,
					"text": ">",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 3,
			"runs": [
				{
					"id": 0,
					"text": "\t\t<",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "img",
					"style": "color:#22863A;--shiki-dark:var(--syntax-tag)"
				},
				{
					"id": 2,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 3,
					"text": "src",
					"style": "color:#6F42C1;--shiki-dark:var(--syntax-fn)"
				},
				{
					"id": 4,
					"text": "=",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 5,
					"text": "\"/api/map\"",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 6,
					"text": " ",
					"style": "color:var(--ink)"
				},
				{
					"id": 7,
					"text": "alt",
					"style": "color:#6F42C1;--shiki-dark:var(--syntax-fn)"
				},
				{
					"id": 8,
					"text": "=",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				},
				{
					"id": 9,
					"text": "\"Map\"",
					"style": "color:#032F62;--shiki-dark:var(--syntax-str)"
				},
				{
					"id": 10,
					"text": " />",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 4,
			"runs": [
				{
					"id": 0,
					"text": "\t</",
					"style": "color:var(--ink)"
				},
				{
					"id": 1,
					"text": "main",
					"style": "color:#22863A;--shiki-dark:var(--syntax-tag)"
				},
				{
					"id": 2,
					"text": ">",
					"style": "color:var(--ink)"
				}
			]
		},
		{
			"id": 5,
			"runs": [
				{
					"id": 0,
					"text": "}",
					"style": "color:#D73A49;--shiki-dark:var(--syntax-kw)"
				}
			]
		}
	]
} as const;
