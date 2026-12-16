import type { ReactNode } from "react";
import { cn } from "@lib/utils";
import type { DesignRow, Writable } from "@lib/designs/db";
import { type Detail, FORMATS, type Format, type Maker } from "@lib/designs/design";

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
  busy: boolean;
  onSave: (fields: Writable) => void;
};

/** The fields alone: its Save button sits in the bar outside, and reaches it by id. */
export function EditForm({ row, busy, onSave }: Props) {
  return (
    <form
      id="edit-piece"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) onSave(read(e.currentTarget));
      }}
      className="grid content-start gap-4 sm:grid-cols-2"
    >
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
      <Field label="Competition">
        <input name="competition" defaultValue={row.competition ?? ""} placeholder="Without the year" className={INPUT} />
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
      <Field label="Subject" wide>
        <input name="subject" defaultValue={row.subject ?? ""} className={INPUT} />
      </Field>
      <Field label="Tags, separated by commas" wide>
        <input name="tags" defaultValue={row.tags.join(", ")} className={INPUT} />
      </Field>
      <Field label="Other details, one per line" wide>
        <textarea name="details" rows={2} defaultValue={detailsToText(row.details)} placeholder="Technique: Image stacking" className={INPUT} />
      </Field>
      <Field label="Latin names to set in italics, separated by commas" wide>
        <input name="latin" defaultValue={row.latin.join(", ")} placeholder="Xenopus, E. coli" className={INPUT} />
      </Field>
      <Field label="What it looks like, for search only" wide>
        <textarea name="description" rows={4} defaultValue={row.description ?? ""} className={INPUT} />
      </Field>
      <Field label="What the source says, word for word" wide>
        <textarea name="source_text" rows={5} defaultValue={row.source_text ?? ""} className={INPUT} />
      </Field>
      <Field label="Source link">
        <input name="source_url" type="url" defaultValue={row.source_url ?? ""} className={INPUT} />
      </Field>
      <Field label="Credit line">
        <input name="credit" defaultValue={row.credit ?? ""} className={INPUT} />
      </Field>
    </form>
  );
}
