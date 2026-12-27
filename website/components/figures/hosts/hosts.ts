// What a Markless app runs on: each one's name, its drawing and its brand colour, none when the brand is black, how much larger to show a wide, low mark, and its guide once there is one.
type Host = { readonly name: string; readonly art: string; readonly tone?: string; readonly size?: number; readonly guide?: string };

export const RUNTIMES = [
	{ name: 'Node.js', art: 'node', tone: '#5fa04e' },
	{ name: 'Bun', art: 'bun', tone: '#fbe8c8' },
	{ name: 'Deno', art: 'deno' },
	{ name: 'Docker', art: 'docker', tone: '#2496ed' },
	{ name: 'Coolify', art: 'coolify', tone: '#8c52ff' },
	{ name: 'Dokploy', art: 'dokploy' },
	{ name: 'Openship', art: 'openship' },
	{ name: 'CapRover', art: 'caprover', tone: '#ed5b26' },
] as const satisfies readonly Host[];

export const HOSTS = [
	{ name: 'Alwaysdata', art: 'alwaysdata', tone: '#e9568e' },
	{ name: 'AWS Amplify', art: 'aws-amplify', tone: '#dd344c' },
	{ name: 'AWS Lambda', art: 'aws-lambda', tone: '#ff9900' },
	{ name: 'Azure', art: 'azure', tone: '#0078d4' },
	{ name: 'Cleavr', art: 'cleavr', tone: '#2575fc' },
	{ name: 'Cloudflare', art: 'cloudflare', tone: '#f38020', size: 1.35, guide: '/router/deploying/cloudflare' },
	{ name: 'DigitalOcean', art: 'digitalocean', tone: '#0080ff' },
	{ name: 'EdgeOne Pages', art: 'edgeone', tone: '#0c9bff' },
	{ name: 'Firebase', art: 'firebase', tone: '#ff9100' },
	{ name: 'Flightcontrol', art: 'flightcontrol', tone: '#ff6200' },
	{ name: 'GitHub Pages', art: 'github' },
	{ name: 'GitLab Pages', art: 'gitlab', tone: '#fc6d26' },
	{ name: 'Heroku', art: 'heroku', tone: '#79589f' },
	{ name: 'IIS', art: 'iis', tone: '#0078d4' },
	{ name: 'Koyeb', art: 'koyeb' },
	{ name: 'Netlify', art: 'netlify', tone: '#00c7b7' },
	{ name: 'Railway', art: 'railway' },
	{ name: 'Render', art: 'render' },
	{ name: 'Stormkit', art: 'stormkit', tone: '#f6005b' },
	{ name: 'Upsun', art: 'upsun' },
	{ name: 'Vercel', art: 'vercel' },
	{ name: 'Zeabur', art: 'zeabur', tone: '#7b3dff' },
	{ name: 'Zephyr Cloud', art: 'zephyr' },
	{ name: 'Zerops', art: 'zerops', tone: '#3dbfae' },
] as const satisfies readonly Host[];

export type HostArt = (typeof RUNTIMES)[number]['art'] | (typeof HOSTS)[number]['art'];
