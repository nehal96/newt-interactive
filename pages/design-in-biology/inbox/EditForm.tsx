import { type ReactNode, useState } from "react";
import { FiPlus, FiX } from "react-icons/fi";
import { cn } from "@lib/utils";
import type { DesignRow, Writable } from "@lib/designs/db";
import { type Detail, FORMATS, type Format, type Maker } from "@lib/designs/design";

const INPUT =
  "mt-1 w-full rounded-xl border border-ink-200 bg-paper px-3 py-2 font-ui text-base text-ink-900 transition-colors placeholder:text-ink-300 focus:border-ink-500 focus:outline-none sm:text-sm";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
      <legend className="mb-1 font-title text-base text-ink-900">{title}</legend>
      {children}
    </fieldset>
  );
}

/** One row per maker, name and role, so a comma in either can't split them. */
function Makers({ initial }: { initial: Maker[] }) {
  const [rows, setRows] = useState(() => (initial.length ? initial : [{ name: "" }]).map((m, i) => ({ ...m, id: i })));
  return (
    <div className="sm:col-span-2">
      <p className="font-ui text-sm text-ink-600">Made by</p>
      {rows.map((r) => (
        <div key={r.id} className="mt-1.5 flex items-center gap-2">
          <input name="maker_name" aria-label="Name" defaultValue={r.name} placeholder="Name" className={cn(INPUT, "mt-0 flex-[3]")} />
          <input name="maker_role" aria-label="Role" defaultValue={r.role ?? ""} placeholder="Role" className={cn(INPUT, "mt-0 flex-[2]")} />
          <button
            type="button"
            aria-label={`Remove ${r.name || "this maker"}`}
            onClick={() => setRows((all) => all.filter((x) => x.id !== r.id))}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-400 transition duration-150 ease-out hover:bg-ink-100 hover:text-ink-900 active:scale-95"
          >
            <FiX aria-hidden size={14} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setRows((all) => [...all, { name: "", id: Math.max(-1, ...all.map((x) => x.id)) + 1 }])}
        className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2 py-1 font-ui text-sm text-ink-600 transition duration-150 ease-out hover:bg-ink-100 hover:text-ink-900 active:scale-[.97]"
      >
        <FiPlus aria-hidden size={14} /> Add a maker
      </button>
    </div>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={cn("block font-ui text-sm text-ink-600", wide && "sm:col-span-2")}>
      {label}
      {children}
    </label>
  );
}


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
    makers: data
      .getAll("maker_name")
      .map((n, i) => ({ name: String(n).trim(), role: String(data.getAll("maker_role")[i] ?? "").trim() }))
      .filter((m) => m.name)
      .map((m) => (m.role ? m : { name: m.name })),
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
      className="grid content-start gap-x-4 gap-y-8 sm:grid-cols-2"
    >
      <Group title="What it is">
        <Field label="Title" wide>
          <input name="title" defaultValue={row.title ?? ""} className={INPUT} />
        </Field>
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
        <div>
          <Field label="Year">
            <input name="year" type="number" inputMode="numeric" min={-3000} max={2100} defaultValue={row.year ?? ""} className={INPUT} />
          </Field>
          <label className="mt-2 flex items-center gap-2 font-ui text-sm text-ink-600">
            <input name="circa" type="checkbox" defaultChecked={row.circa} className="accent-ink-900" />
            Approximate
          </label>
        </div>
        <Field label="Subject" wide>
          <input name="subject" defaultValue={row.subject ?? ""} className={INPUT} />
        </Field>
        <Field label="Tags, separated by commas" wide>
          <input name="tags" defaultValue={row.tags.join(", ")} className={INPUT} />
        </Field>
        <Field label="Latin names to set in italics, separated by commas" wide>
          <input name="latin" defaultValue={row.latin.join(", ")} placeholder="Xenopus, E. coli" className={INPUT} />
        </Field>
      </Group>

      <Group title="Who made it">
        <Makers initial={row.makers} />
        <Field label="Credit line" wide>
          <input name="credit" defaultValue={row.credit ?? ""} className={INPUT} />
        </Field>
      </Group>

      <Group title="Where it’s from">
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
        <Field label="Source link" wide>
          <input name="source_url" type="url" defaultValue={row.source_url ?? ""} className={INPUT} />
        </Field>
        <Field label="What the source says, word for word" wide>
          <textarea name="source_text" rows={5} defaultValue={row.source_text ?? ""} className={INPUT} />
        </Field>
        <Field label="Other details, one per line" wide>
          <textarea name="details" rows={2} defaultValue={detailsToText(row.details)} placeholder="Technique: Image stacking" className={INPUT} />
        </Field>
      </Group>

      <Group title="Notes">
        <Field label="Why you saved it" wide>
          <textarea name="note" rows={2} defaultValue={row.note ?? ""} className={INPUT} />
        </Field>
        <Field label="What it looks like, for search only" wide>
          <textarea name="description" rows={4} defaultValue={row.description ?? ""} className={INPUT} />
        </Field>
      </Group>
    </form>
  );
}
