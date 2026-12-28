import { landscape, arc, glint, orange, ink, honey, cinnamon, cream, edge, haze, roof, wall, windowLight } from './landscape.ts';

export function stack(){
	const {far,near,top,base,floor,finish}=landscape(633,'#c5794d');
	for (const [x,y] of [[65,204],[176,157],[313,206],[436,187],[559,154]] as const){
		far.oval(x,282,82,282-y,haze,0);
		far.shape(arc(x,281,81,280-y,205,335),cream,1.1,edge);
		for(let i=0;i<6;i++)far.line([[x-37+i*15,y+15+i*13%18],[x-34+i*15,y+10+i*13%18]],3,i%2?orange:'#8bb6a7');
	}
	for(let x=0;x<600;x+=100){
		const y=220+x%29;
		near.box(x,y,100,96,0,wall,1.8,edge);
		near.box(x+10,y+27,47,39,2,windowLight,1.9,edge);
		near.line([[x+34,y+29],[x+34,y+66]],2,edge);
		near.box(x+64,y+26,26,51,2,roof,1.4,edge);
		near.box(x+68,y+29,18,18,1,windowLight,1,edge);
		near.box(x+4,y-10,92,17,4,roof,1.6,edge);
		for(let i=0;i<8;i++)near.box(x+i*12.5,y,12.5,20,5,i%2?cream:orange,1.2,edge);
		if(x%200===0){
			near.oval(x+48,y-19,21,18,'#eb8f83',1.7,edge);
			near.oval(x+48,y-19,8,7,cream,1.4,edge);
			for(let i=0;i<5;i++) near.line(arc(x+48,y-19,14,13,i*72,i*72+19,3),2.7,cream);
		}
	}
	for(let i=0;i<35;i++)floor.line([[i*18,289],[i*18+11,304]],3,honey);
	for(const p of [top,base]){
		for(let i=9;i>=0;i--){
			const y=i*21+13, x=(i%3-1)*3;
			p.box(x-37,y,74,22,10,'#cb7638',2.3);
			p.box(x-36,y+3,72,13,6,'#ffd48b',0);
			p.oval(x,y+3,36,7,'#ffbd64',1.85);
			p.shade([[x-30,y+16],[x+36,y+11],[x+31,y+20],[x-24,y+21]],cinnamon,3.5);
			p.line([[x-28,y+11],[x-10,y+12]],1.7,cream);
		}
		p.shape([[-35,14],[-24,9],[16,7],[32,13],[26,18],[22,19],[20,32],[15,34],[11,30],[10,22],[0,21],[-3,54],[-7,60],[-12,58],[-14,53],[-14,24],[-22,19],[-28,29],[-31,27]],'#a94929',1.75,ink);
		p.line([[-10,25],[-10,49]],2.1,'#ffc562');
		p.line([[16,23],[16,28]],2,cream);
		p.shape([[-18,5],[5,1],[19,5],[18,12],[-3,16],[-18,12]],honey,1.7);
		p.shape([[-18,5],[5,1],[19,5],[-1,10]],'#fff5ad',1);
		glint(p,29,4,6);
	}
	return finish();
}
