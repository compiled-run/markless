// The page's press listener in sound.ts sends this to the sound toggle.
interface GlobalEventHandlersEventMap {
	soundpress: CustomEvent<import('./sound.ts').SoundPress>;
}
