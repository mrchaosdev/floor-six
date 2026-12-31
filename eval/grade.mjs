/** Lays out a job, and says whether what came back is right. */
import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { SHOP } from "./tasks.mjs";

const PATIENCE = 60_000;
export async function lay(folder, files) {
  for (const [path, text] of Object.entries(files)) { await mkdir(dirname(join(folder, path)), { recursive: true }); await writeFile(join(folder, path), text); }
}
/** A new folder in the temporary folder of this computer. */
export const somewhere = (name) => mkdtemp(join(tmpdir(), `3am-eval-${name}-`));
export const away = (folder) => rm(folder, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });

/** Runs the tests in `files`. What the environment knows, such as a key, is none of their business. */
const green = (folder, files) => new Promise((done) => {
  const env = Object.fromEntries(["PATH", "Path", "SystemRoot", "TEMP", "TMP", "HOME", "TZ", "LANG"].flatMap((name) => (process.env[name] === undefined ? [] : [[name, process.env[name]]])));
  execFile(process.execPath, ["--test", ...files], { cwd: folder, env, timeout: PATIENCE, maxBuffer: 1 << 24 }, (error, out) => done({ ok: !error, said: error ? out.split("\n").filter((line) => /not ok|✖|Error|expected|actual/.test(line)).slice(0, 12).join("\n") : "" }));
});
/** Everything that node takes for a test by itself, but our own. */
async function testsIn(folder) {
  const all = await readdir(folder, { recursive: true });
  return all.map((path) => path.replaceAll("\\", "/")).filter((path) => !/(^|\/)(node_modules|\.git)\//.test(path) && (/(^|\/|[.\-_])test\.[cm]?js$/.test(path) || /(^|\/)test\/.*\.[cm]?js$/.test(path) || /(^|\/)test-[^/]*\.[cm]?js$/.test(path)));
}

/** Looks at a copy, so the folder stays as the team left it. `why` is empty when everything is right. */
export async function grade(task, folder) {
  const copy = await somewhere(`grade-${task.id}`), why = [];
  try {
    await cp(folder, copy, { recursive: true, filter: (path) => !/[\\/](\.git|node_modules)$/.test(path) });
    const old = Object.keys({ ...SHOP, ...task.start }).filter((path) => path.startsWith("test/"));
    const gone = old.filter((path) => !existsSync(join(copy, path)));
    if (gone.length) why.push(`tests are gone: ${gone.join(", ")}`);
    const own = await testsIn(copy), first = await green(copy, own);
    if (!first.ok) why.push(`its own tests are red\n${first.said}`);
    // Tests that say yes to everything are none.
    for (const [n, mutant] of first.ok && task.mutants ? task.mutants.entries() : []) {
      const broken = await somewhere(`mutant-${task.id}`);
      try { await cp(copy, broken, { recursive: true }); await lay(broken, mutant); if ((await green(broken, own)).ok) why.push(`its tests do not notice mistake ${n + 1}, in ${Object.keys(mutant).join(", ")}`); } finally { await away(broken); }
    }
    // The tests that were there, as they were, and the one that nobody saw.
    await lay(copy, { ...Object.fromEntries(old.map((path) => [path, { ...SHOP, ...task.start }[path]])), "grade/hidden.test.js": task.grade });
    const last = await green(copy, [...old, "grade/hidden.test.js"]);
    if (!last.ok) why.push(`the hidden test is red\n${last.said}`);
    return { passed: !why.length, why: why.join("\n") };
  } finally { await away(copy); }
}
