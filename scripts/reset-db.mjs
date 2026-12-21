// Drops every table in the Postgres database at DATABASE_URL. The next request
// re-creates and re-seeds it, with every date relative to that moment.
//
// `vercel env pull .env.local` points DATABASE_URL at oneraise-dev, the
// database for local work and previews; production has its own. It still
// prints the host it is about to wipe, and does nothing without --yes.
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Run `vercel env pull .env.local` first.");
  process.exit(1);
}
const host = new URL(url).hostname;
if (!process.argv.includes("--yes")) {
  console.error(`This drops every table in the database on ${host}.`);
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
