export function StyleValues({ x, y }: { x: number; y: number }) @{
	const base = { color: 'red', marginTop: 4 };
	<>
		<div style={{ position: 'absolute' }}>object</div>
		<div style={{ transform: `translate(${x}%, ${y}%)` }}>built from props</div>
		<div style={{ '--panel-offset': x, opacity: undefined }}>custom property</div>
		<div style={{ 'padding-top': 6 }}>hyphenated key</div>
		<div style={{ WebkitTransform: 'none', msGridRows: 'none' }}>vendor prefix</div>
		<div style={{ top: 0, width: 100 }}>bare number</div>
		<div style={{ ...base, color: 'blue' }}>spread</div>
		<div style="position: absolute">css text</div>
		<div style={`transform: translate(${x}%, ${y}%)`}>interpolated css text</div>
	</>
}
