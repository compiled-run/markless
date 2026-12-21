export const dismissOnPress = (done: () => void) => (el: HTMLElement) => {
	const press = () => done();
	el.addEventListener('click', press);
	return () => el.removeEventListener('click', press);
};
