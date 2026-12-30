// Runs in every node of an agent on Windows, before the program itself. To find the real name of a file, node looks at
// every folder above it, from the drive down, and gives up at the first one that it may not look at. For the folders
// above those that are open to the agent, and only for them, this says that they are folders. It opens nothing.
const fs = process.binding("fs"), old = fs.lstat;
// The shell turns the slashes of settings around.
const open = (process.env.FLOOR_OPEN || "").replace(/\//g, "\\").toLowerCase().split(";").filter(Boolean);
const plain = (path) => String(path).replace(/^\\\\\?\\/, "").replace(/\//g, "\\").replace(/\\*$/, "\\").toLowerCase();
const above = (path) => { const at = plain(path); return open.some((one) => (one + "\\").startsWith(at)); };
const hidden = (error, path) => error && (error.code === "EPERM" || error.code === "EACCES") && above(path);
fs.lstat = function (path, big, request, ...rest) {
  if (request && request.oncomplete) {
    const done = request.oncomplete;
    request.oncomplete = function (error, ...found) {
      if (!hidden(error, path)) return done.call(this, error, ...found);
      let folder;
      try { folder = old.call(fs, open[0], big, undefined, true); } catch { return done.call(this, error); }
      return done.call(this, null, folder);
    };
    return old.call(this, path, big, request, ...rest);
  }
  const again = (error) => { if (hidden(error, path)) return old.call(this, open[0], big, request, ...rest); throw error; };
  try {
    const got = old.call(this, path, big, request, ...rest);
    return got && got.catch ? got.catch(again) : got;
  } catch (error) { return again(error); }
};
