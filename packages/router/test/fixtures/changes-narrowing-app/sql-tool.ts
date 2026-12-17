import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// A stand-in for a typed-SQL tool: each .sql file becomes a function of its named parameters, and every call reports to
// the framework the tables it reads and writes, keyed by row where the statement compares a key column with a parameter.

type Side = { readonly table: string; readonly column?: string; readonly param?: string };
type Statement = { readonly reads: Side[]; readonly writes: Side[]; readonly returns: boolean };

function describe(sql: string): Statement {
	const text = sql.replace(/\s+/g, ' ').trim();
	const where = /\bwhere (\w+) = :(\w+)/i.exec(text);
	const keyed = (table: string): Side => (where ? { table, column: where[1]!, param: where[2]! } : { table });
	const insert = /^insert into (\w+) \(([^)]*)\) values \(([^)]*)\)/i.exec(text);
	if (insert) {
		const columns = insert[2]!.split(',').map((column) => column.trim());
		const values = insert[3]!.split(',').map((value) => value.trim());
		const writes: Side[] = [{ table: insert[1]! }];
		columns.forEach((column, index) => {
			const param = /^:(\w+)$/.exec(values[index]!)?.[1];
			if (param) writes.push({ table: insert[1]!, column, param });
		});
		return { reads: [], writes, returns: false };
	}
	const update = /^(?:update (\w+)|delete from (\w+))/i.exec(text);
	if (update) return { reads: [], writes: [keyed(update[1] ?? update[2]!)], returns: false };
	const from = /\bfrom (\w+)/i.exec(text);
	return { reads: from ? [keyed(from[1]!)] : [], writes: [], returns: true };
}

/** The tool's own analysis of every statement it owns: per table, the columns any statement keys by. */
function keyColumns(dir: string): Map<string, Set<string>> {
	const columns = new Map<string, Set<string>>();
	const visit = (at: string) => {
		for (const entry of readdirSync(at, { withFileTypes: true })) {
			const path = join(at, entry.name);
			if (entry.isDirectory()) visit(path);
			else if (entry.name.endsWith('.sql')) {
				const statement = describe(readFileSync(path, 'utf8'));
				for (const side of [...statement.reads, ...statement.writes])
					if (side.column) (columns.get(side.table) ?? columns.set(side.table, new Set()).get(side.table)!).add(side.column);
			}
		}
	};
	visit(dir);
	return columns;
}

export function sqlFiles(options: { readonly dir: string; readonly database: string }) {
	return {
		name: 'fixture:sql-files',
		api: { marklessData: { reports: (id: string) => id.endsWith('.sql') } },
		transform(code: string, id: string) {
			if (!id.endsWith('.sql')) return null;
			const statement = describe(code);
			const columns = keyColumns(options.dir);
			const others = (side: Side) => [...(columns.get(side.table) ?? [])].filter((column) => column !== side.column);
			return `import { database } from ${JSON.stringify(options.database)};
const reads = ${JSON.stringify(statement.reads)};
const writes = ${JSON.stringify(statement.writes)};
const others = ${JSON.stringify(Object.fromEntries([...statement.reads, ...statement.writes].map((side) => [side.table, others(side)])))};
const keyed = (side, params) => side.column && params[side.param] != null ? \`\${side.table}|\${side.column}=\${params[side.param]}\` : undefined;
export default function run(params = {}) {
	const read = reads.flatMap((side) => { const key = keyed(side, params); return key ? [key, \`\${side.table}|~\${side.column}\`] : [side.table]; });
	const keys = writes.flatMap((side) => { const key = keyed(side, params); return key ? [key] : []; });
	const tables = [...new Set(writes.map((side) => side.table))];
	const wrote = [...tables, ...keys, ...tables.flatMap((table) => others[table].filter((column) => !writes.some((side) => side.table === table && side.column === column && keyed(side, params))).map((column) => \`\${table}|~\${column}\`))];
	globalThis[Symbol.for('markless.data')]?.({ reads: read, writes: wrote });
	const runs = (globalThis[Symbol.for('fixture:sql-runs')] ??= {});
	runs[${JSON.stringify(id.split('/').pop())}] = (runs[${JSON.stringify(id.split('/').pop())}] ?? 0) + 1;
	const prepared = database().prepare(${JSON.stringify(code)});
	return ${statement.returns ? 'prepared.all(params)' : 'prepared.run(params)'};
}
`;
		},
	};
}
