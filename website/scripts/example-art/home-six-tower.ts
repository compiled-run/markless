import { arc, blue, butter, coral, espresso, jade, milk, pen, rust } from './home-six-pen.ts';

{
	const { oval, shape, shade, ground, line, shine, save } = pen(882);
	ground(162,221,112,8);
	shape([[43,206],[278,206],[241,222],[83,222]],blue,2);
	shade([[71,215],[272,208],[235,222],[86,222]]);
	oval(160,204,119,14,milk,2);
	oval(160,204,95,10,blue);
	oval(160,204,89,8,milk,1);
	oval(160,205,64,7,'#d3a474',0);
	for(const [x,y,r] of [[82,201,3],[92,205,2],[223,206,3],[234,203,2],[212,208,1]] as const) oval(x,y,r,r*.66,coral,1);
	shine(65,151,8);
	shine(244,97,10);
	shine(259,121,4);
	line([[242,146],[251,144]],2,rust);
	save('plate');
}

{
	const { shape, shade, line, oval, save } = pen(31);
	const flavors = [[coral,rust],[blue,jade],[butter,'#d5853a'],['#ab7357','#814630'],['#f59a80','#b35354']] as const;
	flavors.forEach(([shell,edge],i)=>{
		const x = [55,61,52,60,57][i]!;
		const y = 127-i*28;
		shape([[x-48,y],[x+48,y],...arc(x,y+3,48,12,0,180)],shell,1.8);
		shade([...arc(x,y+4,47,10,0,150),[x+40,y+4]]);
		oval(x,y+1,49,7,milk,1.3);
		shape([[x-50,y-3],...arc(x,y-5,50,10,180,360),[x+50,y-3],...arc(x,y-4,50,6,0,180)],shell,1.8);
		shape([...arc(x,y-5,49,7,0,180),...arc(x,y-8,49,7,180,0)],edge,0);
		line([[x-32,y-10],[x-22,y-12],[x-12,y-12]],2,milk);
		for (let k=0;k<19;k++) {
			const u = k*5-43;
			const v=y-1-u*u/480;
			oval(x+u,v,1+(k%2)*.4,.8,k%3?edge:espresso,0);
		}
	});
	save('stack',114,144);
}

{
	const { blob, brush, oval, line, shade, eye, save } = pen(644);
	brush([[59,60],[33,61],[18,51],[7,58],[12,66],[18,63]],4,espresso);
	brush([[59,60],[33,61],[18,51],[7,58],[12,66],[18,63]],2.2,coral);
	blob([[32,65],[36,50],[50,39],[69,40],[85,59],[80,70],[44,71]],'#a96b54');
	shade([[34,54],[61,66],[78,66],[78,72],[37,69]]);
	oval(67,58,13,13,milk,1);
	for(const [x,y] of [[49,25],[90,22]] as const) {
		oval(x,y,19,18,'#ba7759',2);
		oval(x,y+1,12,12,'#f9b396',1);
	}
	blob([[46,42],[52,26],[70,21],[86,25],[98,44],[89,54],[63,55],[49,50]],'#db9e76',2);
	blob([[62,47],[69,40],[81,40],[95,47],[87,54],[76,56],[64,53]],milk,.9);
	eye(63,37,3.8);
	eye(84,34,3.7);
	oval(77,41,4.4,3,espresso);
	brush([[73,47],[77,49],[83,46]],1.3);
	for(const x of [52,95]) for (const dy of [-4,1,6]) line([[x,45],[x+(x===52?-14:15),45+dy]],1);
	for(const x of [52,83]) {
		oval(x,68,8,5,'#f9b396',1.6);
		line([[x-2,70],[x-2,73]],1);
		line([[x+2,70],[x+2,73]],1);
	}
	save('mouse',115,76);
}
