//# allFunctionsCalledOnLoad
import{iz as e}from"@markless/c/VWOaYYLe";import{T_ as r,Fj as i,pK as a,Cg as o}from"@markless/c/qoQXdJXG";function s(e,t){return e.clientX>t.left-8&&e.clientX<t.right+8&&e.clientY>t.top-8&&e.clientY<t.bottom+8}function c(e,t){return{x:t.left+t.width/2-(e.left+e.width/2),y:t.top+t.height*.45-(e.top+e.height/2)}}var l,u,d,f,p,m,h,g,_,v,y,b,x;function S(){return(S=e((()=>{l=[[72,`Back to it`],[66,`Snack`],[54,`Dizzy`],[42,`Face first`],[30,`Airborne!`],[18,`Uh oh`],[0,`Running`]],u=e=>l.find(([t])=>e>=t)?.[1]??``,d=(e,t)=>`--col:`+e%2+`;--row:`+Math.floor(e/2)+`;--tilt:`+(t%3-1)*3+`deg;`,f=e=>`/examples/ink/shared-snap-`+e+`.svg`})))()}function C(){return(C=e((()=>{S(),p={passId:`render-data`,filename:`pages/index.tsrx`,root:{componentName:`Album`,templateId:`template:Album`},chunks:[{id:`repeat:repeat:0:row`,kind:`repeat-row`,componentName:`Album`,statics:[`<img class="alb-corners mk-woh4w1"`,` alt="">`],hosts:[],slots:[{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`ink('corners')`},staticIndex:0}],inertElements:[1,0]},{id:`repeat:repeat:1:row`,kind:`repeat-row`,componentName:`Album`,statics:[`<button type="button" class="alb-print mk-woh4w1"`,``,``,``,`><img class="alb-paper mk-woh4w1"`,` alt=""><span class="alb-pic mk-woh4w1"><img class="alb-cage mk-woh4w1"`,` alt=""><img class="alb-film mk-woh4w1"`,` alt=""`,`></span><span class="alb-says mk-woh4w1"><!--markless-slot:8-->`,`</span></button>`],hosts:[{hostNodeId:`h4`,tagName:`button`,coordinate:{kind:`child-index`,path:[0]}}],slots:[{kind:`attribute`,name:`aria-label`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`'Photo: ' + says(shot.frame) + '. Delete throws it away'`},staticIndex:0},{kind:`attribute`,name:`data-held`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`held === shot.id`},staticIndex:1},{kind:`attribute`,name:`data-thrown`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`tossed === shot.id`},staticIndex:2},{kind:`attribute`,name:`style`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`held === shot.id || tossed === shot.id ? spot(shot.slot, shot.id) + grip : spot(shot.slot, shot.id)`},staticIndex:3},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,0]},residue:{kind:`authored-expression`,source:`ink('print')`},staticIndex:4},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,1,0]},residue:{kind:`authored-expression`,source:`ink('cage')`},staticIndex:5},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,1,1]},residue:{kind:`authored-expression`,source:`ink('scenes')`},staticIndex:6},{kind:`attribute`,name:`style`,coordinate:{kind:`child-index`,path:[0,1,1]},residue:{kind:`authored-expression`,source:`'--frame:' + shot.frame`},staticIndex:7},{kind:`text`,residue:{kind:`authored-expression`,source:`says(shot.frame)`},coordinate:{kind:`comment-anchor`,path:[0,2,0]},staticIndex:8}],inertElements:[0,0,0,0,0,1,2,1,0,1,0]},{id:`template:Album`,kind:`template`,componentName:`Album`,statics:[``,``,``,``],hosts:[{hostNodeId:`h1`,tagName:`div`,coordinate:{kind:`child-index`,path:[0,0]}},{hostNodeId:`h3`,tagName:`div`,coordinate:{kind:`child-index`,path:[0,1]}},{hostNodeId:`h10`,tagName:`img`,coordinate:{kind:`child-index`,path:[0,2]}}],slots:[{kind:`repeat`,repeatId:`repeat:0`,rowTemplateId:`repeat:repeat:0:row`,coordinate:{kind:`comment-anchor`,path:[0,0,0]},staticIndex:0},{kind:`repeat`,repeatId:`repeat:1`,rowTemplateId:`repeat:repeat:1:row`,coordinate:{kind:`comment-anchor`,path:[0,1,0]},staticIndex:1},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,2]},residue:{kind:`authored-expression`,source:`ink('bin')`},staticIndex:2}],inertElements:[1,0,0,0,0,0,0]}],hosts:[{id:`h1`,tagName:`div`,hostNodeId:`h1`},{id:`h3`,tagName:`div`,hostNodeId:`h3`},{id:`h4`,tagName:`button`,hostNodeId:`h4`},{id:`h10`,tagName:`img`,hostNodeId:`h10`}],initialValues:[{graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,value:{kind:`symbol-function`,symbolId:`symbol:10`}},{graphNodeId:`computed:shots`,value:{kind:`symbol-function`,symbolId:`symbol:7`}},{graphNodeId:`computed:places`,value:{kind:`symbol-function`,symbolId:`symbol:8`}},{graphNodeId:`state:held`,value:{kind:`constant`,value:-1}},{graphNodeId:`state:tossed`,value:{kind:`constant`,value:-1}},{graphNodeId:`state:start`,value:{kind:`constant`,value:{x:0,y:0}}},{graphNodeId:`state:dx`,value:{kind:`constant`,value:0}},{graphNodeId:`state:dy`,value:{kind:`constant`,value:0}},{graphNodeId:`state:to`,value:{kind:`constant`,value:{x:0,y:0}}},{graphNodeId:`computed:grip`,value:{kind:`symbol-function`,symbolId:`symbol:9`}}],branches:[],repeats:[{repeatId:`repeat:0`,parentHostNodeId:`h1`,rowHostNodeId:`h2`,itemName:`place`,collectionGraphNodeId:`computed:places`,collectionPath:[],keyPath:[],itemKey:!0,rowChunkId:`repeat:repeat:0:row`,rowElementCount:1,parentPath:[0],directSupported:!0},{repeatId:`repeat:1`,parentHostNodeId:`h3`,rowHostNodeId:`h4`,itemName:`shot`,collectionGraphNodeId:`computed:shots`,collectionPath:[],keyPath:[`id`],rowChunkId:`repeat:repeat:1:row`,rowElementCount:6,parentPath:[1],eventControls:[{eventName:`pointerdown`,hostPath:[],handlerSource:`(event: PointerEvent) => (function pointer(event: PointerEvent, id: number) {
		if (event.type === 'pointerdown') (function grab(event: PointerEvent, id: number) {
		if (tossed === id || event.button !== 0) return;
		prints[shots.findIndex((shot) => shot.id === id)]?.setPointerCapture(event.pointerId);
		start = { x: event.clientX, y: event.clientY };
		(function rest() {
		dx = 0;
		dy = 0;
	})();
		held = id;
	})(event, id);
		else if (event.type === 'pointermove') (function drag(event: PointerEvent) {
		if (held < 0) return;
		dx = event.clientX - start.x;
		dy = event.clientY - start.y;
	})(event);
		else (function drop(event: PointerEvent) {
		if (held < 0) return;
		if (overBin(event, bin.getBoundingClientRect())) (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(held);
		else (function rest() {
		dx = 0;
		dy = 0;
	})();
		held = -1;
	})(event);
	})(event, shot.id)`,symbolId:`symbol:0`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`pointermove`,hostPath:[],handlerSource:`(event: PointerEvent) => (function pointer(event: PointerEvent, id: number) {
		if (event.type === 'pointerdown') (function grab(event: PointerEvent, id: number) {
		if (tossed === id || event.button !== 0) return;
		prints[shots.findIndex((shot) => shot.id === id)]?.setPointerCapture(event.pointerId);
		start = { x: event.clientX, y: event.clientY };
		(function rest() {
		dx = 0;
		dy = 0;
	})();
		held = id;
	})(event, id);
		else if (event.type === 'pointermove') (function drag(event: PointerEvent) {
		if (held < 0) return;
		dx = event.clientX - start.x;
		dy = event.clientY - start.y;
	})(event);
		else (function drop(event: PointerEvent) {
		if (held < 0) return;
		if (overBin(event, bin.getBoundingClientRect())) (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(held);
		else (function rest() {
		dx = 0;
		dy = 0;
	})();
		held = -1;
	})(event);
	})(event, shot.id)`,symbolId:`symbol:1`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`pointerup`,hostPath:[],handlerSource:`(event: PointerEvent) => (function pointer(event: PointerEvent, id: number) {
		if (event.type === 'pointerdown') (function grab(event: PointerEvent, id: number) {
		if (tossed === id || event.button !== 0) return;
		prints[shots.findIndex((shot) => shot.id === id)]?.setPointerCapture(event.pointerId);
		start = { x: event.clientX, y: event.clientY };
		(function rest() {
		dx = 0;
		dy = 0;
	})();
		held = id;
	})(event, id);
		else if (event.type === 'pointermove') (function drag(event: PointerEvent) {
		if (held < 0) return;
		dx = event.clientX - start.x;
		dy = event.clientY - start.y;
	})(event);
		else (function drop(event: PointerEvent) {
		if (held < 0) return;
		if (overBin(event, bin.getBoundingClientRect())) (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(held);
		else (function rest() {
		dx = 0;
		dy = 0;
	})();
		held = -1;
	})(event);
	})(event, shot.id)`,symbolId:`symbol:2`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`pointercancel`,hostPath:[],handlerSource:`(event: PointerEvent) => (function pointer(event: PointerEvent, id: number) {
		if (event.type === 'pointerdown') (function grab(event: PointerEvent, id: number) {
		if (tossed === id || event.button !== 0) return;
		prints[shots.findIndex((shot) => shot.id === id)]?.setPointerCapture(event.pointerId);
		start = { x: event.clientX, y: event.clientY };
		(function rest() {
		dx = 0;
		dy = 0;
	})();
		held = id;
	})(event, id);
		else if (event.type === 'pointermove') (function drag(event: PointerEvent) {
		if (held < 0) return;
		dx = event.clientX - start.x;
		dy = event.clientY - start.y;
	})(event);
		else (function drop(event: PointerEvent) {
		if (held < 0) return;
		if (overBin(event, bin.getBoundingClientRect())) (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(held);
		else (function rest() {
		dx = 0;
		dy = 0;
	})();
		held = -1;
	})(event);
	})(event, shot.id)`,symbolId:`symbol:3`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`keydown`,hostPath:[],handlerSource:`(event: KeyboardEvent) => (function key(event: KeyboardEvent, id: number) {
		if (event.key === 'Delete' || event.key === 'Backspace') (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(id);
	})(event, shot.id)`,symbolId:`symbol:4`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`click`,hostPath:[],handlerSource:`(event: MouseEvent) => event.detail === 0 && (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(shot.id)`,symbolId:`symbol:5`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`animationend`,hostPath:[],handlerSource:`() => (function gone(id: number) {
		if (tossed !== id) return;
		roll.shots = roll.shots.filter((shot) => shot.id !== id);
		tossed = -1;
		(function rest() {
		dx = 0;
		dy = 0;
	})();
	})(shot.id)`,symbolId:`symbol:6`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}}],directSupported:!0}],boundaries:[],interactions:[{eventId:`event:0`,hostNodeId:`h4`,eventName:`pointerdown`,symbolIds:[`symbol:0`]},{eventId:`event:1`,hostNodeId:`h4`,eventName:`pointermove`,symbolIds:[`symbol:1`]},{eventId:`event:2`,hostNodeId:`h4`,eventName:`pointerup`,symbolIds:[`symbol:2`]},{eventId:`event:3`,hostNodeId:`h4`,eventName:`pointercancel`,symbolIds:[`symbol:3`]},{eventId:`event:4`,hostNodeId:`h4`,eventName:`keydown`,symbolIds:[`symbol:4`]},{eventId:`event:5`,hostNodeId:`h4`,eventName:`click`,symbolIds:[`symbol:5`]},{eventId:`event:6`,hostNodeId:`h4`,eventName:`animationend`,symbolIds:[`symbol:6`]}]},m={Album:{name:`Album`,state:{version:1,cells:[{graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,name:`photos`,valueKind:`object`},{graphNodeId:`state:held`,name:`held`,valueKind:`unknown`,value:{version:1,root:-1,records:[]}},{graphNodeId:`state:tossed`,name:`tossed`,valueKind:`unknown`,value:{version:1,root:-1,records:[]}},{graphNodeId:`state:start`,name:`start`,valueKind:`object`,value:{version:1,root:{$ref:0},records:[{id:0,type:`object`,fields:[[`x`,0],[`y`,0]]}]}},{graphNodeId:`state:dx`,name:`dx`,valueKind:`scalar`,value:{version:1,root:0,records:[]}},{graphNodeId:`state:dy`,name:`dy`,valueKind:`scalar`,value:{version:1,root:0,records:[]}},{graphNodeId:`state:to`,name:`to`,valueKind:`object`,value:{version:1,root:{$ref:0},records:[{id:0,type:`object`,fields:[[`x`,0],[`y`,0]]}]}}],computed:[{graphNodeId:`computed:shots`,name:`shots`,async:!1,deriveSymbolId:`symbol:7`,dependencies:[{graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,path:[`shots`]}]},{graphNodeId:`computed:places`,name:`places`,async:!1,deriveSymbolId:`symbol:8`,dependencies:[{graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,path:[`room`]}]},{graphNodeId:`computed:grip`,name:`grip`,async:!1,deriveSymbolId:`symbol:9`,dependencies:[{graphNodeId:`state:dx`,path:[]},{graphNodeId:`state:dy`,path:[]},{graphNodeId:`state:to`,path:[`x`]},{graphNodeId:`state:to`,path:[`y`]}],deriveOnRead:!0}],sharedDefinitions:[{id:`shared:node_modules/@snap/roll/roll.tsrx#roll`,name:`roll`,exportedName:`roll`,version:0,graphNodeIds:[`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`],returnProperties:[{kind:`graph`,name:`shots`,graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,path:[`shots`]},{kind:`graph`,name:`taken`,graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,path:[`taken`]},{kind:`graph`,name:`room`,graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,path:[`room`]}]}]},servedComputedIndexes:[0,1,2],pageCellIds:[`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`],view:{version:1,locators:[{hostNodeId:`h1`,strategy:`dom-order`,index:1,tagName:`div`},{hostNodeId:`h3`,strategy:`dom-order`,index:3,tagName:`div`},{hostNodeId:`h4`,strategy:`dom-order`,index:4,tagName:`button`},{hostNodeId:`h10`,strategy:`dom-order`,index:10,tagName:`img`}],events:[{hostNodeId:`h4`,eventName:`pointerdown`,symbolIds:[`symbol:0`]},{hostNodeId:`h4`,eventName:`pointermove`,symbolIds:[`symbol:1`]},{hostNodeId:`h4`,eventName:`pointerup`,symbolIds:[`symbol:2`]},{hostNodeId:`h4`,eventName:`pointercancel`,symbolIds:[`symbol:3`]},{hostNodeId:`h4`,eventName:`keydown`,symbolIds:[`symbol:4`]},{hostNodeId:`h4`,eventName:`click`,symbolIds:[`symbol:5`]},{hostNodeId:`h4`,eventName:`animationend`,symbolIds:[`symbol:6`]}],domUpdates:[],behaviors:[],elementHandles:[{hostNodeId:`h10`,handleId:`element:bin`,name:`bin`}],keyedRepeats:[{id:`repeat:0`,parentHostNodeId:`h1`,collectionGraphNodeId:`computed:places`,collectionPath:[],keyPath:[],itemName:`place`,rowElementCount:1,rowTemplate:{html:`<img class="alb-corners mk-woh4w1" alt="">`,componentName:`Album`,attributeSlots:[{path:[0],name:`src`,source:`ink('corners')`}]},rowEvents:[]},{id:`repeat:1`,rowElementHandles:[{hostPath:[],handleId:`element:prints`,name:`prints`,plural:!0}],parentHostNodeId:`h3`,collectionGraphNodeId:`computed:shots`,collectionPath:[],keyPath:[`id`],itemName:`shot`,rowElementCount:6,rowTemplate:{html:`<button type="button" class="alb-print mk-woh4w1"><img class="alb-paper mk-woh4w1" alt=""><span class="alb-pic mk-woh4w1"><img class="alb-cage mk-woh4w1" alt=""><img class="alb-film mk-woh4w1" alt=""></span><span class="alb-says mk-woh4w1"><!--markless-slot:8--></span></button>`,componentName:`Album`,textSlots:[{path:[0,2,0],source:`says(shot.frame)`}],attributeSlots:[{path:[0],name:`aria-label`,source:`'Photo: ' + says(shot.frame) + '. Delete throws it away'`},{path:[0],name:`data-held`,source:`held === shot.id`,reads:[{graphNodeId:`state:held`,path:[]}]},{path:[0],name:`data-thrown`,source:`tossed === shot.id`,reads:[{graphNodeId:`state:tossed`,path:[]}]},{path:[0],name:`style`,source:`held === shot.id || tossed === shot.id ? spot(shot.slot, shot.id) + grip : spot(shot.slot, shot.id)`,reads:[{graphNodeId:`state:held`,path:[]},{graphNodeId:`state:tossed`,path:[]},{graphNodeId:`computed:grip`,path:[]}]},{path:[0,0],name:`src`,source:`ink('print')`},{path:[0,1,0],name:`src`,source:`ink('cage')`},{path:[0,1,1],name:`src`,source:`ink('scenes')`},{path:[0,1,1],name:`style`,source:`'--frame:' + shot.frame`}]},rowEvents:[{hostPath:[],eventName:`pointerdown`,symbolIds:[`symbol:0`]},{hostPath:[],eventName:`pointermove`,symbolIds:[`symbol:1`]},{hostPath:[],eventName:`pointerup`,symbolIds:[`symbol:2`]},{hostPath:[],eventName:`pointercancel`,symbolIds:[`symbol:3`]},{hostPath:[],eventName:`keydown`,symbolIds:[`symbol:4`]},{hostPath:[],eventName:`click`,symbolIds:[`symbol:5`]},{hostPath:[],eventName:`animationend`,symbolIds:[`symbol:6`]}]}],branches:[],asyncBoundaries:[]},rootChunkId:`template:Album`,hostNodeIds:[`h4`,`h1`,`h3`,`h10`],branchIds:[],boundaryIds:[],repeatIds:[`repeat:0`,`repeat:1`],initialValues:[{graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,value:{kind:`symbol-function`,symbolId:`symbol:10`}},{graphNodeId:`computed:shots`,value:{kind:`symbol-function`,symbolId:`symbol:7`}},{graphNodeId:`computed:places`,value:{kind:`symbol-function`,symbolId:`symbol:8`}},{graphNodeId:`state:held`,value:{kind:`constant`,value:-1}},{graphNodeId:`state:tossed`,value:{kind:`constant`,value:-1}},{graphNodeId:`state:start`,value:{kind:`constant`,value:{x:0,y:0}}},{graphNodeId:`state:dx`,value:{kind:`constant`,value:0}},{graphNodeId:`state:dy`,value:{kind:`constant`,value:0}},{graphNodeId:`state:to`,value:{kind:`constant`,value:{x:0,y:0}}},{graphNodeId:`computed:grip`,value:{kind:`symbol-function`,symbolId:`symbol:9`}}],initialValueKinds:{"shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos":`state-initializer`,"computed:shots":`sync-computed-derive`,"computed:places":`sync-computed-derive`,"computed:grip":`sync-computed-derive`},stateGraphNodeIds:[`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,`element:bin`,`element:prints`,`computed:shots`,`computed:places`,`state:held`,`state:tossed`,`state:start`,`state:dx`,`state:dy`,`state:to`,`computed:grip`],branches:[],repeats:[{repeatId:`repeat:0`,parentHostNodeId:`h1`,rowHostNodeId:`h2`,itemName:`place`,collectionGraphNodeId:`computed:places`,collectionPath:[],keyPath:[],itemKey:!0,rowChunkId:`repeat:repeat:0:row`,rowElementCount:1,parentPath:[0],directSupported:!0},{repeatId:`repeat:1`,parentHostNodeId:`h3`,rowHostNodeId:`h4`,itemName:`shot`,collectionGraphNodeId:`computed:shots`,collectionPath:[],keyPath:[`id`],rowChunkId:`repeat:repeat:1:row`,rowElementCount:6,parentPath:[1],eventControls:[{eventName:`pointerdown`,hostPath:[],handlerSource:`(event: PointerEvent) => (function pointer(event: PointerEvent, id: number) {
		if (event.type === 'pointerdown') (function grab(event: PointerEvent, id: number) {
		if (tossed === id || event.button !== 0) return;
		prints[shots.findIndex((shot) => shot.id === id)]?.setPointerCapture(event.pointerId);
		start = { x: event.clientX, y: event.clientY };
		(function rest() {
		dx = 0;
		dy = 0;
	})();
		held = id;
	})(event, id);
		else if (event.type === 'pointermove') (function drag(event: PointerEvent) {
		if (held < 0) return;
		dx = event.clientX - start.x;
		dy = event.clientY - start.y;
	})(event);
		else (function drop(event: PointerEvent) {
		if (held < 0) return;
		if (overBin(event, bin.getBoundingClientRect())) (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(held);
		else (function rest() {
		dx = 0;
		dy = 0;
	})();
		held = -1;
	})(event);
	})(event, shot.id)`,symbolId:`symbol:0`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`pointermove`,hostPath:[],handlerSource:`(event: PointerEvent) => (function pointer(event: PointerEvent, id: number) {
		if (event.type === 'pointerdown') (function grab(event: PointerEvent, id: number) {
		if (tossed === id || event.button !== 0) return;
		prints[shots.findIndex((shot) => shot.id === id)]?.setPointerCapture(event.pointerId);
		start = { x: event.clientX, y: event.clientY };
		(function rest() {
		dx = 0;
		dy = 0;
	})();
		held = id;
	})(event, id);
		else if (event.type === 'pointermove') (function drag(event: PointerEvent) {
		if (held < 0) return;
		dx = event.clientX - start.x;
		dy = event.clientY - start.y;
	})(event);
		else (function drop(event: PointerEvent) {
		if (held < 0) return;
		if (overBin(event, bin.getBoundingClientRect())) (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(held);
		else (function rest() {
		dx = 0;
		dy = 0;
	})();
		held = -1;
	})(event);
	})(event, shot.id)`,symbolId:`symbol:1`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`pointerup`,hostPath:[],handlerSource:`(event: PointerEvent) => (function pointer(event: PointerEvent, id: number) {
		if (event.type === 'pointerdown') (function grab(event: PointerEvent, id: number) {
		if (tossed === id || event.button !== 0) return;
		prints[shots.findIndex((shot) => shot.id === id)]?.setPointerCapture(event.pointerId);
		start = { x: event.clientX, y: event.clientY };
		(function rest() {
		dx = 0;
		dy = 0;
	})();
		held = id;
	})(event, id);
		else if (event.type === 'pointermove') (function drag(event: PointerEvent) {
		if (held < 0) return;
		dx = event.clientX - start.x;
		dy = event.clientY - start.y;
	})(event);
		else (function drop(event: PointerEvent) {
		if (held < 0) return;
		if (overBin(event, bin.getBoundingClientRect())) (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(held);
		else (function rest() {
		dx = 0;
		dy = 0;
	})();
		held = -1;
	})(event);
	})(event, shot.id)`,symbolId:`symbol:2`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`pointercancel`,hostPath:[],handlerSource:`(event: PointerEvent) => (function pointer(event: PointerEvent, id: number) {
		if (event.type === 'pointerdown') (function grab(event: PointerEvent, id: number) {
		if (tossed === id || event.button !== 0) return;
		prints[shots.findIndex((shot) => shot.id === id)]?.setPointerCapture(event.pointerId);
		start = { x: event.clientX, y: event.clientY };
		(function rest() {
		dx = 0;
		dy = 0;
	})();
		held = id;
	})(event, id);
		else if (event.type === 'pointermove') (function drag(event: PointerEvent) {
		if (held < 0) return;
		dx = event.clientX - start.x;
		dy = event.clientY - start.y;
	})(event);
		else (function drop(event: PointerEvent) {
		if (held < 0) return;
		if (overBin(event, bin.getBoundingClientRect())) (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(held);
		else (function rest() {
		dx = 0;
		dy = 0;
	})();
		held = -1;
	})(event);
	})(event, shot.id)`,symbolId:`symbol:3`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`keydown`,hostPath:[],handlerSource:`(event: KeyboardEvent) => (function key(event: KeyboardEvent, id: number) {
		if (event.key === 'Delete' || event.key === 'Backspace') (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(id);
	})(event, shot.id)`,symbolId:`symbol:4`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`click`,hostPath:[],handlerSource:`(event: MouseEvent) => event.detail === 0 && (function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) (function rest() {
		dx = 0;
		dy = 0;
	})();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	})(shot.id)`,symbolId:`symbol:5`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}},{eventName:`animationend`,hostPath:[],handlerSource:`() => (function gone(id: number) {
		if (tossed !== id) return;
		roll.shots = roll.shots.filter((shot) => shot.id !== id);
		tossed = -1;
		(function rest() {
		dx = 0;
		dy = 0;
	})();
	})(shot.id)`,symbolId:`symbol:6`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}}],directSupported:!0}],boundaries:[],edges:[],propCellId:null,ownsModuleData:!0,readResidue:(e,t)=>{let n=t.repeatItem,r=t.read(`state:held`),i=t.read(`state:tossed`),a=t.read(`computed:grip`);switch(e.source){case`ink('corners')`:return f(`corners`);case`'Photo: ' + says(shot.frame) + '. Delete throws it away'`:return`Photo: `+u(n.frame)+`. Delete throws it away`;case`held === shot.id`:return r===n.id;case`tossed === shot.id`:return i===n.id;case`held === shot.id || tossed === shot.id ? spot(shot.slot, shot.id) + grip : spot(shot.slot, shot.id)`:return r===n.id||i===n.id?d(n.slot,n.id)+a:d(n.slot,n.id);case`ink('print')`:return f(`print`);case`ink('cage')`:return f(`cage`);case`ink('scenes')`:return f(`scenes`);case`'--frame:' + shot.frame`:return`--frame:`+n.frame;case`says(shot.frame)`:return u(n.frame);default:throw Error(`MARKLESS_PRERENDER_RESIDUE_MISSING: `+e.source)}}}},h={rootComponentName:`Album`,renderData:p,components:m,imports:{}}})))()}function w(){return(w=e((()=>{C()})))()}function T(e){let t=y[e];return t?o(_[e](),e=>(E(e),e[v[t[1]]])):Promise.reject(D(e))}function E(e){for(let t of Reflect.ownKeys(e)){if(typeof t!=`string`||!t.startsWith(`init__virtual_markless_symbol`))continue;let n=e[t];typeof n==`function`&&n()}}function D(e){return Object.assign(Error(`Unknown async symbol ${e}`),{code:`MARKLESS_SYMBOL_UNKNOWN`,phase:`resume`,symbolId:String(e),docsUrl:`https://markless.dev/errors/MARKLESS_SYMBOL_UNKNOWN`})}function O(){return(O=e((()=>{i(),g=[1,null,`virtual:markless:resolver:pages%2Findex.tsrx`,[],[`symbol_0_1u5ovb1`,`symbol_1_1u5ovb1`,`symbol_2_1u5ovb1`,`symbol_3_1u5ovb1`,`symbol_4_1u5ovb1`,`symbol_5_1u5ovb1`,`symbol_6_1u5ovb1`,`symbol_7_1u5ovb1`,`symbol_8_1u5ovb1`,`symbol_9_1u5ovb1`,`symbol_10_1u5ovb1`],{"symbol:0":[0,0],"symbol:1":[0,1],"symbol:2":[0,2],"symbol:3":[0,3],"symbol:4":[0,4],"symbol:5":[0,5],"symbol:6":[0,6],"symbol:7":[0,7],"symbol:8":[0,8],"symbol:9":[0,9],"symbol:10":[0,10]}],_={"symbol:0":()=>$($mll1UU),"symbol:1":()=>$($mll1UU),"symbol:2":()=>$($mll1UU),"symbol:3":()=>$($mll1UU),"symbol:4":()=>$($mll1UU),"symbol:5":()=>$($mll1UU),"symbol:6":()=>$($mlmKft),"symbol:7":()=>$($mlozuz),"symbol:8":()=>$($mlGxSF),"symbol:9":()=>$($mlqO3j),"symbol:10":()=>Q(`@markless/c/WFcIMf8Q`,`$mlQOSg`,()=>import(`@markless/c/WFcIMf8Q`))},v=g[4],y=g[5]})))()}function ee(e){return function(t,n){t.type===`pointerdown`?(function(t,n){e.graph.read(`state:tossed`)!==n&&t.button===0&&(e.getElementHandle(`element:prints`)[e.graph.read(`computed:shots`).findIndex(e=>e.id===n)]?.setPointerCapture(t.pointerId),e.graph.write({graphNodeId:`state:start`,path:[],value:{x:t.clientX,y:t.clientY}}),(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:held`,path:[],value:n}))})(t,n):t.type===`pointermove`?(function(t){e.graph.read(`state:held`)<0||(e.graph.write({graphNodeId:`state:dx`,path:[],value:t.clientX-e.graph.read(`state:start`,[`x`])}),e.graph.write({graphNodeId:`state:dy`,path:[],value:t.clientY-e.graph.read(`state:start`,[`y`])}))})(t):(function(t){e.graph.read(`state:held`)<0||(s(t,(e.getElementHandle(`bin`)??void 0)?.getBoundingClientRect())?(function(t){let n=e.getElementHandle(`element:prints`)[e.graph.read(`computed:shots`).findIndex(e=>e.id===t)];if(!n)return;let r=c(n.getBoundingClientRect(),(e.getElementHandle(`bin`)??void 0)?.getBoundingClientRect());e.graph.read(`state:held`)!==t&&(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:to`,path:[],value:{x:r.x+e.graph.read(`state:dx`),y:r.y+e.graph.read(`state:dy`)}}),e.graph.write({graphNodeId:`state:tossed`,path:[],value:t})})(e.graph.read(`state:held`)):(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:held`,path:[],value:-1}))})(t)}(e.event,e.locals?.shot?.id)}function te(e){return function(t,n){t.type===`pointerdown`?(function(t,n){e.graph.read(`state:tossed`)!==n&&t.button===0&&(e.getElementHandle(`element:prints`)[e.graph.read(`computed:shots`).findIndex(e=>e.id===n)]?.setPointerCapture(t.pointerId),e.graph.write({graphNodeId:`state:start`,path:[],value:{x:t.clientX,y:t.clientY}}),(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:held`,path:[],value:n}))})(t,n):t.type===`pointermove`?(function(t){e.graph.read(`state:held`)<0||(e.graph.write({graphNodeId:`state:dx`,path:[],value:t.clientX-e.graph.read(`state:start`,[`x`])}),e.graph.write({graphNodeId:`state:dy`,path:[],value:t.clientY-e.graph.read(`state:start`,[`y`])}))})(t):(function(t){e.graph.read(`state:held`)<0||(s(t,(e.getElementHandle(`bin`)??void 0)?.getBoundingClientRect())?(function(t){let n=e.getElementHandle(`element:prints`)[e.graph.read(`computed:shots`).findIndex(e=>e.id===t)];if(!n)return;let r=c(n.getBoundingClientRect(),(e.getElementHandle(`bin`)??void 0)?.getBoundingClientRect());e.graph.read(`state:held`)!==t&&(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:to`,path:[],value:{x:r.x+e.graph.read(`state:dx`),y:r.y+e.graph.read(`state:dy`)}}),e.graph.write({graphNodeId:`state:tossed`,path:[],value:t})})(e.graph.read(`state:held`)):(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:held`,path:[],value:-1}))})(t)}(e.event,e.locals?.shot?.id)}function k(e){return function(t,n){t.type===`pointerdown`?(function(t,n){e.graph.read(`state:tossed`)!==n&&t.button===0&&(e.getElementHandle(`element:prints`)[e.graph.read(`computed:shots`).findIndex(e=>e.id===n)]?.setPointerCapture(t.pointerId),e.graph.write({graphNodeId:`state:start`,path:[],value:{x:t.clientX,y:t.clientY}}),(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:held`,path:[],value:n}))})(t,n):t.type===`pointermove`?(function(t){e.graph.read(`state:held`)<0||(e.graph.write({graphNodeId:`state:dx`,path:[],value:t.clientX-e.graph.read(`state:start`,[`x`])}),e.graph.write({graphNodeId:`state:dy`,path:[],value:t.clientY-e.graph.read(`state:start`,[`y`])}))})(t):(function(t){e.graph.read(`state:held`)<0||(s(t,(e.getElementHandle(`bin`)??void 0)?.getBoundingClientRect())?(function(t){let n=e.getElementHandle(`element:prints`)[e.graph.read(`computed:shots`).findIndex(e=>e.id===t)];if(!n)return;let r=c(n.getBoundingClientRect(),(e.getElementHandle(`bin`)??void 0)?.getBoundingClientRect());e.graph.read(`state:held`)!==t&&(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:to`,path:[],value:{x:r.x+e.graph.read(`state:dx`),y:r.y+e.graph.read(`state:dy`)}}),e.graph.write({graphNodeId:`state:tossed`,path:[],value:t})})(e.graph.read(`state:held`)):(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:held`,path:[],value:-1}))})(t)}(e.event,e.locals?.shot?.id)}function A(e){return function(t,n){t.type===`pointerdown`?(function(t,n){e.graph.read(`state:tossed`)!==n&&t.button===0&&(e.getElementHandle(`element:prints`)[e.graph.read(`computed:shots`).findIndex(e=>e.id===n)]?.setPointerCapture(t.pointerId),e.graph.write({graphNodeId:`state:start`,path:[],value:{x:t.clientX,y:t.clientY}}),(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:held`,path:[],value:n}))})(t,n):t.type===`pointermove`?(function(t){e.graph.read(`state:held`)<0||(e.graph.write({graphNodeId:`state:dx`,path:[],value:t.clientX-e.graph.read(`state:start`,[`x`])}),e.graph.write({graphNodeId:`state:dy`,path:[],value:t.clientY-e.graph.read(`state:start`,[`y`])}))})(t):(function(t){e.graph.read(`state:held`)<0||(s(t,(e.getElementHandle(`bin`)??void 0)?.getBoundingClientRect())?(function(t){let n=e.getElementHandle(`element:prints`)[e.graph.read(`computed:shots`).findIndex(e=>e.id===t)];if(!n)return;let r=c(n.getBoundingClientRect(),(e.getElementHandle(`bin`)??void 0)?.getBoundingClientRect());e.graph.read(`state:held`)!==t&&(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:to`,path:[],value:{x:r.x+e.graph.read(`state:dx`),y:r.y+e.graph.read(`state:dy`)}}),e.graph.write({graphNodeId:`state:tossed`,path:[],value:t})})(e.graph.read(`state:held`)):(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:held`,path:[],value:-1}))})(t)}(e.event,e.locals?.shot?.id)}function j(e){return function(t,n){(t.key===`Delete`||t.key===`Backspace`)&&(function(t){let n=e.getElementHandle(`element:prints`)[e.graph.read(`computed:shots`).findIndex(e=>e.id===t)];if(!n)return;let r=c(n.getBoundingClientRect(),(e.getElementHandle(`bin`)??void 0)?.getBoundingClientRect());e.graph.read(`state:held`)!==t&&(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:to`,path:[],value:{x:r.x+e.graph.read(`state:dx`),y:r.y+e.graph.read(`state:dy`)}}),e.graph.write({graphNodeId:`state:tossed`,path:[],value:t})})(n)}(e.event,e.locals?.shot?.id)}function M(e){return e.event.detail===0&&function(t){let n=e.getElementHandle(`element:prints`)[e.graph.read(`computed:shots`).findIndex(e=>e.id===t)];if(!n)return;let r=c(n.getBoundingClientRect(),(e.getElementHandle(`bin`)??void 0)?.getBoundingClientRect());e.graph.read(`state:held`)!==t&&(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})(),e.graph.write({graphNodeId:`state:to`,path:[],value:{x:r.x+e.graph.read(`state:dx`),y:r.y+e.graph.read(`state:dy`)}}),e.graph.write({graphNodeId:`state:tossed`,path:[],value:t})}(e.locals?.shot?.id)}function N(){return(N=e((()=>{S()})))()}function P(e){return function(t){e.graph.read(`state:tossed`)===t&&(e.graph.update({graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,path:[`shots`],returnValue:`next`,update(e){return e.filter(e=>e.id!==t)}}),e.graph.write({graphNodeId:`state:tossed`,path:[],value:-1}),(function(){e.graph.write({graphNodeId:`state:dx`,path:[],value:0}),e.graph.write({graphNodeId:`state:dy`,path:[],value:0})})())}(e.locals?.shot?.id)}function F(){return(F=e((()=>{})))()}function I(e){return e.graph.read(`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,[`shots`]).slice()}function L(){return(L=e((()=>{})))()}function R(e){return Array.from({length:e.graph.read(`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,[`room`])},(e,t)=>t)}function z(){return(z=e((()=>{})))()}function B(e){return`--dx:`+e.graph.read(`state:dx`)+`px;--dy:`+e.graph.read(`state:dy`)+`px;--to-x:`+e.graph.read(`state:to`,[`x`])+`px;--to-y:`+e.graph.read(`state:to`,[`y`])+`px`}function V(){return(V=e((()=>{})))()}function H(){return(H=e((()=>{})))()}function U(e){return o(b(),t=>t.loadSymbol(e))}async function W(e){let n=e.root.__mL;e.root.__asyncResumeRuntimeStarted=!0;let{resumeFromPayloadDocument:r}=await Q(`@markless/c/qoQXdJXG`,`$mlU6U2`,()=>import(`@markless/c/qoQXdJXG`));if(e.root.__mL!==n)return;let{runtime:i}=await r({document:e.document,root:e.root,loadSymbol:U,renderData:()=>$($mlsbQ1).then(e=>e.marklessPrerenderData)});await i.dispatch(e.event,{syncPolicyAlreadyApplied:e.syncPolicyAlreadyApplied===!0,propagationStopped:e.propagationStopped===!0,ignoreUnmatched:!0})}async function G(e){await W({...e,document:e.root})}function K(e){let n=e.root;if(e.eventIndex>=0&&(e={...e,eventRecord:(n.__mE||=JSON.parse(n.querySelector(`script[type="markless/view"]`).textContent).events)[e.eventIndex]}),n.__marklessShifted)return Q(`@markless/c/qoQXdJXG`,`$ml4ouX`,()=>import(`@markless/c/qoQXdJXG`)).then(t=>(t.marklessRepairCensus(n),K(e)));if(!n.__marklessDispatch){let e=G,t=Promise.resolve(),r=t,i=null,a,o=new WeakMap,s=n.__mL;n.__marklessRegisterDispatch=t=>{let n=e;e=e=>t(e,n)},n.__marklessDispatch=c=>{let l=c.event,u=l?.timeStamp;if(l&&c.eventRecord&&c.element&&(l.__marklessPressPath??=[c.element]),l===i&&u===a||o.has(l)&&o.get(l)===u)return r;Object(l)===l&&o.set(l,u),i=l,a=u;let d,f=new Promise(e=>d=e),p=()=>n.__mL===s?(n.__marklessReleaseDispatch=d,e(c)):d();return r=t.then(p,p),r.then(d,d),t=f,r}}return n.__marklessDispatch(e)}function q(){return(q=e((()=>{r(),i(),a(),globalThis.__marklessRosterResume??=()=>Q(`@markless/c/qoQXdJXG`,`$mls9qo`,()=>import(`@markless/c/qoQXdJXG`)),globalThis.__marklessSharedInstances??=()=>Q(`@markless/c/qoQXdJXG`,`$mlwPHt`,()=>import(`@markless/c/qoQXdJXG`)),globalThis.__marklessRowMint?.components||(globalThis.__marklessRowMint=(...e)=>Q(`@markless/c/qoQXdJXG`,`$mlmbTn`,()=>import(`@markless/c/qoQXdJXG`)).then(t=>t.marklessRowSlotMint(...e))),b=()=>$($mlBCME)})))()}function J(e){return o(x(),t=>t.loadSymbol(e))}function Y(){return(Y=e((()=>{i(),globalThis.__marklessRosterResume??=()=>Q(`@markless/c/qoQXdJXG`,`$mls9qo`,()=>import(`@markless/c/qoQXdJXG`)),globalThis.__marklessSharedInstances??=()=>Q(`@markless/c/qoQXdJXG`,`$mlwPHt`,()=>import(`@markless/c/qoQXdJXG`)),globalThis.__marklessRowMint?.components||(globalThis.__marklessRowMint=(...e)=>Q(`@markless/c/qoQXdJXG`,`$mlmbTn`,()=>import(`@markless/c/qoQXdJXG`)).then(t=>t.marklessRowSlotMint(...e))),x=()=>$($mlBCME)})))()}export{H as BM,V as Cn,z as Do,L as A7,S as J$,f as $N,u as dz,d as H4,I as jk,R as KW,B as Jg};const X=(function(e){let t=Object.keys(e).sort(),n=Object.create(null);for(let e of t)Object.defineProperty(n,e,{writable:!0,enumerable:!0,configurable:!1});return Object.defineProperty(n,Symbol.toStringTag,{value:`Module`}),Object.preventExtensions(n),new Proxy(n,{get(t,n){return Object.hasOwn(e,n)?Reflect.get(e,n):Reflect.get(t,n)},getOwnPropertyDescriptor(t,n){let r=Reflect.getOwnPropertyDescriptor(t,n);return r&&typeof n==`string`&&(r.value=Reflect.get(e,n)),r},defineProperty(t,n,r){return Object.hasOwn(e,n)?r.configurable!==!0&&r.enumerable!==!1&&r.writable!==!1&&!(`get`in r)&&!(`set`in r)&&(!(`value`in r)||Object.is(r.value,Reflect.get(e,n))):Reflect.defineProperty(t,n,r)},set(){return!1},ownKeys(){return[...t,Symbol.toStringTag]}})});function Z(e,t){let n=e.state;if(n){if(n.failed)throw n.error;return n.value}try{return(e.state={value:X(t())}).value}catch(t){throw(e.state={failed:!0,error:t}).error}}export function $mlsbQ1(){return Z($mlsbQ1,()=>(w(),{get marklessPrerenderData(){return h}}))}export function $mlBCME(){return Z($mlBCME,()=>(O(),{get loadSymbol(){return T},get symbolManifest(){return g}}))}export function $mll1UU(){return Z($mll1UU,()=>(N(),{get symbol_0_1u5ovb1(){return ee},get symbol_1_1u5ovb1(){return te},get symbol_2_1u5ovb1(){return k},get symbol_3_1u5ovb1(){return A},get symbol_4_1u5ovb1(){return j},get symbol_5_1u5ovb1(){return M}}))}export function $mlmKft(){return Z($mlmKft,()=>(F(),{get symbol_6_1u5ovb1(){return P}}))}export function $mlozuz(){return Z($mlozuz,()=>(L(),{get symbol_7_1u5ovb1(){return I}}))}export function $mlGxSF(){return Z($mlGxSF,()=>(z(),{get symbol_8_1u5ovb1(){return R}}))}export function $mlqO3j(){return Z($mlqO3j,()=>(V(),{get symbol_9_1u5ovb1(){return B}}))}export function $mlNv6A(){return Z($mlNv6A,()=>(q(),{get resumeContainerEvent(){return K}}))}export function $mlK1B3(){return Z($mlK1B3,()=>(Y(),{get loadSymbol(){return J}}))}(globalThis.__marklessPacks??={})[import.meta.url]={$mlK1B3};function Q(e,t,n){let r=globalThis.__marklessPacks?.[import.meta.resolve?.(e)];return r?$(r[t]):n().then(e=>e[t]())}function $(e){let t=(async()=>(await 0,e()))();return t.$mlNow=e,t}setTimeout(()=>{for(let e of[import(`@markless/c/qoQXdJXG`)])e.catch(()=>{})});