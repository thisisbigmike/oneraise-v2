// Sets the password of an existing account in the database at DATABASE_URL,
// asking for it at a hidden prompt so it never lands in shell history.
//
//   npm run user:password -- tomi@example.org              (oneraise-dev)
//   npm run user:password:production -- tomi@example.org   (the live site; see README)
//
// This is how a seeded admin account gets a password: admins are seeded with
// one nobody knows rather than the published demo password. Saving a new
// password signs the account out everywhere and clears any sign-in lock, as a
// reset from the site does.
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import pg from "pg";
import { hashPassword, passwordProblem } from "../src/server/password.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Run `vercel env pull .env.local` first.");
  process.exit(1);
}
const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Name the account: npm run user:password -- someone@example.org");
  process.exit(1);
}
const host = new URL(url).hostname;

const client = new pg.Client({ connectionString: url });
await client.connect();
const { rows } = await client.query("SELECT id, role FROM users WHERE email = $1", [email]);
if (!rows.length) {
  console.error(`No account uses ${email} on ${host}.`);
  await client.end();
  process.exit(1);
}
const { id, role } = rows[0];
console.log(`Setting the password for ${email} (${role}) on ${host}.`);

// Typed characters go to a stream that drops them, so nothing is echoed.
let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY), prompt: "" });
// The iterator buffers lines, so piped input works as well as typing.
const lines = rl[Symbol.asyncIterator]();
const ask = async (question) => {
  process.stdout.write(question);
  muted = true;
  const { value, done } = await lines.next();
  muted = false;
  process.stdout.write("\n");
  if (done) {
    console.error("No password given. Nothing changed.");
    await client.end();
    process.exit(1);
  }
  return value;
};

let password;
for (;;) {
  password = await ask("New password: ");
  const problem = passwordProblem(password);
  if (problem) {
    console.error(problem);
    continue;
  }
  if ((await ask("Type it again: ")) === password) break;
  console.error("Those don't match. Start again.");
}
rl.close();

const now = Date.now();
await client.query("BEGIN");
await client.query("UPDATE users SET password_hash = $1, password_changed_at = $2 WHERE id = $3", [hashPassword(password), now, id]);
const { rowCount } = await client.query("DELETE FROM sessions WHERE user_id = $1", [id]);
// A success after the failures lifts the five-failure sign-in lock.
await client.query("INSERT INTO login_attempts (email, at, ip, success) VALUES ($1, $2, 'cli', 1)", [email, now]);
await client.query("COMMIT");
await client.end();
console.log(`Saved. ${rowCount ? `Signed out ${rowCount} session${rowCount === 1 ? "" : "s"}.` : "It had no open sessions."}`);
