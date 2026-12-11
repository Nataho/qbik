import { existsSync } from "node:fs";
import { join } from "node:path";
import { hashPassword, normalizeUsername, validatePassword } from "../auth";
import { QbikDb } from "../db";

try {
  process.loadEnvFile(".env");
} catch {
  // .env is optional.
}

const [usernameArg, passwordArg] = process.argv.slice(2);
if (!usernameArg || !passwordArg) {
  console.error("Usage: npm run reset-password -- <username> <new-password>");
  process.exit(1);
}

const passwordError = validatePassword(passwordArg);
if (passwordError) {
  console.error(passwordError);
  process.exit(1);
}

const dataDir =
  process.env.QB_DATA_DIR ??
  (existsSync("/srv") ? "/srv/qbik-data" : join(process.cwd(), "data"));
const db = new QbikDb(join(dataDir, "qbik.db"));

const user = db.findUserByUsernameNorm(normalizeUsername(usernameArg));
if (!user || user.kind !== "user") {
  console.error(`No user named "${usernameArg}" exists.`);
  db.close();
  process.exit(1);
}

const hash = await hashPassword(passwordArg);
const updated = db.setPasswordHash(user.id, hash);
if (updated) db.deleteTokensForAccount(user.id);
db.close();

if (!updated) {
  console.error("Could not update that password.");
  process.exit(1);
}

console.log(`Password updated for ${user.username}. Existing sessions were signed out.`);
