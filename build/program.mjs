/** Where cargo puts the finished server. Somebody may have told it another folder than `server/target`, and an old program could still lie there. */
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export function builtServer() {
  const { target_directory } = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--no-deps"], { cwd: fileURLToPath(new URL("../server", import.meta.url)), maxBuffer: 1 << 28, encoding: "utf8" }));
  return join(target_directory, "release", `floor-server${process.platform === "win32" ? ".exe" : ""}`);
}
