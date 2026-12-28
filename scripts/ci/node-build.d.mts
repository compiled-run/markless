export interface NodeBuild {
	version: string;
	execPath: string;
	zlib: string | undefined;
	sharedZlib: boolean;
	sharedBrotli: boolean;
}
export declare function workflowNodeMajors(doc: unknown): number[];
export declare function nodeBuildProblem(node: NodeBuild, majors: number[]): string | null;
export declare function runningNode(): NodeBuild;
