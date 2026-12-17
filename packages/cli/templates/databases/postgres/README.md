
## Database

The app keeps its data in Postgres, through [postgres.js](https://github.com/porsager/postgres) and typed `.sql` files from [Reylo](https://reylo.dev). It needs Node 24 or later.

`typecheck`, `build` and `test` start their own throwaway Postgres, so they need only the Postgres programs `initdb` and `pg_ctl` on your PATH (`brew install postgresql@17`, or `apt install postgresql` and set `PG_BIN=/usr/lib/postgresql/<version>/bin`). Without them, those scripts stop with a message naming them. To use a Postgres server you already run instead, set `TEST_POSTGRES_URL` to it.

To run the app, create a database, copy `.env.example` to `.env`, point `DATABASE_URL` at it, then apply the migrations:

```sh
createdb {{packageName}}
{{run}} migrate
```

Add a table with a new numbered file in `migrations/`. Open {{devUrl}}/notes to see the rows of the example table, which `server/list-notes.sql` reads.
