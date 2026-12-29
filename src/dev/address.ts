/** What somebody put into the box for a project: a folder of this computer, or the address of a project on the internet. */

/** A whole path. Not one of a shared computer: asking that one for each letter is slow. */
export const isWhole = (text: string) => /^([a-z]:[\\/]|\/(?!\/))/i.test(text);

/** The https address of a project and the name its folder gets, or nothing when it is none. A link to a page inside of a GitHub or GitLab project counts as that project. */
export function projectAt(text: string): { address: string; name: string } | null {
  const wanted = text.trim().replace(/^git clone\s+/, "").replace(/^git@([\w.-]+):/, "https://$1/").replace(/^(?=(www\.)?(github|gitlab|bitbucket)\.[a-z]+\/)/i, "https://");
  if (!/^https:\/\//i.test(wanted) || !URL.canParse(wanted)) return null;
  const url = new URL(wanted);
  let parts = url.pathname.split("/").filter(Boolean);
  if (/(^|\.)github\.com$/.test(url.hostname)) parts = parts.slice(0, 2);
  else if (parts.includes("-")) parts = parts.slice(0, parts.indexOf("-"));
  const name = parts.at(-1)?.replace(/\.git$/, "") ?? "";
  if (parts.length < 2 || !/^[\w][\w.-]*$/.test(name) || name.endsWith(".")) return null;
  // The name and key stay in, so that the server can say no to them.
  return { address: `https://${url.username ? `${url.username}@` : ""}${url.host}/${parts.join("/")}`, name };
}
