import { useEffect, useState } from "react";
import { Undo2 } from "lucide-react";
import { shelf } from "@/content/shelf";
import type { Director, View } from "@/team/director";
import { STAFF } from "@/team/staff";
import { TEAM_LIMIT, TEAM_NAME, dropTeam, fromTeamHash, sameTeam, saveTeam, savedTeams, takeTeam, teamOf, toTeamLink, type Team } from "@/team/teams";
import { Shelf } from "../Shelf";

/** The teams you kept, and one that came with a link. */
export function KeptTeams({ director, view }: { director: Director; view: View }) {
  const { lang } = view.look;
  const words = shelf(lang);
  const [teams, setTeams] = useState(savedTeams);
  const [sent, setSent] = useState(() => fromTeamHash(location.hash));
  /** Who was here before you took another team. Trying a few kept ones does not push this out. */
  const [before, setBefore] = useState<Team | null>(null);
  useEffect(() => {
    // The page may already be open when the link is pasted into it.
    const look = () => { const team = fromTeamHash(location.hash); if (team) setSent(team); };
    window.addEventListener("hashchange", look);
    return () => window.removeEventListener("hashchange", look);
  }, []);
  const close = () => { setSent(null); if (location.hash.startsWith("#team=")) history.replaceState(history.state, "", location.pathname + location.search); };
  const here = teamOf(view, "-");
  const take = (team: Team) => { if (sameTeam(here, team)) return; setBefore((old) => (old && teams.some((one) => sameTeam(one, here)) ? old : here)); takeTeam(director, team); };
  return (
    <div className="kept-teams mt-4 grid grid-cols-[minmax(0,1fr)] gap-3">
      {sent ? (
        <div role="alert" className="kept-teams-sent border-[3px] border-[var(--ink)] bg-[#ffe7a3] px-4 py-3 text-[#26283a]">
          <p className="font-semibold [overflow-wrap:anywhere]">{sent === "broken" ? words.broken : words.sent(sent.name)}</p>
          {sent === "broken" ? null : <p className="[overflow-wrap:anywhere]">{STAFF.map(({ id }) => sent.names[id]).join(", ")}</p>}
          <div className="kept-teams-buttons mt-2 flex flex-wrap gap-3">
            {sent === "broken" ? null : <button type="button" onClick={() => { take(sent); close(); }} className="f6-key mb-1 min-h-11 px-4">{words.use}</button>}
            <button type="button" onClick={close} className="f6-key plain mb-1 min-h-11 px-4">{words.later}</button>
          </div>
        </div>
      ) : null}
      <Shelf lang={lang} what="team" items={teams.map(({ name }) => name)} now={teams.find((team) => sameTeam(team, here))?.name} most={TEAM_NAME} room={TEAM_LIMIT} suggested={`${here.names.lead} + ${STAFF.length - 1}`}
        link={(name) => toTeamLink(teamOf(view, name))} onKeep={(name) => { const team = teamOf(view, name); const kept = saveTeam(team); setTeams(kept); return kept.some((one) => one.name === team.name && sameTeam(one, team)); }} onPick={(name) => take(teams.find((team) => team.name === name)!)} onDrop={(name) => setTeams(dropTeam(name))} />
      {before && !sameTeam(before, here) ? <button type="button" onClick={() => { takeTeam(director, before); setBefore(null); }} className="flex min-h-11 items-center gap-2 justify-self-start font-semibold underline decoration-2 underline-offset-4 hover:no-underline"><Undo2 aria-hidden size={18} />{words.before}</button> : null}
    </div>
  );
}
