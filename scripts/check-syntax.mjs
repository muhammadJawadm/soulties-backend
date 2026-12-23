// Fast "does everything at least parse" gate for CI: node scripts/check-syntax.mjs
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const roots = ["src", "prisma", "scripts"];
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== "node_modules" && name !== "migrations") walk(p);
    } else if (/\.(js|mjs|cjs)$/.test(name)) files.push(p);
  }
};
roots.forEach((r) => { try { walk(r); } catch { /* optional dir */ } });

let failed = 0;
for (const f of files) {
  try {
    execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
  } catch (e) {
    failed++;
    console.error(`✖ ${f}\n${e.stderr?.toString()}`);
  }
}
console.log(failed ? `${failed} file(s) failed` : `✔ ${files.length} files parse OK`);
process.exit(failed ? 1 : 0);
