import Flight from './flight.tsrx';
import lantern from './lantern.ink.svg?url';
import harbor from './harbor.ink.svg?url';
import stack from './stack.ink.svg?url';
import snow from './snow.ink.svg?url';
import canyon from './canyon.ink.svg?url';
import roast from './roast.ink.svg?url';

const maps = {
	lantern: { art: lantern, path: 0.78, goal: 'between the lanterns and gates', colors: '--day-sky:linear-gradient(#ffbec3, #ffedd0 59%, #ffb891);--night-sky:linear-gradient(#432a4a, #8e475d 67%, #f49470)' },
	harbor: { art: harbor, path: 1.96, goal: 'between anchors and life rings', colors: '--day-sky:linear-gradient(#8ed5e2, #fff5d9 73%, #fcb887);--night-sky:linear-gradient(#172f50, #355677 58%, #d17b67)' },
	stack: { art: stack, path: 3.22, goal: 'between the pancakes', colors: '--day-sky:linear-gradient(#ffc594, #fff1ca 65%, #f4ac84);--night-sky:linear-gradient(#533048, #954c5c 62%, #cd8960)' },
	snow: { art: snow, path: 4.41, goal: 'between icicles and snowmen', colors: '--day-sky:linear-gradient(#a8c7e0, #fdf6e6 68%, #9fcacc);--night-sky:linear-gradient(#243454, #31716e 53%, #bdc3ba)' },
	canyon: { art: canyon, path: 5.5, goal: 'through the canyon', colors: '--day-sky:linear-gradient(#ffae79, #ffecb9 58%, #e3804c);--night-sky:linear-gradient(#452943, #804354 55%, #f08d56)' },
	roast: { art: roast, path: 2.49, goal: 'through the steam pipes', colors: '--day-sky:linear-gradient(#98c0ba, #ffeace 66%, #ce825b);--night-sky:linear-gradient(#203339, #465368 59%, #c97657)' },
};

export default function Course({ name }: { name: keyof typeof maps }) @{
	const map = maps[name];

	<div style={map.colors}>
		<Flight course={name} art={map.art} path={map.path} goal={map.goal} />
	</div>
}
