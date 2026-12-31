# busybox.exe

The shell and the small tools (`ls`, `sed`, `grep`...) for the commands of agents on Windows. `src/sandbox/container.rs`
writes it into the data folder as a program of its own and runs it there. Nothing of it is linked into 3AM.

- BusyBox v1.38.0.git-7099-gd8d8bb397, unchanged, from `MinGit-2.56.1.2-busybox-64-bit.zip` of
  <https://github.com/git-for-windows/git/releases/tag/v2.56.1.windows.2>
- Licence: GNU General Public License, version 2 only. The text comes along as `LICENSE-GPL-2.txt`.
- Source: `busybox-w32-d8d8bb397-source.tar.gz`. It lies next to every 3AM for Windows on the page it is downloaded from,
  <https://github.com/mrchaosdev/floor-six/releases>, and costs nothing. Whoever gives 3AM for Windows to others gives them
  that file as well.
- The same source is at <https://github.com/git-for-windows/busybox-w32>, commit `d8d8bb397f1e200ba5a871dc6aa4af819b23f32a`.
  It was built there with `make mingw64_defconfig` and `make`, by the
  [recipe of Git for Windows](https://github.com/git-for-windows/MINGW-packages/blob/23889d59acf2e825df6ad13d12c327b9cf23aa73/mingw-w64-busybox/PKGBUILD).
