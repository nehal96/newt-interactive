import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { FiLink, FiPlus, FiUpload } from "react-icons/fi";
import { Popover } from "radix-ui";
import { SeoHead } from "@ui/article";
import { SITE_URL } from "@lib/links";
import { cn } from "@lib/utils";
import type { DesignRow } from "@lib/designs/db";
import { WALL_PATH } from "@lib/designs/design";
import type { Decision, Find } from "@lib/designs/finds";
import { FLOAT } from "../Card";
import { Latin } from "../Latin";
import { MovesBadge } from "../Motion";
import { Finds } from "./Finds";
import { Empty, GroupHeading } from "./Heading";
import { Masonry } from "./Masonry";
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
const TOAST_MS = 8000;

type Lists = { finds: Find[]; wanted: Find[]; inbox: DesignRow[]; later: DesignRow[]; wall: DesignRow[] };
export type Toast = { text: string; bad?: boolean; undo?: () => Promise<unknown> };

const TABS = ["finds", "inbox", "later", "wall"] as const;
type Tab = (typeof TABS)[number];
const TAB_NAME: Record<Tab, string> = { finds: "Finds", inbox: "Inbox", later: "Later", wall: "Wall" };
const tabFromHash = () => TABS.find((t) => `#${t}` === window.location.hash);

const DONE: Record<DesignRow["status"], string> = { wall: "Put on the wall", later: "Set aside for later", inbox: "Moved to the inbox" };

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
    <button onClick={onClick} aria-pressed={active} className="group block w-full text-left">
      <span
        className={cn(
          "relative block ring-offset-4 ring-offset-paper transition-shadow duration-150",
          active ? "ring-2 ring-ink-900" : "group-hover:ring-1 group-hover:ring-ink-300",
        )}
      >
        <img
          src={`${row.image_base}-${row.image_widths[0]}.webp`}
          alt={row.title ?? "Untitled"}
          loading="lazy"
          className="block w-full"
          style={{ background: row.color, aspectRatio: `${row.image_width} / ${row.image_height}` }}
        />
        {row.motion_url && <MovesBadge className="absolute right-1.5 top-1.5" />}
      </span>
      <span className={cn("mt-2 line-clamp-2 font-ui text-[0.8125rem] leading-snug", row.title ? "text-ink-800" : "italic text-ink-400")}>
        <Latin names={row.latin}>{row.title ?? "Untitled"}</Latin>
      </span>
      {(row.year || row.publication) && (
        <span className="mt-0.5 flex gap-x-2 font-ui text-xs text-ink-500">
          {row.year && <span className="shrink-0 tabular-nums">{row.year}</span>}
          {row.publication && <span className="truncate">{row.publication}</span>}
        </span>
      )}
    </button>
  );
}

function Pieces({ rows, selected, onPick }: { rows: DesignRow[]; selected?: string; onPick: (id: string) => void }) {
  return (
    <Masonry
      min={170}
      className="mt-5"
      items={rows.map((r) => ({ key: r.id, ratio: r.image_width / r.image_height, node: <Thumb row={r} active={r.id === selected} onClick={() => onPick(r.id)} /> }))}
    />
  );
}

function AddMenu({ onFiles, onLink }: { onFiles: (files: File[]) => void; onLink: (url: string) => void }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  const file = useRef<HTMLInputElement>(null);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={cn(FLOAT, "pointer-events-auto flex h-11 items-center gap-1.5 rounded-full px-4 font-ui text-sm text-ink-900 transition duration-150 ease-out active:scale-[.97]")}>
        <FiPlus aria-hidden size={16} />
        Add
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[min(22rem,calc(100vw-1.5rem))] rounded-3xl bg-paper p-4 font-ui shadow-[0_0_0_1px_rgba(26,24,37,.06),0_20px_50px_-20px_rgba(26,24,37,.35)] origin-top-right animate-in fade-in zoom-in-[.97] duration-150 ease-out"
        >
          <input
            ref={file}
            type="file"
            accept={ACCEPT}
            multiple
            className="sr-only"
            onChange={(e) => {
              onFiles([...(e.target.files ?? [])]);
              e.target.value = "";
              setOpen(false);
            }}
          />
          <button
            onClick={() => file.current?.click()}
            className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm text-ink-900 transition-colors hover:bg-ink-100"
          >
            <FiUpload aria-hidden size={16} className="text-ink-500" />
            Choose images
          </button>
          <form
            className="mt-1 flex items-center gap-2 rounded-2xl bg-ink-100/70 py-1.5 pl-3 pr-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              const url = link.trim();
              if (!url) return;
              setLink("");
              setOpen(false);
              onLink(url);
            }}
          >
            <FiLink aria-hidden size={16} className="shrink-0 text-ink-500" />
            <input
              type="url"
              required
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="A link to an image"
              aria-label="Image link"
              className="min-w-0 flex-1 bg-transparent text-base text-ink-900 placeholder:text-ink-400 focus:outline-none sm:text-sm"
            />
            <button className="rounded-full bg-ink-900 px-3.5 py-1.5 text-sm text-paper transition duration-150 ease-out active:scale-[.97]">Add</button>
          </form>
          <p className="mt-3 px-3 text-xs leading-relaxed text-ink-500">Or drop images anywhere on the page, or paste a screenshot.</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Bar({ tab, count, onTab, onFiles, onLink }: { tab?: Tab; count?: Record<Tab, number>; onTab: (t: Tab) => void; onFiles: (f: File[]) => void; onLink: (url: string) => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-wrap items-start justify-between gap-2 p-3 md:p-4">
      <header className={cn(FLOAT, "pointer-events-auto flex h-11 items-center gap-2.5 rounded-full px-5")}>
        <Link href="/" aria-label="Newt Interactive" className="font-logo text-xl leading-none text-ink-900">
          newt
        </Link>
        <span aria-hidden className="h-4 w-px bg-ink-200 max-sm:hidden" />
        <Link href={WALL_PATH} className="whitespace-nowrap font-title text-base leading-none text-ink-900 hover:text-ink-600 max-sm:hidden">
          Design in Biology
        </Link>
        <span aria-hidden className="h-4 w-px bg-ink-200" />
        <h1 className="font-ui text-sm leading-none text-ink-500">Inbox</h1>
      </header>
      {count && tab && (
        <>
          <nav aria-label="Stages" className={cn(FLOAT, "pointer-events-auto order-last flex h-11 w-full items-center gap-0.5 rounded-full p-1 md:order-none md:w-auto")}>
            {TABS.map((t) => (
              <button
                key={t}
                aria-current={t === tab ? "page" : undefined}
                onClick={() => onTab(t)}
                className={cn(
                  "flex h-9 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 font-ui text-sm sm:gap-1.5 sm:px-3.5 transition duration-150 ease-out active:scale-[.97] md:flex-none",
                  t === tab ? "bg-ink-900 text-paper" : "text-ink-600 hover:bg-ink-100 hover:text-ink-900",
                )}
              >
                {TAB_NAME[t]}
                <span className={cn("text-xs tabular-nums", t === tab ? "text-paper/60" : "text-ink-400")}>{count[t]}</span>
              </button>
            ))}
          </nav>
          <AddMenu onFiles={onFiles} onLink={onLink} />
        </>
      )}
    </div>
  );
}

function Toasts({ pending, toast, onUndo, raised }: { pending: number; toast?: Toast; onUndo: () => void; raised: boolean }) {
  if (!pending && !toast) return null;
  return (
    <div aria-live="polite" className={cn("pointer-events-none fixed inset-x-0 z-40 flex flex-col items-center gap-2 px-3 transition-[bottom] duration-200", raised ? "bottom-24" : "bottom-6")}>
      {pending > 0 && (
        <p className={cn(FLOAT, "rounded-full px-4 py-2 font-ui text-sm text-ink-700 animate-in fade-in slide-in-from-bottom-2 duration-200")}>
          Adding {pending === 1 ? "1 image" : `${pending} images`}…
        </p>
      )}
      {toast && (
        <p
          key={toast.text}
          role="status"
          className={cn(
            FLOAT,
            "pointer-events-auto flex items-center gap-1 rounded-full py-1.5 pl-4 pr-1.5 font-ui text-sm animate-in fade-in slide-in-from-bottom-2 duration-200",
            toast.bad ? "text-red-700" : "text-ink-800",
            !toast.undo && "pr-4",
          )}
        >
          {toast.text}
          {toast.undo && (
            <button onClick={onUndo} className="ml-2 rounded-full px-3 py-1 font-medium text-ink-900 transition duration-150 ease-out hover:bg-ink-100 active:scale-[.97]">
              Undo
            </button>
          )}
        </p>
      )}
    </div>
  );
}

function Desk({ secret, onWrongKey }: { secret: string; onWrongKey: () => void }) {
  const [lists, setLists] = useState<Lists>();
  const [tab, setTab] = useState<Tab>();
  const [selected, setSelected] = useState<string>();
  const [pending, setPending] = useState<string[]>([]);
  const [toast, setToast] = useState<Toast>();
  const [over, setOver] = useState(false);
  const form = useRef<HTMLDivElement>(null);

  const load = useCallback(
    () => api<Lists>(secret, "GET").then(setLists, (e: Error) => (e.message === "Wrong key." ? onWrongKey() : setToast({ text: e.message, bad: true }))),
    [secret, onWrongKey],
  );
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(undefined), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  // Opens on whichever needs you: something to approve, else something to pick.
  useEffect(() => {
    if (lists && !tab) setTab(tabFromHash() ?? (lists.inbox.length || lists.wanted.length || !lists.finds.length ? "inbox" : "finds"));
  }, [lists, tab]);
  const go = (t: Tab) => {
    setTab(t);
    setSelected(undefined);
    history.replaceState(null, "", `#${t}`);
    window.scrollTo({ top: 0 });
  };

  const add = useCallback(
    async (label: string, task: () => Promise<unknown>) => {
      setPending((p) => [...p, label]);
      try {
        await task();
        await load();
      } catch (e) {
        setToast({ text: `${label}: ${(e as Error).message}`, bad: true });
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
        setTab("inbox");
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
  const addLink = useCallback(
    (url: string) => {
      setTab("inbox");
      add(url, () => api(secret, "POST", { imageUrl: url }));
    },
    [add, secret],
  );

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if ((e.target as Element).matches?.("input, textarea")) return;
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) addFiles(files);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [addFiles]);

  // Each piece gets a fresh form, so focus has to be handed to the same button in the new one.
  const settle = (button: string) =>
    requestAnimationFrame(() => {
      if (document.activeElement?.matches("input, textarea, select")) return;
      form.current?.scrollIntoView({ block: "start" });
      document.querySelector<HTMLElement>(`[data-review-bar] [value=${button}]`)?.focus({ preventScroll: true });
    });

  const save: Save = async (id, body) => {
    // Deciding on a piece takes it out of its list, so the next one there takes its place.
    const from = [lists.inbox, lists.later].find((list) => list.some((r) => r.id === id));
    const was = [...lists.inbox, ...lists.later, ...lists.wall].find((r) => r.id === id)?.status;
    const next = from && nextToDecide(from, id);
    const row = await api<DesignRow>(secret, "PATCH", { id, ...body });
    if (body.status && from) {
      setSelected((now) => (now === id ? next : now));
      if (next) settle(body.status === "wall" ? "place" : "aside");
    }
    if (body.status && was) {
      setToast({
        text: `${DONE[body.status]}: ${row.title ?? "Untitled"}`,
        undo: async () => {
          await api(secret, "PATCH", { id, status: was });
          setSelected(id);
          await load();
        },
      });
    } else setToast({ text: "Saved" });
    await load();
    return row;
  };
  const remove = async (id: string) => {
    await api(secret, "DELETE", undefined, `?id=${id}`);
    setSelected(undefined);
    setToast({ text: "Deleted" });
    await load();
  };

  const decide = async (ids: string[], decision: Decision) => {
    await api(secret, "PATCH", { ids, decision }, "/finds").catch((e: Error) => setToast({ text: e.message, bad: true }));
    await load();
  };

  const pick = (id: string) => {
    setSelected(id);
    requestAnimationFrame(() => form.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  const undo = () => {
    const u = toast?.undo;
    setToast(undefined);
    u?.().catch((e: Error) => setToast({ text: e.message, bad: true }));
  };

  const count: Record<Tab, number> | undefined = lists && { finds: lists.finds.length, inbox: lists.inbox.length + lists.wanted.length, later: lists.later.length, wall: lists.wall.length };
  const bar = <Bar tab={tab} count={count} onTab={go} onFiles={addFiles} onLink={addLink} />;

  if (!lists || !tab) return bar;

  const current = [...lists.inbox, ...lists.later, ...lists.wall].find((r) => r.id === selected);
  const ready = lists.inbox.filter(isReady);
  const waiting = lists.inbox.filter((r) => !isReady(r));
  const shown = tab === "wall" ? lists.wall : tab === "later" ? lists.later : [...ready, ...waiting];
  const at = shown.findIndex((r) => r.id === selected);
  const move = (step: 1 | -1, button: string) => {
    setSelected(shown[(at + step + shown.length) % shown.length].id);
    settle(button);
  };

  return (
    <div
      className="min-h-svh"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node) || setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setOver(false);
        addFiles(e.dataTransfer.files);
      }}
    >
      {bar}

      {over && (
        <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-[2rem] border-2 border-dashed border-ink-400 bg-paper/80 backdrop-blur-sm animate-in fade-in duration-150">
          <p className="font-title text-3xl text-ink-900">Drop to add to the inbox</p>
        </div>
      )}

      <main className="mx-auto w-full max-w-[90rem] px-4 pb-32 pt-32 md:px-8 md:pt-24">
        <div ref={form} className="scroll-mt-20 md:scroll-mt-24">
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

        {tab === "finds" && <Finds finds={lists.finds} onDecide={decide} />}

        {tab === "inbox" &&
          (lists.inbox.length + lists.wanted.length === 0 ? (
            <Empty>The inbox is empty. Pick from Finds, or add an image with the button above.</Empty>
          ) : (
            <>
              {ready.length > 0 && (
                <section className="mt-2">
                  <GroupHeading title="Ready for you" count={ready.length} note="Filled in and waiting for a yes" />
                  <Pieces rows={ready} selected={selected} onPick={pick} />
                </section>
              )}
              {waiting.length + lists.wanted.length > 0 && (
                <section className="mt-12">
                  <GroupHeading title="Waiting for info" count={waiting.length + lists.wanted.length} note="Ask Claude to fill these in" />
                  {lists.wanted.length > 0 && (
                    <Masonry
                      min={170}
                      className="mt-5"
                      items={lists.wanted.map((f) => ({
                        key: f.id,
                        ratio: f.width && f.height ? f.width / f.height : 1,
                        node: (
                          <div>
                            <img src={f.thumb_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="block w-full opacity-80" />
                            <span className="mt-2 line-clamp-2 font-ui text-[0.8125rem] leading-snug text-ink-800">{f.title}</span>
                            <span className="mt-0.5 flex items-center gap-3 font-ui text-xs text-ink-500">
                              Picked, not fetched yet
                              <button onClick={() => decide([f.id], "new")} className="text-ink-600 underline decoration-ink-300 underline-offset-2 hover:text-ink-900">
                                Put back
                              </button>
                            </span>
                          </div>
                        ),
                      }))}
                    />
                  )}
                  {waiting.length > 0 && <Pieces rows={waiting} selected={selected} onPick={pick} />}
                </section>
              )}
            </>
          ))}

        {tab === "later" &&
          (lists.later.length === 0 ? (
            <Empty>Nothing set aside. “Decide later” on a piece in the inbox parks it here.</Empty>
          ) : (
            <section className="mt-2">
              <GroupHeading title="Set aside" count={lists.later.length} note="Parked on purpose" />
              <Pieces rows={lists.later} selected={selected} onPick={pick} />
            </section>
          ))}

        {tab === "wall" &&
          (lists.wall.length === 0 ? (
            <Empty>Nothing on the wall yet.</Empty>
          ) : (
            <section className="mt-2">
              <GroupHeading title="On the wall" count={lists.wall.length} note={<Link href={WALL_PATH} className="hover:text-ink-900">See the wall ↗</Link>} />
              <Pieces rows={lists.wall} selected={selected} onPick={pick} />
            </section>
          ))}
      </main>

      <Toasts pending={pending.length} toast={toast} onUndo={undo} raised={Boolean(current)} />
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
      {secret && <Desk secret={secret} onWrongKey={onWrongKey} />}
      {secret === null && (
        <main className="grid min-h-svh place-items-center px-4">
          <form
            className={cn(FLOAT, "w-full max-w-sm rounded-3xl p-6 animate-in fade-in zoom-in-[.98] duration-200")}
            onSubmit={(e) => {
              e.preventDefault();
              localStorage.setItem(KEY, draft.trim());
              setWrong(false);
              setSecret(draft.trim());
            }}
          >
            <p className="font-logo text-xl leading-none text-ink-900">newt</p>
            <h1 className="mt-4 font-title text-2xl text-ink-900">Design in Biology inbox</h1>
            <label className="mt-5 block font-ui text-sm text-ink-600">
              Key
              <input
                type="password"
                required
                autoComplete="current-password"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-ink-200 bg-paper px-3.5 py-2.5 font-ui text-base text-ink-900 transition-colors focus:border-ink-500 focus:outline-none"
              />
            </label>
            {wrong && <p className="mt-2 font-ui text-sm text-red-700">That key didn’t work.</p>}
            <button className="mt-4 h-11 w-full rounded-full bg-ink-900 font-ui text-sm text-paper transition duration-150 ease-out active:scale-[.98]">Open the inbox</button>
          </form>
        </main>
      )}
    </>
  );
}
