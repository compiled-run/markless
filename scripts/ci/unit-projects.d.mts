export declare const UNIT_PROJECTS: readonly string[];
export declare const SHARED_WORKER_PROJECT: string;
export declare function unitProjects(repoRoot: string): Promise<
	{
		name: string;
		files: string[];
		include: string[];
		exclude: string[];
	}[]
>;
