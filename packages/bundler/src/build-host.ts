/** What the build may ask of the machine it runs on. A missing file or folder is an ordinary answer, never an error. */
export interface BuildHost {
	/** The file's text, or undefined when there is no such file. */
	readText(file: string): string | undefined;
	isFile(file: string): boolean;
	/** The names in a folder, sorted; none when there is no such folder. */
	list(folder: string): readonly string[];
}
