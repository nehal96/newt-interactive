import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { cn } from "@lib/utils";
import type { DesignRow, Writable } from "@lib/designs/db";
import { type Detail, FORMATS, type Format, type Maker } from "@lib/designs/design";

export type Save = (id: string, body: { fields?: Writable; status?: DesignRow["status"] }) => Promise<DesignRow>;

const INPUT =
  "mt-1 w-full border border-ink-200 bg-transparent px-3 py-2 font-ui text-base text-ink-900 placeholder:text-ink-300 focus:border-ink-900 focus:outline-none sm:text-sm";

const STEP = "rounded-full border border-ink-300 p-2 text-ink-900 transition-transform active:scale-[0.97] disabled:opacity-50";

function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={cn("block font-ui text-sm text-ink-600", wide && "sm:col-span-2")}>
      {label}
      {children}
    </label>
  );
}

// One maker per line, "Name, role".
const makersToText = (makers: Maker[]) => makers.map((m) => [m.name, m.role].filter(Boolean).join(", ")).join("\n");
const textToMakers = (text: string): Maker[] =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [name, ...role] = l.split(",");
      return { name: name.trim(), ...(role.length ? { role: role.join(",").trim() } : {}) };
    });

// One detail per line, "Label: value".
const detailsToText = (details: Detail[]) => details.map((d) => `${d.label}: ${d.value}`).join("\n");
const textToDetails = (text: string): Detail[] =>
  text
    .split("\n")
    .map((l) => {
      const at = l.indexOf(":");
      return { label: l.slice(0, Math.max(at, 0)).trim(), value: l.slice(at + 1).trim() };
    })
    .filter((d) => d.label || d.value);

function read(form: HTMLFormElement): Writable {
  const data = new FormData(form);
  const text = (k: string) => String(data.get(k) ?? "").trim() || null;
  const year = text("year");
  return {
    title: text("title"),
    makers: textToMakers(String(data.get("makers") ?? "")),
    publication: text("publication"),
    issue: text("issue"),
    series: text("series"),
    competition: text("competition"),
    award: text("award"),
    year: year ? Number(year) : null,
    circa: data.get("circa") === "on",
    format: text("format") as Format | null,
    subject: text("subject"),
    description: text("description"),
    note: text("note"),
    tags: String(data.get("tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean),
    details: textToDetails(String(data.get("details") ?? "")),
    latin: String(data.get("latin") ?? "").split(",").map((t) => t.trim()).filter(Boolean),
    credit: text("credit"),
    source_url: text("source_url"),
    source_text: text("source_text"),
  };
}

type Props = {
  row: DesignRow;
  onSave: Save;
  onRemove: (id: string) => Promise<void>;
  onClose: () => void;
  /** Where the piece sits in the list below, when it is in it. */
  position?: { at: number; of: number };
  /** `button` is the value of the one to focus on the piece moved to. */
  onMove: (step: 1 | -1, button: string) => void;
};

export function EditForm({ row, onSave, onRemove, onClose, position, onMove }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const untouched = useRef<string>();
  const [message, setMessage] = useState<{ text: string; bad?: boolean }>();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const onWall = row.status === "wall";

  const run = async (done: string, task: () => Promise<unknown>) => {
    setBusy(true);
    setMessage(undefined);
    try {
      await task();
      setMessage({ text: done });
    } catch (e) {
      setMessage({ text: (e as Error).message, bad: true });
    }
    setBusy(false);
  };

  useEffect(() => {
    untouched.current = JSON.stringify(read(form.current));
  }, []);

  // Moving on saves whatever was typed; if that fails, the piece stays open with the reason.
  const move = async (step: 1 | -1, button: string) => {
    if (busy || !position || position.of < 2) return;
    const fields = read(form.current);
    if (JSON.stringify(fields) === untouched.current) return onMove(step, button);
    if (!form.current.reportValidity()) return;
    await run("Saved.", async () => {
      await onSave(row.id, { fields });
      onMove(step, button);
    });
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if ((e.target as Element).matches?.("input, textarea, select")) return;
      e.preventDefault();
      move(e.key === "ArrowRight" ? 1 : -1, "place");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fields = read(e.currentTarget);
    const place = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "place";
    run(place ? "On the wall." : "Saved.", async () => {
      await onSave(row.id, { fields, ...(place ? { status: "wall" } : {}) });
      untouched.current = JSON.stringify(fields);
    });
  };

  return (
    <form ref={form} onSubmit={submit} className="mt-10 border-y border-ink-200 pt-8">
      <div className="grid gap-x-8 gap-y-6 pb-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <a href={row.original_url} target="_blank" rel="noreferrer" className="self-start">
          <img
            src={`${row.image_base}-${row.image_widths[Math.min(1, row.image_widths.length - 1)]}.webp`}
            alt={row.title ?? "Untitled"}
            className="w-full"
            style={{ background: row.color, aspectRatio: `${row.image_width} / ${row.image_height}` }}
          />
        </a>
        <div className="grid content-start gap-4 sm:grid-cols-2">
          <Field label="Title" wide>
            <input name="title" defaultValue={row.title ?? ""} className={INPUT} />
          </Field>
          <Field label="Why you saved it" wide>
            <textarea name="note" rows={2} defaultValue={row.note ?? ""} className={INPUT} />
          </Field>
          <Field label="Made by, one per line" wide>
            <textarea name="makers" rows={2} defaultValue={makersToText(row.makers)} placeholder="Name, role" className={INPUT} />
          </Field>
          <Field label="Publication">
            <input name="publication" defaultValue={row.publication ?? ""} className={INPUT} />
          </Field>
          <Field label="Issue">
            <input name="issue" defaultValue={row.issue ?? ""} className={INPUT} />
          </Field>
          <Field label="Series, the same on every piece in it" wide>
            <input name="series" defaultValue={row.series ?? ""} className={INPUT} />
          </Field>
          <Field label="Competition, without the year">
            <input name="competition" defaultValue={row.competition ?? ""} className={INPUT} />
          </Field>
          <Field label="Award">
            <input name="award" defaultValue={row.award ?? ""} className={INPUT} />
          </Field>
          <div>
            <Field label="Year">
              <input name="year" type="number" min={1400} max={2100} defaultValue={row.year ?? ""} className={INPUT} />
            </Field>
            <label className="mt-2 flex items-center gap-2 font-ui text-sm text-ink-600">
              <input name="circa" type="checkbox" defaultChecked={row.circa} className="accent-ink-900" />
              Approximate
            </label>
          </div>
          <Field label="Format">
            <select name="format" defaultValue={row.format ?? ""} className={INPUT}>
              <option value="">Not set</option>
              {FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f[0].toUpperCase() + f.slice(1)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Subject">
            <input name="subject" defaultValue={row.subject ?? ""} className={INPUT} />
          </Field>
          <Field label="Tags, separated by commas">
            <input name="tags" defaultValue={row.tags.join(", ")} className={INPUT} />
          </Field>
          <Field label="Other details, one per line" wide>
            <textarea name="details" rows={2} defaultValue={detailsToText(row.details)} placeholder="Technique: Image stacking" className={INPUT} />
          </Field>
          <Field label="Latin names to set in italics, separated by commas" wide>
            <input name="latin" defaultValue={row.latin.join(", ")} placeholder="Xenopus, E. coli" className={INPUT} />
          </Field>
          <Field label="What it looks like, for search only" wide>
            <textarea name="description" rows={3} defaultValue={row.description ?? ""} className={INPUT} />
          </Field>
          <Field label="What the source says, word for word" wide>
            <textarea name="source_text" rows={3} defaultValue={row.source_text ?? ""} className={INPUT} />
          </Field>
          <Field label="Source link">
            <input name="source_url" type="url" defaultValue={row.source_url ?? ""} className={INPUT} />
          </Field>
          <Field label="Credit line">
            <input name="credit" defaultValue={row.credit ?? ""} className={INPUT} />
          </Field>
        </div>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-x-4 gap-y-3 bg-paper py-4 font-ui text-sm">
        {position && position.of > 1 && (
          <div className="flex w-full items-center justify-between gap-x-1 text-ink-600 sm:w-auto">
            <button type="button" value="prev" aria-label="Previous piece" disabled={busy} onClick={() => move(-1, "prev")} className={STEP}>
              <FiChevronLeft size={18} aria-hidden />
            </button>
            <span className="min-w-[4.5rem] text-center tabular-nums">
              {position.at + 1} of {position.of}
            </span>
            <button type="button" value="next" aria-label="Next piece" disabled={busy} onClick={() => move(1, "next")} className={STEP}>
              <FiChevronRight size={18} aria-hidden />
            </button>
          </div>
        )}
        <button value="save" disabled={busy} className={cn("rounded-full px-4 py-2 disabled:opacity-50", onWall ? "bg-ink-900 text-paper" : "border border-ink-300 text-ink-900")}>
          Save
        </button>
        {onWall ? (
          <button type="button" disabled={busy} onClick={() => run("Moved to the inbox.", () => onSave(row.id, { status: "inbox" }))} className="text-ink-600 hover:text-ink-900">
            Take off the wall
          </button>
        ) : (
          <button value="place" disabled={busy} className="rounded-full bg-ink-900 px-4 py-2 text-paper disabled:opacity-50">
            Put on the wall
          </button>
        )}
        <button type="button" onClick={onClose} className="text-ink-600 hover:text-ink-900">
          Close
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => (confirming ? run("Deleted.", () => onRemove(row.id)) : setConfirming(true))}
          onBlur={() => setConfirming(false)}
          className="ml-auto text-red-700 hover:text-red-900"
        >
          {confirming ? "Delete for good?" : "Delete"}
        </button>
        {message && (
          <p role="status" className={cn("w-full", message.bad ? "text-red-700" : "text-ink-600")}>
            {message.text}
          </p>
        )}
      </div>
    </form>
  );
}
