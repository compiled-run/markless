import { brass, landscape, cream, cinnamon, honey, ink, orange, edge, roof, windowLight, wall, haze, type Pen } from './landscape.ts';

function wheel(p:Pen,x:number,y:number,r:number){
	for(let i=0;i<12;i++){
		const a=i*Math.PI/6;
		p.line([[x+Math.sin(a)*r*.76,y+Math.cos(a)*r*.76],[x+Math.sin(a)*r,y+Math.cos(a)*r]],r*.21,ink);
	}
	p.oval(x,y,r*.84,r*.84,'#dd8c4d',2);
	p.oval(x,y,r*.6,r*.6,'#723a2d',1.5);
	for(let i=0;i<6;i++){
		const a=i*Math.PI/3;
		p.line([[x,y],[x+Math.sin(a)*r*.65,y+Math.cos(a)*r*.65]],r*.13,honey);
	}
	p.dot(x,y,r*.23,ink);
	p.dot(x,y,r*.16,cream);
}

export function roast(){
	const {far,near,top,base,floor,finish}=landscape(819,'#765247');
	for(let x=0;x<620;x+=60) {
		const y=179+x*7%59;
		far.box(x,y,56,122,12,haze,0);
		far.box(x+13,y-27,17,32,0,haze,0);
		for(let j=0;j<3;j++)far.oval(x+24+j*13,y-30-j*10,9+j*5,10,'var(--cloud)',0);
	}
	for(let i=0;i<5;i++){
		const x=i*120,y=198+i*31%38;
		near.box(x+16,y-21,49,109,23,wall,1.6,edge);
		near.box(x+10,y+3,60,13,2,roof,1.8,edge);
		near.shape([[x,y+10],[x+117,y+33],[x+121,293],[x,293]],roof,1.7,edge);
		for(let j=0;j<4;j++)near.box(x+7+21*j,y+36,13,17,5,windowLight,1.1,edge);
		wheel(near,x+91,260,23+i*3);
		wheel(near,x+46,284,19);
	}
	for(let x=0;x<610;x+=33) {
		floor.oval(x,296,12,7,'#9c573a',1.4);
		floor.line([[x-9,298],[x-2,297],[x+3,294],[x+9,294]],1.5,cream);
	}
	for(const p of [top,base]){
		p.box(-27,13,54,184,1,'#be6440',2.5);
		p.box(-20,10,12,181,1,'#ef9660',0);
		p.line([[-16,23],[-16,180]],2.2,cream);
		p.shade([[13,16],[25,16],[25,173],[15,173]],ink,3);
		for (let y=0;y<165;y+=76)brass(p,y,75);
	}
	wheel(top,0,43,37);
	base.oval(0,43,30,30,'#df9b55',2);
	base.oval(0,43,25,25,cream,2);
	for(let i=0;i<=10;i++) {
		const a=(i-5)*.41;
		base.line([[17*Math.sin(a),43-17*Math.cos(a)],[21*Math.sin(a),43-21*Math.cos(a)]],1.6,i>7?orange:ink);
	}
	base.line([[0,43],[11,30]],2.8,cinnamon);
	base.dot(0,43,4,ink);
	base.oval(0,55,7,4,cinnamon);
	base.line([[-4,56],[4,54]],1.3,cream);
	return finish();
}
