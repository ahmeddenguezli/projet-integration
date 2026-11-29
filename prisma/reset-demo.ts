import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const confirmation = "I_UNDERSTAND_THIS_DELETES_ALL_DATABASE_DATA";
const databaseUrl = process.env.DEMO_RESET_DATABASE_URL;
const directUrl = process.env.DEMO_RESET_DIRECT_URL;

if (process.env.NODE_ENV !== "development") {
  throw new Error("La réinitialisation de démonstration est réservée à NODE_ENV=development.");
}
if (
  process.env.DEMO_RESET_CONFIRM !== confirmation ||
  !databaseUrl ||
  !directUrl ||
  databaseUrl !== process.env.DATABASE_URL ||
  directUrl !== process.env.DIRECT_URL
) {
  throw new Error(
    "Pour confirmer la réinitialisation, définissez DEMO_RESET_CONFIRM et faites correspondre les deux URL dédiées aux URL de développement.",
  );
}

const prismaCli = resolve(process.cwd(), "node_modules", "prisma", "build", "index.js");
const tsxCli = resolve(process.cwd(), "node_modules", "tsx", "dist", "cli.mjs");
if (!existsSync(prismaCli) || !existsSync(tsxCli)) {
  throw new Error("Les dépendances Prisma et tsx doivent être installées avant la réinitialisation.");
}

const childEnvironment = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  DIRECT_URL: directUrl,
};

function runNodeScript(scriptPath: string, args: string[]) {
  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    env: childEnvironment,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
    return false;
  }
  return true;
}

if (runNodeScript(prismaCli, ["migrate", "reset", "--force"])) {
  runNodeScript(tsxCli, ["prisma/seed.ts"]);
}
