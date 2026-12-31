/** Tries `install.sh` with the finished program: on macOS and Linux, in a home folder that is made for it. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Unpacks `file`, installs what is in it, starts it with `start`, and removes it. On a computer that is thrown away
 * afterwards it also removes all that 3AM keeps. Never on yours: the place for passwords belongs to your account and not
 * to a home folder, so the keys that your own 3AM remembers would be gone.
 */
export async function tryUnix(file, name, version, start) {
  const base = mkdtempSync(join(tmpdir(), "3am-")), home = join(base, "home"), data = join(base, "kept");
  const env = { ...process.env, HOME: home, FLOOR_SIX_DATA: data };
  delete env.XDG_DATA_HOME;
  const put = join(home, ".local/share/3am"), command = join(home, ".local/bin/3am");
  const run = (program, ...words) => execFileSync(program, words, { env, encoding: "utf8", timeout: 60_000 });
  const gone = () => { for (const path of [put, command, join(home, ".local/share/applications/3am.desktop")]) if (existsSync(path)) throw new Error(`${path} is still there.`); };
  try {
    mkdirSync(home);
    execFileSync("tar", ["-xzf", file, "-C", base]);
    const setup = join(base, name, "install.sh");
    run(setup);
    const said = await start(command, data);
    if (said !== version) throw new Error(`The installed one says that it is ${said}, and not ${version}.`);
    if (!existsSync(data)) throw new Error("It kept nothing, so there is nothing to try.");
    run(join(put, "install.sh"), "--remove");
    gone();
    if (!existsSync(data)) throw new Error("It took the jobs along without being asked.");
    if (!process.env.CI) return;
    if (process.platform === "darwin") {
      // Every account has one, but this home is new.
      mkdirSync(join(home, "Library/Keychains"), { recursive: true });
      mkdirSync(join(home, "Library/Preferences"), { recursive: true });
      const keys = join(home, "Library/Keychains/login.keychain-db");
      run("security", "create-keychain", "-p", "trial", keys);
      run("security", "default-keychain", "-s", keys);
      run("security", "unlock-keychain", "-p", "trial", keys);
    }
    run(setup);
    run(join(put, "install.sh"), "--remove", "--all");
    gone();
    if (existsSync(data) && readdirSync(data).length) throw new Error(`It left ${readdirSync(data).join(", ")}.`);
  } finally {
    rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
