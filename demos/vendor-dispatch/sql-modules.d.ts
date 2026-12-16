// TypeScript 5.9 (markless-tsc) has no content mappers; TypeScript 7.1 types each .sql file from the database.
declare module '*.sql' {
	const query: any;
	export default query;
}
