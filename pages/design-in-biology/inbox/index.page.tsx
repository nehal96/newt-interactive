import { Children, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { SeoHead } from "@ui/article";
import { PageShell } from "@ui/layout";
import { SITE_URL } from "@lib/links";
import { cn } from "@lib/utils";
import type { DesignRow } from "@lib/designs/db";
import { WALL_PATH } from "@lib/designs/design";
import type { Decision, Find } from "@lib/designs/finds";
import { Latin } from "../Latin";
import { MovesBadge } from "../wall/Motion";
import { Finds } from "./Finds";
import { Review, type Save } from "./Review";

const metadata = {
  title: "Design inbox",
  description: "Where pieces wait before they go on the wall.",
  url: `${SITE_URL}${WALL_PATH}/inbox`,
  ogType: "website" as const,
};

const KEY = "design-key";
// No HEIC: leaving it out makes iOS hand over a JPEG, which the server can read.
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/gif";

type Lists = { finds: Find[]; wanted: Find[]; inbox: DesignRow[]; later: DesignRow[]; wall: DesignRow[] };

const TABS = ["finds", "inbox", "later", "wall"] as const;
type Tab = (typeof TABS)[number];
const TAB_NAME: Record<Tab, string> = { finds: "Finds", inbox: "Inbox", later: "Decide later", wall: "Wall" };
const tabFromHash = () => TABS.find((t) => `#${t}` === window.location.hash);

async function api<T>(key: string, method: string, body?: unknown, path = ""): Promise<T> {
  const res = await fetch(`/api/designs${path}`, {
    method,
    headers: { "x-design-key": key, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({ error: `The server answered ${res.status}.` }));
  if (!res.ok) throw new Error(json.error);
  return json;
}

// A description is the last thing filled in, so its absence means nobody has looked the piece up yet.
const isReady = (r: DesignRow) => Boolean(r.title && r.description);

/** The piece to the right in the same group, or the first one after the last. */
function nextToDecide(list: DesignRow[], id: string) {
  const row = list.find((r) => r.id === id);
  const group = list.filter((r) => row && isReady(r) === isReady(row));
  const next = group[(group.findIndex((r) => r.id === id) + 1) % group.length];
  return next?.id === id ? undefined : next?.id;
}

function Thumb({ row, active, onClick }: { row: DesignRow; active: boolean; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} aria-pressed={active} className={cn("block w-full text-left", active && "outline outline-2 outline-offset-4 outline-ink-900")}>
        <span className="relative block">
          <img
            src={`${row.image_base}-${row.image_widths[0]}.webp`}
            alt={row.title ?? "Untitled"}
            loading="lazy"
            className="w-full"
            style={{ background: row.color, aspectRatio: `${row.image_width} / ${row.image_height}` }}
          />
          {row.motion_url && <MovesBadge className="absolute right-1.5 top-1.5" />}
        </span>
        <span className={cn("mt-1.5 block truncate font-ui text-xs", row.title ? "text-ink-700" : "text-ink-400")}><Latin names={row.latin}>{row.title ?? "Untitled"}</Latin></span>
      </button>
    </li>
  );
}

function Group({ title, note, empty, show, children }: { title: string; note?: string; empty?: string; show: boolean; children: ReactNode[] | ReactNode }) {
  if (!show) return null;
  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between gap-4 border-b border-ink-200 pb-2">
        <h2 className="font-title text-xl text-ink-900">{title}</h2>
        {note && <p className="font-ui text-sm text-ink-500">{note}</p>}
      </div>
      {Children.count(children) === 0 ? (
        <p className="mt-4 font-ui text-sm text-ink-500">{empty}</p>
      ) : (
        <ul className="mt-6 grid grid-cols-3 items-end gap-x-4 gap-y-6 sm:grid-cols-5 lg:grid-cols-7">{children}</ul>
      )}
    </section>
  );
}

function Desk({ secret, onWrongKey }: { secret: string; onWrongKey: () => void }) {
  const [lists, setLists] = useState<Lists>();
  const [tab, setTab] = useState<Tab>();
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

  // Opens on whichever needs you: something to approve, else something to pick.
  useEffect(() => {
    if (lists && !tab) setTab(tabFromHash() ?? (lists.inbox.length || lists.wanted.length || !lists.finds.length ? "inbox" : "finds"));
  }, [lists, tab]);
  const go = (t: Tab) => {
    setTab(t);
    setSelected(undefined);
    history.replaceState(null, "", `#${t}`);
  };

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
          const { key, url } = await api<{ key: string; url: string }>(secret, "POST", { name: file.name, type: file.type, size: file.size }, "/upload");
          const put = await fetch(url, { method: "PUT", body: file, headers: { "content-type": file.type } });
          if (!put.ok) throw new Error(`The bucket refused the file (${put.status}).`);
          await api(secret, "POST", { upload: key });
        });
      }
    },
    [add, secret],
  );

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (!files.length) return;
      setTab("inbox");
      addFiles(files);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [addFiles]);

  // Each piece gets a fresh form, so focus has to be handed to the same button in the new one.
  const settle = (button: string) =>
    requestAnimationFrame(() => {
      if (document.activeElement?.matches("input, textarea, select")) return;
      form.current?.scrollIntoView({ block: "start" });
      form.current?.querySelector<HTMLElement>(`[value=${button}]`)?.focus({ preventScroll: true });
    });

  const save: Save = async (id, body) => {
    // Deciding on a piece takes it out of its list, so the next one there takes its place.
    const from = [lists.inbox, lists.later].find((list) => list.some((r) => r.id === id));
    const next = from && nextToDecide(from, id);
    const row = await api<DesignRow>(secret, "PATCH", { id, ...body });
    if (body.status && from) {
      setSelected((now) => (now === id ? next : now));
      if (next) settle(body.status === "wall" ? "place" : "aside");
    }
    await load();
    return row;
  };
  const remove = async (id: string) => {
    await api(secret, "DELETE", undefined, `?id=${id}`);
    setSelected(undefined);
    await load();
  };

  const decide = async (ids: string[], decision: Decision) => {
    setError(undefined);
    await api(secret, "PATCH", { ids, decision }, "/finds").catch((e: Error) => setError(e.message));
    await load();
  };

  const pick = (id: string) => {
    setSelected(id);
    requestAnimationFrame(() => form.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  if (!lists || !tab) return error ? <p className="mt-8 font-ui text-sm text-red-700">{error}</p> : null;

  const current = [...lists.inbox, ...lists.later, ...lists.wall].find((r) => r.id === selected);
  const ready = lists.inbox.filter(isReady);
  const waiting = lists.inbox.filter((r) => !isReady(r));
  const shown = tab === "wall" ? lists.wall : tab === "later" ? lists.later : [...ready, ...waiting];
  const at = shown.findIndex((r) => r.id === selected);
  const move = (step: 1 | -1, button: string) => {
    setSelected(shown[(at + step + shown.length) % shown.length].id);
    settle(button);
  };
  const count: Record<Tab, number> = { finds: lists.finds.length, inbox: lists.inbox.length + lists.wanted.length, later: lists.later.length, wall: lists.wall.length };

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
        setTab("inbox");
        addFiles(e.dataTransfer.files);
      }}
    >
      <nav aria-label="Stages" className="flex flex-wrap items-baseline gap-x-5 gap-y-1 sm:gap-x-6">
        {TABS.map((t) => (
          <button
            key={t}
            aria-current={t === tab ? "page" : undefined}
            onClick={() => go(t)}
            className={cn("flex items-baseline gap-x-1.5 whitespace-nowrap font-title text-2xl transition-colors sm:text-4xl", t === tab ? "text-ink-900" : "text-ink-300 hover:text-ink-600")}
          >
            {TAB_NAME[t]}
            <span className="font-ui text-sm tabular-nums">{count[t]}</span>
          </button>
        ))}
        <Link href={WALL_PATH} className="ml-auto hidden font-ui text-sm text-ink-500 hover:text-ink-900 sm:block">
          See the wall
        </Link>
      </nav>

      {tab === "finds" && <Finds finds={lists.finds} onDecide={decide} />}

      {tab === "inbox" && (
        <>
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

        </>
      )}

      <div aria-live="polite" className="mt-3 font-ui text-sm">
        {pending.length > 0 && <p className="text-ink-500">Adding {pending.length === 1 ? "1 image" : `${pending.length} images`}…</p>}
        {error && <p className="text-red-700">{error}</p>}
      </div>

      <div ref={form} className="-scroll-mt-4 mt-2">
        {current && (
          <Review
            key={current.id}
            row={current}
            next={shown[(at + 1) % shown.length]}
            onSave={save}
            onRemove={remove}
            onClose={() => setSelected(undefined)}
            position={at < 0 ? undefined : { at, of: shown.length }}
            onMove={move}
          />
        )}
      </div>

      {tab === "inbox" && (
        <>
          <Group title="Ready for you" empty="Nothing to approve." show={ready.length > 0 || waiting.length + lists.wanted.length === 0}>
            {ready.map((r) => (
              <Thumb key={r.id} row={r} active={r.id === selected} onClick={() => pick(r.id)} />
            ))}
          </Group>
          <Group title="Waiting for info" note="Ask Claude to fill these in." show={waiting.length + lists.wanted.length > 0}>
            {lists.wanted.map((f) => (
              <li key={f.id}>
                <img src={f.thumb_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full" />
                <span className="mt-1.5 block truncate font-ui text-xs text-ink-700">{f.title}</span>
                <button onClick={() => decide([f.id], "new")} className="font-ui text-xs text-ink-500 hover:text-ink-900">
                  Put back
                </button>
              </li>
            ))}
            {waiting.map((r) => (
              <Thumb key={r.id} row={r} active={r.id === selected} onClick={() => pick(r.id)} />
            ))}
          </Group>
        </>
      )}

      {tab === "later" && (
        <Group title="Set aside" empty="Nothing set aside. Use “Decide later” on a piece in the inbox." show>
          {lists.later.map((r) => (
            <Thumb key={r.id} row={r} active={r.id === selected} onClick={() => pick(r.id)} />
          ))}
        </Group>
      )}

      {tab === "wall" && (
        <Group title="On the wall" empty="Nothing on the wall yet." show>
          {lists.wall.map((r) => (
            <Thumb key={r.id} row={r} active={r.id === selected} onClick={() => pick(r.id)} />
          ))}
        </Group>
      )}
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
        <div className="mx-auto w-full max-w-6xl px-5 pb-24 pt-8 sm:pt-12">
          <h1 className={secret ? "sr-only" : "font-title text-4xl text-ink-900"}>Design inbox</h1>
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
            </form>
          )}
        </div>
      </PageShell>
    </>
  );
}
