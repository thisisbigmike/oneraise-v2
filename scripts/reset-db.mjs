// Drops every table in the Postgres database at DATABASE_URL. The next request
// re-creates and re-seeds it, with every date relative to that moment.
//
// The Neon database is connected to every Vercel environment, so unless
// DATABASE_URL has been pointed elsewhere this is the production database too.
// It does nothing without --yes.
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Run `vercel env pull .env.local` first.");
  process.exit(1);
}
const host = new URL(url).hostname;
if (!process.argv.includes("--yes")) {
  console.error(`This drops every table in the database on ${host} — production too, if that is where it points.`);
  console.error("Run again with --yes to go ahead: npm run db:reset -- --yes");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? url });
await client.connect();
const { rows } = await client.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
if (rows.length) {
  await client.query(`DROP TABLE ${rows.map((r) => `"${r.tablename}"`).join(", ")} CASCADE`);
}
await client.end();
console.log(rows.length ? `Dropped ${rows.length} tables on ${host}. It is re-seeded on the next request.` : "No tables to drop.");
