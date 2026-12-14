import { useCallback, useEffect, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import { SeoHead } from "@ui/article";
import { PageShell } from "@ui/layout";
import { SITE_URL } from "@lib/links";
import { cn } from "@lib/utils";
import type { DesignRow } from "@lib/designs/db";
import { WALL_PATH } from "@lib/designs/design";
import { EditForm, type Save } from "./EditForm";

const metadata = {
  title: "Design inbox",
  description: "Where pieces wait before they go on the wall.",
  url: `${SITE_URL}${WALL_PATH}/inbox`,
  ogType: "website" as const,
};

const KEY = "design-key";
// No HEIC: leaving it out makes iOS hand over a JPEG, which the server can read.
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/gif";

type Lists = { inbox: DesignRow[]; wall: DesignRow[] };

async function api<T>(key: string, method: string, body?: unknown, query = ""): Promise<T> {
  const res = await fetch(`/api/designs${query}`, {
    method,
    headers: { "x-design-key": key, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({ error: `The server answered ${res.status}.` }));
  if (!res.ok) throw new Error(json.error);
  return json;
}

function Thumb({ row, active, onClick }: { row: DesignRow; active: boolean; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} aria-pressed={active} className={cn("block w-full text-left", active && "outline outline-2 outline-offset-4 outline-ink-900")}>
        <img
          src={`${row.image_base}-${row.image_widths[0]}.webp`}
          alt={row.title ?? "Untitled"}
          loading="lazy"
          className="w-full"
          style={{ background: row.color, aspectRatio: `${row.image_width} / ${row.image_height}` }}
        />
        <span className={cn("mt-1.5 block truncate font-ui text-xs", row.title ? "text-ink-700" : "text-ink-400")}>{row.title ?? "Untitled"}</span>
      </button>
    </li>
  );
}

function Desk({ secret, onWrongKey }: { secret: string; onWrongKey: () => void }) {
  const [lists, setLists] = useState<Lists>();
  const [selected, setSelected] = useState<string>();
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [over, setOver] = useState(false);
  const [link, setLink] = useState("");
  const form = useRef<HTMLDivElement>(null);

  const load = useCallback(
    () =>
      api<Lists>(secret, "GET").then(setLists, (e: Error) => (e.message === "Wrong key." ? onWrongKey() : setError(e.message))),
    [secret, onWrongKey],
  );
  useEffect(() => {
    load();
  }, [load]);

  const add = useCallback(
    async (label: string, task: () => Promise<unknown>) => {
      setPending((p) => [...p, label]);
      setError(undefined);
      try {
        await task();
        await load();
      } catch (e) {
        setError(`${label}: ${(e as Error).message}`);
      } finally {
        setPending((p) => p.filter((_, i) => i !== p.indexOf(label)));
      }
    },
    [load],
  );

  const addFiles = useCallback(
    (files: Iterable<File>) => {
      for (const file of files) {
        if (!file.type.startsWith("image/")) continue;
        add(file.name, async () => {
          const blob = await upload(`designs/originals/${file.name}`, file, {
            access: "public",
            handleUploadUrl: "/api/designs/upload",
            // Not clientPayload: that can be copied into the token sent to Vercel.
            headers: { "x-design-key": secret },
            contentType: file.type,
          });
          await api(secret, "POST", { upload: blob.url });
        });
      }
    },
    [add, secret],
  );

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) addFiles(files);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [addFiles]);

  const save: Save = async (id, body) => {
    const row = await api<DesignRow>(secret, "PATCH", { id, ...body });
    await load();
    return row;
  };
  const remove = async (id: string) => {
    await api(secret, "DELETE", undefined, `?id=${id}`);
    setSelected(undefined);
    await load();
  };

  const pick = (id: string) => {
    setSelected(id);
    requestAnimationFrame(() => form.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };

  const current = lists && [...lists.inbox, ...lists.wall].find((r) => r.id === selected);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node) || setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        addFiles(e.dataTransfer.files);
      }}
    >
      <label
        className={cn(
          "mt-8 flex cursor-pointer flex-col items-center gap-1 border border-dashed px-6 py-12 text-center transition-colors focus-within:border-ink-900",
          over ? "border-ink-900 bg-ink-100" : "border-ink-300 hover:border-ink-500",
        )}
      >
        <input type="file" accept={ACCEPT} multiple className="sr-only" onChange={(e) => {
          addFiles([...(e.target.files ?? [])]);
          e.target.value = "";
        }} />
        <span className="font-title text-xl text-ink-900">Drop images here</span>
        <span className="font-ui text-sm text-ink-500">or paste a screenshot, or tap to choose</span>
      </label>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const url = link.trim();
          setLink("");
          add(url, () => api(secret, "POST", { imageUrl: url }));
        }}
      >
        <input
          type="url"
          required
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="Or a link to an image"
          aria-label="Image link"
          className="min-w-0 flex-1 rounded-full border border-ink-200 bg-transparent px-4 py-2 font-ui text-base text-ink-900 placeholder:text-ink-400 focus:border-ink-500 focus:outline-none sm:text-sm"
        />
        <button className="rounded-full bg-ink-900 px-4 font-ui text-sm text-paper">Add</button>
      </form>

      <div aria-live="polite" className="mt-3 font-ui text-sm">
        {pending.length > 0 && <p className="text-ink-500">Adding {pending.length === 1 ? "1 image" : `${pending.length} images`}…</p>}
        {error && <p className="text-red-700">{error}</p>}
      </div>

      <div ref={form} className="scroll-mt-20">
        {current && <EditForm key={current.id} row={current} onSave={save} onRemove={remove} onClose={() => setSelected(undefined)} />}
      </div>

      {lists &&
        (["inbox", "wall"] as const).map((name) => (
          <section key={name} className="mt-12">
            <h2 className="flex items-baseline gap-x-3 border-b border-ink-200 pb-2 font-title text-xl text-ink-900">
              {name === "inbox" ? "Inbox" : "On the wall"}
              <span className="font-ui text-sm tabular-nums text-ink-500">{lists[name].length}</span>
            </h2>
            {lists[name].length === 0 ? (
              <p className="mt-4 font-ui text-sm text-ink-500">{name === "inbox" ? "Nothing waiting." : "Nothing on the wall yet."}</p>
            ) : (
              <ul className="mt-6 grid grid-cols-3 items-end gap-x-4 gap-y-6 sm:grid-cols-5">
                {lists[name].map((r) => (
                  <Thumb key={r.id} row={r} active={r.id === selected} onClick={() => pick(r.id)} />
                ))}
              </ul>
            )}
          </section>
        ))}
    </div>
  );
}

export default function Inbox() {
  const [secret, setSecret] = useState<string | null>();
  const [draft, setDraft] = useState("");
  const [wrong, setWrong] = useState(false);

  useEffect(() => setSecret(localStorage.getItem(KEY)), []);
  const onWrongKey = useCallback(() => {
    localStorage.removeItem(KEY);
    setSecret(null);
    setWrong(true);
  }, []);

  return (
    <>
      <SeoHead metadata={metadata} />
      <Head>
        <meta name="robots" content="noindex" />
      </Head>
      <PageShell>
        <div className="mx-auto w-full max-w-4xl px-5 pb-24 pt-8 sm:pt-12">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="font-title text-4xl text-ink-900">Inbox</h1>
            <Link href={WALL_PATH} className="font-ui text-sm text-ink-500 hover:text-ink-900">
              See the wall
            </Link>
          </div>
          {secret && <Desk secret={secret} onWrongKey={onWrongKey} />}
          {secret === null && (
            <form
              className="mt-8 max-w-sm"
              onSubmit={(e) => {
                e.preventDefault();
                localStorage.setItem(KEY, draft.trim());
                setWrong(false);
                setSecret(draft.trim());
              }}
            >
              <label className="block font-ui text-sm text-ink-700">
                Key
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="mt-1.5 w-full border border-ink-300 bg-transparent px-3 py-2 font-ui text-base text-ink-900 focus:border-ink-900 focus:outline-none"
                />
              </label>
              {wrong && <p className="mt-2 font-ui text-sm text-red-700">That key didn’t work.</p>}
              <button className="mt-3 rounded-full bg-ink-900 px-4 py-2 font-ui text-sm text-paper">Open the inbox</button>
              <p className="mt-4 font-ui text-sm text-ink-500">The same secret the library connector uses. This browser remembers it.</p>
            </form>
          )}
        </div>
      </PageShell>
    </>
  );
}
