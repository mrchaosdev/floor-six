/** Proves that the jobs are fair: each one is still to be done at the start, and done with its answer. No model and no key. */
import { availableParallelism } from "node:os";
import { away, grade, lay, somewhere } from "./grade.mjs";
import { SHOP, TASKS } from "./tasks.mjs";

const only = process.argv.slice(2), wanted = TASKS.filter(({ id }) => !only.length || only.includes(id));
if (new Set(TASKS.map(({ id }) => id)).size !== 20) { console.error("There have to be twenty jobs with names of their own."); process.exit(1); }
let failed = 0;
const line = [...wanted];
async function one(task) {
  const folder = await somewhere(task.id);
  try {
    await lay(folder, { ...SHOP, ...task.start });
    const before = await grade(task, folder);
    await lay(folder, task.answer);
    const after = await grade(task, folder);
    const wrong = [before.passed && "is done before anybody began", !after.passed && `is not done with its own answer\n${after.why}`].filter(Boolean);
    failed += wrong.length ? 1 : 0;
    console.log(wrong.length ? `FAIL ${task.id} ${wrong.join(", and ")}` : `ok   ${task.id}`);
  } finally { await away(folder); }
}
await Promise.all(Array.from({ length: Math.min(6, availableParallelism()) }, async () => { for (let task = line.shift(); task; task = line.shift()) await one(task); }));
process.exit(failed ? 1 : 0);
