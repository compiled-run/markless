

import{iz as e,uI as t}from"@markless/c/VWOaYYLe";import{J$ as i,$N as a,dz as o,H4 as s,jk as c,KW as l,Jg as u}from"@markless/c/ehPUIZKJ";function d(e){return e.graph.read(`computed:shots`,[]),{shots:[],taken:0,room:4}}function f(){return(f=e((()=>{})))()}var p,m,h,g;function _(){return(_=e((()=>{i(),p={passId:`render-data`,filename:`pages/index.tsrx`,root:{componentName:`Album`,templateId:`template:Album`},chunks:[{id:`repeat:repeat:0:row`,kind:`repeat-row`,componentName:`Album`,statics:[`<img class="alb-corners mk-woh4w1"`,` alt="">`],hosts:[],slots:[{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`ink('corners')`},staticIndex:0}],inertElements:[1,0]},{id:`repeat:repeat:1:row`,kind:`repeat-row`,componentName:`Album`,statics:[`<button type="button" class="alb-print mk-woh4w1"`,``,``,``,`><img class="alb-paper mk-woh4w1"`,` alt=""><span class="alb-pic mk-woh4w1"><img class="alb-cage mk-woh4w1"`,` alt=""><img class="alb-film mk-woh4w1"`,` alt=""`,`></span><span class="alb-says mk-woh4w1"><!--markless-slot:8-->`,`</span></button>`],hosts:[{hostNodeId:`h4`,tagName:`button`,coordinate:{kind:`child-index`,path:[0]}}],slots:[{kind:`attribute`,name:`aria-label`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`'Photo: ' + says(shot.frame) + '. Delete throws it away'`},staticIndex:0},{kind:`attribute`,name:`data-held`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`held === shot.id`},staticIndex:1},{kind:`attribute`,name:`data-thrown`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`tossed === shot.id`},staticIndex:2},{kind:`attribute`,name:`style`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`held === shot.id || tossed === shot.id ? spot(shot.slot, shot.id) + grip : spot(shot.slot, shot.id)`},staticIndex:3},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,0]},residue:{kind:`authored-expression`,source:`ink('print')`},staticIndex:4},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,1,0]},residue:{kind:`authored-expression`,source:`ink('cage')`},staticIndex:5},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,1,1]},residue:{kind:`authored-expression`,source:`ink('scenes')`},staticIndex:6},{kind:`attribute`,name:`style`,coordinate:{kind:`child-index`,path:[0,1,1]},residue:{kind:`authored-expression`,source:`'--frame:' + shot.frame`},staticIndex:7},{kind:`text`,residue:{kind:`authored-expression`,source:`says(shot.frame)`},coordinate:{kind:`comment-anchor`,path:[0,2,0]},staticIndex:8}],inertElements:[0,0,0,0,0,1,2,1,0,1,0]},{id:`template:Album`,kind:`template`,componentName:`Album`,statics:[`<div class="alb mk-woh4w1"><div class="alb-places mk-woh4w1"><!--markless-slot:0-->`,`</div><div class="alb-page mk-woh4w1"><!--markless-slot:1-->`,`</div><img class="alb-bin mk-woh4w1"`,` alt="A bin"></div>`],hosts:[{hostNodeId:`h1`,tagName:`div`,coordinate:{kind:`child-index`,path:[0,0]}},{hostNodeId:`h3`,tagName:`div`,coordinate:{kind:`child-index`,path:[0,1]}},{hostNodeId:`h10`,tagName:`img`,coordinate:{kind:`child-index`,path:[0,2]}}],slots:[{kind:`repeat`,repeatId:`repeat:0`,rowTemplateId:`repeat:repeat:0:row`,coordinate:{kind:`comment-anchor`,path:[0,0,0]},staticIndex:0},{kind:`repeat`,repeatId:`repeat:1`,rowTemplateId:`repeat:repeat:1:row`,coordinate:{kind:`comment-anchor`,path:[0,1,0]},staticIndex:1},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,2]},residue:{kind:`authored-expression`,source:`ink('bin')`},staticIndex:2}],inertElements:[1,0,0,0,0,0,0]}],hosts:[{id:`h1`,tagName:`div`,hostNodeId:`h1`},{id:`h3`,tagName:`div`,hostNodeId:`h3`},{id:`h4`,tagName:`button`,hostNodeId:`h4`},{id:`h10`,tagName:`img`,hostNodeId:`h10`}],initialValues:[{graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,value:{kind:`symbol-function`,symbolId:`symbol:10`}},{graphNodeId:`computed:shots`,value:{kind:`symbol-function`,symbolId:`symbol:7`}},{graphNodeId:`computed:places`,value:{kind:`symbol-function`,symbolId:`symbol:8`}},{graphNodeId:`state:held`,value:{kind:`constant`,value:-1}},{graphNodeId:`state:tossed`,value:{kind:`constant`,value:-1}},{graphNodeId:`state:start`,value:{kind:`constant`,value:{x:0,y:0}}},{graphNodeId:`state:dx`,value:{kind:`constant`,value:0}},{graphNodeId:`state:dy`,value:{kind:`constant`,value:0}},{graphNodeId:`state:to`,value:{kind:`constant`,value:{x:0,y:0}}},{graphNodeId:`computed:grip`,value:{kind:`symbol-function`,symbolId:`symbol:9`}}],branches:[],repeats:[{repeatId:`repeat:0`,parentHostNodeId:`h1`,rowHostNodeId:`h2`,itemName:`place`,collectionGraphNodeId:`computed:places`,collectionPath:[],keyPath:[],itemKey:!0,rowChunkId:`repeat:repeat:0:row`,rowElementCount:1,parentPath:[0],directSupported:!0},{repeatId:`repeat:1`,parentHostNodeId:`h3`,rowHostNodeId:`h4`,itemName:`shot`,collectionGraphNodeId:`computed:shots`,collectionPath:[],keyPath:[`id`],rowChunkId:`repeat:repeat:1:row`,rowElementCount:6,parentPath:[1],eventControls:[{eventName:`pointerdown`,hostPath:[],handlerSource:`(event: PointerEvent) => (function pointer(event: PointerEvent, id: number) {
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
	})(shot.id)`,symbolId:`symbol:6`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}}],directSupported:!0}],boundaries:[],interactions:[{eventId:`event:0`,hostNodeId:`h4`,eventName:`pointerdown`,symbolIds:[`symbol:0`]},{eventId:`event:1`,hostNodeId:`h4`,eventName:`pointermove`,symbolIds:[`symbol:1`]},{eventId:`event:2`,hostNodeId:`h4`,eventName:`pointerup`,symbolIds:[`symbol:2`]},{eventId:`event:3`,hostNodeId:`h4`,eventName:`pointercancel`,symbolIds:[`symbol:3`]},{eventId:`event:4`,hostNodeId:`h4`,eventName:`keydown`,symbolIds:[`symbol:4`]},{eventId:`event:5`,hostNodeId:`h4`,eventName:`click`,symbolIds:[`symbol:5`]},{eventId:`event:6`,hostNodeId:`h4`,eventName:`animationend`,symbolIds:[`symbol:6`]}]},m={Album:{name:`Album`,state:{version:1,cells:[{graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,name:`photos`,valueKind:`object`},{graphNodeId:`state:held`,name:`held`,valueKind:`unknown`,value:{version:1,root:-1,records:[]}},{graphNodeId:`state:tossed`,name:`tossed`,valueKind:`unknown`,value:{version:1,root:-1,records:[]}},{graphNodeId:`state:start`,name:`start`,valueKind:`object`,value:{version:1,root:{$ref:0},records:[{id:0,type:`object`,fields:[[`x`,0],[`y`,0]]}]}},{graphNodeId:`state:dx`,name:`dx`,valueKind:`scalar`,value:{version:1,root:0,records:[]}},{graphNodeId:`state:dy`,name:`dy`,valueKind:`scalar`,value:{version:1,root:0,records:[]}},{graphNodeId:`state:to`,name:`to`,valueKind:`object`,value:{version:1,root:{$ref:0},records:[{id:0,type:`object`,fields:[[`x`,0],[`y`,0]]}]}}],computed:[{graphNodeId:`computed:shots`,name:`shots`,async:!1,deriveSymbolId:`symbol:7`,dependencies:[{graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,path:[`shots`]}]},{graphNodeId:`computed:places`,name:`places`,async:!1,deriveSymbolId:`symbol:8`,dependencies:[{graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,path:[`room`]}]},{graphNodeId:`computed:grip`,name:`grip`,async:!1,deriveSymbolId:`symbol:9`,dependencies:[{graphNodeId:`state:dx`,path:[]},{graphNodeId:`state:dy`,path:[]},{graphNodeId:`state:to`,path:[`x`]},{graphNodeId:`state:to`,path:[`y`]}],deriveOnRead:!0}],sharedDefinitions:[{id:`shared:node_modules/@snap/roll/roll.tsrx#roll`,name:`roll`,exportedName:`roll`,version:0,graphNodeIds:[`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`],returnProperties:[{kind:`graph`,name:`shots`,graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,path:[`shots`]},{kind:`graph`,name:`taken`,graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,path:[`taken`]},{kind:`graph`,name:`room`,graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,path:[`room`]}]}]},servedComputedIndexes:[0,1,2],pageCellIds:[`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`],view:{version:1,locators:[{hostNodeId:`h1`,strategy:`dom-order`,index:1,tagName:`div`},{hostNodeId:`h3`,strategy:`dom-order`,index:3,tagName:`div`},{hostNodeId:`h4`,strategy:`dom-order`,index:4,tagName:`button`},{hostNodeId:`h10`,strategy:`dom-order`,index:10,tagName:`img`}],events:[{hostNodeId:`h4`,eventName:`pointerdown`,symbolIds:[`symbol:0`]},{hostNodeId:`h4`,eventName:`pointermove`,symbolIds:[`symbol:1`]},{hostNodeId:`h4`,eventName:`pointerup`,symbolIds:[`symbol:2`]},{hostNodeId:`h4`,eventName:`pointercancel`,symbolIds:[`symbol:3`]},{hostNodeId:`h4`,eventName:`keydown`,symbolIds:[`symbol:4`]},{hostNodeId:`h4`,eventName:`click`,symbolIds:[`symbol:5`]},{hostNodeId:`h4`,eventName:`animationend`,symbolIds:[`symbol:6`]}],domUpdates:[],behaviors:[],elementHandles:[{hostNodeId:`h10`,handleId:`element:bin`,name:`bin`}],keyedRepeats:[{id:`repeat:0`,parentHostNodeId:`h1`,collectionGraphNodeId:`computed:places`,collectionPath:[],keyPath:[],itemName:`place`,rowElementCount:1,rowTemplate:{html:`<img class="alb-corners mk-woh4w1" alt="">`,componentName:`Album`,attributeSlots:[{path:[0],name:`src`,source:`ink('corners')`}]},rowEvents:[]},{id:`repeat:1`,rowElementHandles:[{hostPath:[],handleId:`element:prints`,name:`prints`,plural:!0}],parentHostNodeId:`h3`,collectionGraphNodeId:`computed:shots`,collectionPath:[],keyPath:[`id`],itemName:`shot`,rowElementCount:6,rowTemplate:{html:`<button type="button" class="alb-print mk-woh4w1"><img class="alb-paper mk-woh4w1" alt=""><span class="alb-pic mk-woh4w1"><img class="alb-cage mk-woh4w1" alt=""><img class="alb-film mk-woh4w1" alt=""></span><span class="alb-says mk-woh4w1"><!--markless-slot:8--></span></button>`,componentName:`Album`,textSlots:[{path:[0,2,0],source:`says(shot.frame)`}],attributeSlots:[{path:[0],name:`aria-label`,source:`'Photo: ' + says(shot.frame) + '. Delete throws it away'`},{path:[0],name:`data-held`,source:`held === shot.id`,reads:[{graphNodeId:`state:held`,path:[]}]},{path:[0],name:`data-thrown`,source:`tossed === shot.id`,reads:[{graphNodeId:`state:tossed`,path:[]}]},{path:[0],name:`style`,source:`held === shot.id || tossed === shot.id ? spot(shot.slot, shot.id) + grip : spot(shot.slot, shot.id)`,reads:[{graphNodeId:`state:held`,path:[]},{graphNodeId:`state:tossed`,path:[]},{graphNodeId:`computed:grip`,path:[]}]},{path:[0,0],name:`src`,source:`ink('print')`},{path:[0,1,0],name:`src`,source:`ink('cage')`},{path:[0,1,1],name:`src`,source:`ink('scenes')`},{path:[0,1,1],name:`style`,source:`'--frame:' + shot.frame`}]},rowEvents:[{hostPath:[],eventName:`pointerdown`,symbolIds:[`symbol:0`]},{hostPath:[],eventName:`pointermove`,symbolIds:[`symbol:1`]},{hostPath:[],eventName:`pointerup`,symbolIds:[`symbol:2`]},{hostPath:[],eventName:`pointercancel`,symbolIds:[`symbol:3`]},{hostPath:[],eventName:`keydown`,symbolIds:[`symbol:4`]},{hostPath:[],eventName:`click`,symbolIds:[`symbol:5`]},{hostPath:[],eventName:`animationend`,symbolIds:[`symbol:6`]}]}],branches:[],asyncBoundaries:[]},rootChunkId:`template:Album`,chunks:[{id:`repeat:repeat:0:row`,kind:`repeat-row`,componentName:`Album`,hosts:[],slots:[{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`ink('corners')`},staticIndex:0}],inertElements:[1,0],nativeTemplateId:`markless-render-data:pages%2Findex.tsrx:Album:template:repeat%3Arepeat%3A0%3Arow`},{id:`repeat:repeat:1:row`,kind:`repeat-row`,componentName:`Album`,hosts:[{hostNodeId:`h4`,tagName:`button`,coordinate:{kind:`child-index`,path:[0]}}],slots:[{kind:`attribute`,name:`aria-label`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`'Photo: ' + says(shot.frame) + '. Delete throws it away'`},staticIndex:0},{kind:`attribute`,name:`data-held`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`held === shot.id`},staticIndex:1},{kind:`attribute`,name:`data-thrown`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`tossed === shot.id`},staticIndex:2},{kind:`attribute`,name:`style`,coordinate:{kind:`child-index`,path:[0]},residue:{kind:`authored-expression`,source:`held === shot.id || tossed === shot.id ? spot(shot.slot, shot.id) + grip : spot(shot.slot, shot.id)`},staticIndex:3},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,0]},residue:{kind:`authored-expression`,source:`ink('print')`},staticIndex:4},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,1,0]},residue:{kind:`authored-expression`,source:`ink('cage')`},staticIndex:5},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,1,1]},residue:{kind:`authored-expression`,source:`ink('scenes')`},staticIndex:6},{kind:`attribute`,name:`style`,coordinate:{kind:`child-index`,path:[0,1,1]},residue:{kind:`authored-expression`,source:`'--frame:' + shot.frame`},staticIndex:7},{kind:`text`,residue:{kind:`authored-expression`,source:`says(shot.frame)`},coordinate:{kind:`comment-anchor`,path:[0,2,0]},staticIndex:8}],inertElements:[0,0,0,0,0,1,2,1,0,1,0],nativeTemplateId:`markless-render-data:pages%2Findex.tsrx:Album:template:repeat%3Arepeat%3A1%3Arow`},{id:`template:Album`,kind:`template`,componentName:`Album`,hosts:[{hostNodeId:`h1`,tagName:`div`,coordinate:{kind:`child-index`,path:[0,0]}},{hostNodeId:`h3`,tagName:`div`,coordinate:{kind:`child-index`,path:[0,1]}},{hostNodeId:`h10`,tagName:`img`,coordinate:{kind:`child-index`,path:[0,2]}}],slots:[{kind:`repeat`,repeatId:`repeat:0`,rowTemplateId:`repeat:repeat:0:row`,coordinate:{kind:`comment-anchor`,path:[0,0,0]},staticIndex:0},{kind:`repeat`,repeatId:`repeat:1`,rowTemplateId:`repeat:repeat:1:row`,coordinate:{kind:`comment-anchor`,path:[0,1,0]},staticIndex:1},{kind:`attribute`,name:`src`,coordinate:{kind:`child-index`,path:[0,2]},residue:{kind:`authored-expression`,source:`ink('bin')`},staticIndex:2}],inertElements:[1,0,0,0,0,0,0],nativeTemplateId:`markless-render-data:pages%2Findex.tsrx:Album:template:template%3AAlbum`}],hostNodeIds:[`h4`,`h1`,`h3`,`h10`],branchIds:[],boundaryIds:[],repeatIds:[`repeat:0`,`repeat:1`],initialValues:[{graphNodeId:`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,value:{kind:`symbol-function`,symbolId:`symbol:10`}},{graphNodeId:`computed:shots`,value:{kind:`symbol-function`,symbolId:`symbol:7`}},{graphNodeId:`computed:places`,value:{kind:`symbol-function`,symbolId:`symbol:8`}},{graphNodeId:`state:held`,value:{kind:`constant`,value:-1}},{graphNodeId:`state:tossed`,value:{kind:`constant`,value:-1}},{graphNodeId:`state:start`,value:{kind:`constant`,value:{x:0,y:0}}},{graphNodeId:`state:dx`,value:{kind:`constant`,value:0}},{graphNodeId:`state:dy`,value:{kind:`constant`,value:0}},{graphNodeId:`state:to`,value:{kind:`constant`,value:{x:0,y:0}}},{graphNodeId:`computed:grip`,value:{kind:`symbol-function`,symbolId:`symbol:9`}}],initialValueKinds:{"shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos":`state-initializer`,"computed:shots":`sync-computed-derive`,"computed:places":`sync-computed-derive`,"computed:grip":`sync-computed-derive`},stateGraphNodeIds:[`shared:node_modules/@snap/roll/roll.tsrx#roll/state:photos`,`element:bin`,`element:prints`,`computed:shots`,`computed:places`,`state:held`,`state:tossed`,`state:start`,`state:dx`,`state:dy`,`state:to`,`computed:grip`],branches:[],repeats:[{repeatId:`repeat:0`,parentHostNodeId:`h1`,rowHostNodeId:`h2`,itemName:`place`,collectionGraphNodeId:`computed:places`,collectionPath:[],keyPath:[],itemKey:!0,rowChunkId:`repeat:repeat:0:row`,rowElementCount:1,parentPath:[0],directSupported:!0},{repeatId:`repeat:1`,parentHostNodeId:`h3`,rowHostNodeId:`h4`,itemName:`shot`,collectionGraphNodeId:`computed:shots`,collectionPath:[],keyPath:[`id`],rowChunkId:`repeat:repeat:1:row`,rowElementCount:6,parentPath:[1],eventControls:[{eventName:`pointerdown`,hostPath:[],handlerSource:`(event: PointerEvent) => (function pointer(event: PointerEvent, id: number) {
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
	})(shot.id)`,symbolId:`symbol:6`,itemContext:{kind:`keyed-repeat-item`,repeatId:`repeat:1`,itemName:`shot`,keyPath:[`id`]}}],directSupported:!0}],boundaries:[],edges:[],propCellId:null,ownsModuleData:!0,readResidue:(e,t)=>{let n=t.repeatItem,r=t.read(`state:held`),i=t.read(`state:tossed`),c=t.read(`computed:grip`);switch(e.source){case`ink('corners')`:return a(`corners`);case`'Photo: ' + says(shot.frame) + '. Delete throws it away'`:return`Photo: `+o(n.frame)+`. Delete throws it away`;case`held === shot.id`:return r===n.id;case`tossed === shot.id`:return i===n.id;case`held === shot.id || tossed === shot.id ? spot(shot.slot, shot.id) + grip : spot(shot.slot, shot.id)`:return r===n.id||i===n.id?s(n.slot,n.id)+c:s(n.slot,n.id);case`ink('print')`:return a(`print`);case`ink('cage')`:return a(`cage`);case`ink('scenes')`:return a(`scenes`);case`'--frame:' + shot.frame`:return`--frame:`+n.frame;case`says(shot.frame)`:return o(n.frame);case`ink('bin')`:return a(`bin`);default:throw Error(`MARKLESS_PRERENDER_RESIDUE_MISSING: `+e.source)}},initializers:{"symbol:10":d,"symbol:7":c,"symbol:8":l,"symbol:9":u}}},h={rootComponentName:`Album`,renderData:p,components:m,imports:{}}})))()}function v(){return(v=e((()=>{_()})))()}var y=t({default:()=>g});function b(){return(b=e((()=>{g=Promise.all([C(`@markless/c/ehPUIZKJ`,`$mlK1B3`,()=>import(`@markless/c/ehPUIZKJ`)),w($mlp0CG)]).then(([e,t])=>({renderData:t.marklessPrerenderData,loadSymbol:e.loadSymbol}))})))()}export{b as _O,y as x_};const x=(function(e){let t=Object.keys(e).sort(),n=Object.create(null);for(let e of t)Object.defineProperty(n,e,{writable:!0,enumerable:!0,configurable:!1});return Object.defineProperty(n,Symbol.toStringTag,{value:`Module`}),Object.preventExtensions(n),new Proxy(n,{get(t,n){return Object.hasOwn(e,n)?Reflect.get(e,n):Reflect.get(t,n)},getOwnPropertyDescriptor(t,n){let r=Reflect.getOwnPropertyDescriptor(t,n);return r&&typeof n==`string`&&(r.value=Reflect.get(e,n)),r},defineProperty(t,n,r){return Object.hasOwn(e,n)?r.configurable!==!0&&r.enumerable!==!1&&r.writable!==!1&&!(`get`in r)&&!(`set`in r)&&(!(`value`in r)||Object.is(r.value,Reflect.get(e,n))):Reflect.defineProperty(t,n,r)},set(){return!1},ownKeys(){return[...t,Symbol.toStringTag]}})});function S(e,t){let n=e.state;if(n){if(n.failed)throw n.error;return n.value}try{return(e.state={value:x(t())}).value}catch(t){throw(e.state={failed:!0,error:t}).error}}export function $mlQOSg(){return S($mlQOSg,()=>(f(),{get symbol_10_1u5ovb1(){return d}}))}export function $mlp0CG(){return S($mlp0CG,()=>(v(),{get marklessPrerenderData(){return h},get marklessRenderData(){return p}}))}(globalThis.__marklessPacks??={})[import.meta.url]={$mlQOSg};function C(e,t,n){let r=globalThis.__marklessPacks?.[import.meta.resolve?.(e)];return r?w(r[t]):n().then(e=>e[t]())}function w(e){let t=(async()=>(await 0,e()))();return t.$mlNow=e,t}