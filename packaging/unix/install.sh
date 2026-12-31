#!/bin/sh
# Puts 3AM where programs of your own account go. No password of an administrator, nothing starts by itself.
#   ./install.sh                  installs it, or brings a new version over the old one
#   ./install.sh --remove         takes the program away. Your jobs and settings stay
#   ./install.sh --remove --all   also takes away jobs, practice copies, the team and the keys that 3AM remembers
set -eu

here=$(cd "$(dirname "$0")" && pwd)
home=${XDG_DATA_HOME:-$HOME/.local/share}/3am
bin=$HOME/.local/bin
entry=${XDG_DATA_HOME:-$HOME/.local/share}/applications/3am.desktop
# All that is ever put into that folder.
files="3am install.sh 3am.svg README.md DOC-TRUOC.md LICENSE.txt LICENSES-PAGE.md LICENSES-SERVER.txt"

say() { printf '%s\n' "$*"; }
stop() { say "$*" >&2; exit 1; }
# Only a link that leads to our own program is ours.
ours() { [ -L "$bin/3am" ] && [ "$(readlink "$bin/3am")" = "$home/3am" ]; }

remove=no all=no
for word in "$@"; do
  case $word in
    --remove) remove=yes ;;
    --all) all=yes ;;
    *) stop "$word is not known. Read the first lines of this file." ;;
  esac
done
[ "$all" = no ] || [ "$remove" = yes ] || stop "--all goes with --remove."

if [ "$remove" = yes ]; then
  [ -x "$home/3am" ] || stop "3AM is not installed in $home."
  # The program knows what it keeps. When some of it does not go, it stays, so that you can try again.
  if [ "$all" = yes ]; then "$home/3am" --leave --yes || stop "3AM is still installed."; fi
  if ours; then rm -f "$bin/3am"; fi
  rm -f "$entry"
  for file in $files; do rm -f "$home/$file"; done
  rmdir "$home" 2>/dev/null || say "Something that is not ours is still in $home."
  say "3AM is gone."
  exit 0
fi

[ -f "$here/3am" ] || stop "The program 3am has to lie next to this file."
[ "$here" != "$home" ] || stop "This one is installed already. Start install.sh of the version that you downloaded."
if [ -e "$bin/3am" ] || [ -L "$bin/3am" ]; then ours || stop "$bin/3am is something else. Move it away first."; fi

mkdir -p "$home" "$bin"
for file in $files; do
  [ -f "$here/$file" ] || continue
  # Beside it and then in its place, so that one that runs goes on undisturbed.
  cp "$here/$file" "$home/$file.new"
  mv -f "$home/$file.new" "$home/$file"
done
chmod 755 "$home/3am" "$home/install.sh"
ln -sf "$home/3am" "$bin/3am"

if [ "$(uname)" = Linux ]; then
  mkdir -p "$(dirname "$entry")"
  # In quotes, and with the four signs marked that mean something in there. A percent sign counts twice.
  quoted=$(printf '%s' "$home/3am" | sed 's/[\\"`$]/\\\\&/g; s/%/%%/g')
  cat > "$entry" <<END
[Desktop Entry]
Type=Application
Name=3AM
Comment=A desk for code and a team of agents
Comment[vi]=Bàn làm việc cho code và một đội agent
Exec="$quoted"
Icon=$home/3am.svg
Terminal=true
Categories=Development;
END
fi

say "3AM is in $home."
case ":$PATH:" in
  *":$bin:"*) say "Start it with: 3am" ;;
  *) say "Start it with: $bin/3am"; say "To only type 3am, add $bin to your PATH." ;;
esac
say "To remove it: $home/install.sh --remove"
