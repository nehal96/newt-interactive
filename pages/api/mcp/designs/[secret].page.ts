// MCP connector for Design in Biology, at /api/mcp/designs/<LIBRARY_MCP_SECRET>: Claude reads an uploaded piece and fills in its record.
import type { NextApiRequest, NextApiResponse } from "next";
import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { addFromUrl, edit, place, refresh, remove, takeDown } from "@lib/designs/actions";
import { isOwner } from "@lib/designs/auth";
import { type DesignRow, getDesign, inboxDesigns, laterDesigns, wallDesigns } from "@lib/designs/db";
import { type Design, type Facts, WALL_PATH, toDesign, toFacts } from "@lib/designs/design";
import { FIND, addFinds, closeFind, getFind, listFinds } from "@lib/designs/finds";
import { preview } from "@lib/designs/images";
import { FIELDS } from "@lib/designs/schema";
import { NO_FILTERS, buildIndex, search, wordsOf } from "@lib/designs/search";
import { image, serveMcp, text } from "@lib/mcp";

export const config = { api: { bodyParser: false }, maxDuration: 60 };

const INSTRUCTIONS = `Tools for Design in Biology, Nehal's wall of modern design in biology, at newtinteractive.com${WALL_PATH}.

It collects covers, magazine diagrams and art, renderings, posters, book jackets, charts and objects: biology as designed things. Each piece is there because the design is good.

When Nehal asks you to look for images, don't research or download them yet:
1. Find candidates and their largest versions, then offer_finds with links and small thumbnails only. Leave out near-duplicates of one work. Keep it to about 40 at a time.
2. Nehal picks on the Finds page. list_picks returns what was picked.
3. For each pick, work out the record as below, then add_from_url with its find_id. Do nothing for images that weren't picked.

The inbox holds pieces Nehal wants, whether picked or uploaded. A piece with status "later" is one Nehal has set aside to decide on; leave it there. To catalogue one:
1. list_inbox, then view_design to see the piece. Read every word printed on it: masthead, date, issue number, signature, credit.
2. Find the rest by searching the web: who made it and in what role, where it ran, the year. Prefer the publisher, the artist's own site or an archive to a blog or Pinterest.
3. update_design with what you found.
   - A blank field beats a guess. Leave out anything you couldn't confirm, and tell Nehal which ones. Use circa only when a source gives an approximate year.
   - title: the work's own title. For a cover without one, the publication and issue, e.g. "Scientific American, November 1966".
   - makers: roles as the source gives them (illustrator, art director, photographer). The scientist whose work it shows is not a maker.
   - description: what it looks like, in plain words someone might search: composition, colours, technique, style, era. Don't praise it. Only search and screen readers use it; the card shows source_text, so a piece with neither source_text nor a note has no words on it.
   - subject: the biology, by its common name.
   - series: the set it belongs to (an article's illustrations, an artist's project), spelled exactly as on the other pieces in it. Call search_designs for the name first.
   - competition and award: for a piece that placed in one, its name without the year, and the award as the competition words it. The competition's year goes in year.
   - details: facts with no field of their own, as label and value: Technique, Magnification, Medium, Dimensions. list_tags also returns the labels in use; reuse those first.
   - latin: the species and genus names that appear in those fields, as written there, so they show in italics. Keep asterisks and other markup out of the text.
   - tags: 3 to 6, lowercase, for style and technique (ribbon, cutaway, airbrush, isometric, grid, duotone). Call list_tags first and reuse what's there.
   - source_url: the page that confirms the record.
   - source_text: that page's own description, copied word for word, only when it says something worth reading. Never put it in description, which is ours.
   - note: only Nehal's own words about why it was saved. Never write one; ask if you like.
4. Show Nehal what you filled in and what you weren't sure of. Call place_on_wall only once Nehal says so.

add_from_url brings in an image Nehal has linked to. Use the largest version the source offers. Never delete a piece unless Nehal explicitly asks.`;

const fail = (e: unknown) => ({ content: [text((e as Error).message)], isError: true });

const summary = (r: DesignRow) => ({
  id: r.id, status: r.status, title: r.title, makers: r.makers, publication: r.publication, issue: r.issue, series: r.series, competition: r.competition, award: r.award, year: r.year, circa: r.circa,
  format: r.format, subject: r.subject, description: r.description, note: r.note, tags: r.tags, details: r.details, latin: r.latin, credit: r.credit, source_url: r.source_url, source_text: r.source_text,
  size: `${r.image_width}×${r.image_height}`, url: r.slug && `${WALL_PATH}/${r.slug}`,
});

const ID = z.string().describe("The piece's id, or the last part of its URL");

function server(revalidate: (path: string) => Promise<unknown>) {
  return (_origin: string) =>
    createMcpHandler(
      (s) => {
        s.registerTool(
          "list_inbox",
          { title: "List the inbox", description: "Uploaded pieces not yet on the wall, oldest first.", inputSchema: z.object({}), annotations: { readOnlyHint: true } },
          async () => ({ content: [text((await inboxDesigns()).map(summary))] }),
        );

        s.registerTool(
          "view_design",
          { title: "View a piece", description: "The piece's image and its full record.", inputSchema: z.object({ id: ID }), annotations: { readOnlyHint: true } },
          async ({ id }) => {
            const row = await getDesign(id);
            if (!row) return fail(new Error(`No design "${id}".`));
            return { content: [text(summary(row)), image(await preview(row)) as never] };
          },
        );

        s.registerTool(
          "search_designs",
          {
            title: "Search the wall",
            description: "Search pieces on the wall by any words: title, maker, subject, publication, year, colour, or what it looks like.",
            inputSchema: z.object({ query: z.string(), limit: z.number().int().min(1).max(100).default(20) }),
            annotations: { readOnlyHint: true },
          },
          async ({ query, limit }) => {
            const rows = await wallDesigns();
            const bySlug = new Map(rows.map((r) => [r.slug, r]));
            const { designs } = search(buildIndex<Design & Facts>(rows.map(toDesign).map((d) => ({ ...d, ...toFacts(d) })), wordsOf), { ...NO_FILTERS, q: query });
            return { content: [text(designs.slice(0, limit).map((d) => summary(bySlug.get(d.slug)!)))] };
          },
        );

        s.registerTool(
          "list_tags",
          { title: "List tags and detail labels", description: "Every tag and detail label in use, with how many pieces carry it.", inputSchema: z.object({}), annotations: { readOnlyHint: true } },
          async () => {
            const rows = [...(await wallDesigns()), ...(await inboxDesigns()), ...(await laterDesigns())];
            const tally = (names: string[]) => {
              const counts = new Map<string, number>();
              for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
              return Object.fromEntries([...counts].sort((a, b) => b[1] - a[1]));
            };
            return { content: [text({ tags: tally(rows.flatMap((r) => r.tags)), detail_labels: tally(rows.flatMap((r) => r.details.map((d) => d.label))) })] };
          },
        );

        s.registerTool(
          "offer_finds",
          {
            title: "Offer images to pick from",
            description: "Put research results in front of Nehal as thumbnails. Nothing is downloaded. Images offered before are left out.",
            inputSchema: z.object({ batch: z.string().min(1).describe("What was being looked for, e.g. 'Jane Richardson'. Split a big search as 'Jane Richardson: drawings'"), finds: z.array(FIND).min(1).max(60) }),
          },
          async ({ batch, finds }) => {
            const added = await addFinds(batch, finds);
            return { content: [text({ offered: added.length, already_offered_before: finds.length - added.length })] };
          },
        );

        s.registerTool(
          "list_picks",
          {
            title: "List picked images",
            description: "Finds that Nehal picked and that haven't been brought in yet.",
            inputSchema: z.object({}),
            annotations: { readOnlyHint: true },
          },
          async () => ({ content: [text(await listFinds("wanted"))] }),
        );

        s.registerTool(
          "add_from_url",
          {
            title: "Add a piece from a link",
            description: "Bring an image into the inbox from a direct link to the image file, with any details already known. Stores the still only: a pick's motion_url is not kept, and passing find_id takes the pick off the list, so tell Nehal when a pick is animated. `npm run designs -- add` with its motion field stores the moving version.",
            inputSchema: z.object({
              image_url: z.string().url(),
              details: FIELDS.optional(),
              find_id: z.string().optional().describe("The pick this came from, to take it off the list"),
            }),
          },
          async ({ image_url, details, find_id }) => {
            try {
              if (find_id && !(await getFind(find_id))) return fail(new Error(`No find "${find_id}".`));
              const row = await addFromUrl(image_url, details);
              if (find_id) await closeFind(find_id);
              return { content: [text({ added_to_inbox: summary(row) }), image(await preview(row)) as never] };
            } catch (e) {
              return fail(e);
            }
          },
        );

        s.registerTool(
          "update_design",
          {
            title: "Update a piece",
            description: "Fill in or correct a piece's record. Only the fields given change; null clears one.",
            inputSchema: z.object({ id: ID, changes: FIELDS }),
            annotations: { idempotentHint: true },
          },
          async ({ id, changes }) => {
            try {
              const row = await edit(id, changes);
              if (row.status === "wall") await refresh(revalidate, row);
              return { content: [text({ updated: summary(row) })] };
            } catch (e) {
              return fail(e);
            }
          },
        );

        s.registerTool(
          "place_on_wall",
          {
            title: "Put a piece on the wall",
            description: "Publish a piece from the inbox. It needs a title. Only once Nehal has said to.",
            inputSchema: z.object({ id: ID }),
          },
          async ({ id }) => {
            try {
              const row = await place(id);
              await refresh(revalidate, row);
              return { content: [text({ on_the_wall: summary(row) })] };
            } catch (e) {
              return fail(e);
            }
          },
        );

        s.registerTool(
          "take_off_wall",
          { title: "Take a piece off the wall", description: "Move a piece back to the inbox. Nothing is deleted.", inputSchema: z.object({ id: ID }) },
          async ({ id }) => {
            try {
              const row = await takeDown(id);
              await refresh(revalidate, row);
              return { content: [text({ in_the_inbox: summary(row) })] };
            } catch (e) {
              return fail(e);
            }
          },
        );

        s.registerTool(
          "delete_design",
          {
            title: "Delete a piece",
            description: "Delete a piece and its image files for good. Only when Nehal explicitly asks; confirm must be true.",
            inputSchema: z.object({ id: ID, confirm: z.literal(true) }),
            annotations: { destructiveHint: true },
          },
          async ({ id }) => {
            try {
              const row = await remove(id);
              if (row.slug) await refresh(revalidate, row);
              return { content: [text(`Deleted "${row.title ?? row.id}".`)] };
            } catch (e) {
              return fail(e);
            }
          },
        );
      },
      { serverInfo: { name: "design-in-biology", version: "1.0.0" }, instructions: INSTRUCTIONS },
    );
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!isOwner(req.query.secret)) return res.status(404).end();
  return serveMcp(req, res, server((p) => res.revalidate(p)));
}
