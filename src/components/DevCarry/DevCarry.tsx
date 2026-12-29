import { useRef } from "react";
import { Download, RotateCcw, Upload } from "lucide-react";
import { useDesk } from "@/dev/desk";
import { usualPanes } from "@/dev/panes";
import { USUAL, fileOf, fromFile, setSettings, settings } from "@/dev/settings";

/** The settings as a file, back from one, and all of them as they were at the start. Jobs you wrote yourself are work and no setting, so they stay. */
export function DevCarry() {
  const { words: { settings: { about: say } }, ask, say: speak } = useDesk();
  const picked = useRef<HTMLInputElement>(null);
  const save = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([fileOf(settings())], { type: "application/json" }));
    link.download = "3am-settings.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const take = async (file: File | undefined) => {
    const found = file && file.size < 100_000 ? fromFile(await file.text()) : null;
    // Whether this browser may show notifications is up to the browser, not to the file.
    if (found) setSettings({ ...found, notify: found.notify && typeof Notification !== "undefined" && Notification.permission === "granted" });
    speak(found ? say.taken : say.notOurs);
  };
  const reset = async () => { if (await ask({ title: say.resetAsk, text: say.resetWhat, answers: [{ id: "no", label: say.no }, { id: "yes", label: say.reset, look: "danger" }] }) === "yes") { setSettings({ ...USUAL, recipes: settings().recipes }); usualPanes(); } };
  return (
    <div className="dev-carry flex flex-wrap gap-2">
      <button type="button" onClick={save} className="soft"><Download size={13} aria-hidden />{say.save}</button>
      <button type="button" onClick={() => picked.current?.click()} className="soft"><Upload size={13} aria-hidden />{say.load}</button>
      <input ref={picked} type="file" accept=".json,application/json" aria-label={say.load} hidden onChange={(event) => { void take(event.target.files?.[0]); event.target.value = ""; }} />
      <button type="button" onClick={() => void reset()} className="soft"><RotateCcw size={13} aria-hidden />{say.reset}</button>
    </div>
  );
}
