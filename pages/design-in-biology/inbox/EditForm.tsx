import { type FormEvent, type ReactNode, useState } from "react";
import { cn } from "@lib/utils";
import type { DesignRow, Writable } from "@lib/designs/db";
import { FORMATS, type Format, type Maker } from "@lib/designs/design";

export type Save = (id: string, body: { fields?: Writable; status?: DesignRow["status"] }) => Promise<DesignRow>;

const INPUT =
  "mt-1 w-full border border-ink-200 bg-transparent px-3 py-2 font-ui text-base text-ink-900 placeholder:text-ink-300 focus:border-ink-900 focus:outline-none sm:text-sm";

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

function read(form: HTMLFormElement): Writable {
  const data = new FormData(form);
  const text = (k: string) => String(data.get(k) ?? "").trim() || null;
  const year = text("year");
  return {
    title: text("title"),
    makers: textToMakers(String(data.get("makers") ?? "")),
    publication: text("publication"),
    issue: text("issue"),
    year: year ? Number(year) : null,
    circa: data.get("circa") === "on",
    format: text("format") as Format | null,
    subject: text("subject"),
    description: text("description"),
    note: text("note"),
    tags: String(data.get("tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean),
    credit: text("credit"),
    source_url: text("source_url"),
    source_text: text("source_text"),
  };
}

export function EditForm({ row, onSave, onRemove, onClose }: { row: DesignRow; onSave: Save; onRemove: (id: string) => Promise<void>; onClose: () => void }) {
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

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fields = read(e.currentTarget);
    const place = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "place";
    run(place ? "On the wall." : "Saved.", () => onSave(row.id, { fields, ...(place ? { status: "wall" } : {}) }));
  };

  return (
    <form onSubmit={submit} className="mt-10 grid gap-x-8 gap-y-6 border-y border-ink-200 py-8 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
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

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 font-ui text-sm sm:col-span-2">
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
      </div>
    </form>
  );
}
