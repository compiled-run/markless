import { Nav } from '../authoring/Nav.tsrx';

export function ComponentPropsMistyped() @{
	<Nav label={42}>paired</Nav>
}
