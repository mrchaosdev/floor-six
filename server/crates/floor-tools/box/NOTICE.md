# busybox.exe

The shell and the small tools (`ls`, `sed`, `grep`...) for the commands of agents on Windows. `src/sandbox/container.rs`
writes it into the data folder as a program of its own and runs it there. Nothing of it is linked into 3AM.

- BusyBox v1.38.0.git-7099-gd8d8bb397, unchanged, from `MinGit-2.56.1.2-busybox-64-bit.zip` of
  <https://github.com/git-for-windows/git/releases/tag/v2.56.1.windows.2>
- Licence: GNU General Public License, version 2 only: <https://www.gnu.org/licenses/old-licenses/gpl-2.0.txt>
- Source: <https://github.com/git-for-windows/busybox-w32>, commit `d8d8bb397`. Whoever gives this program to others has
  to give them that source as well, or a way to get it.
