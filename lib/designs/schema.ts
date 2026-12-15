// What a caller may write to a design. The upload page and the connector both validate against this.
import { z } from "zod";
import { FORMATS } from "./design";

const line = z.string().trim().min(1).nullable();

export const FIELDS = z
  .object({
    title: line.describe("The work's own title, or for a cover the publication and issue"),
    makers: z
      .array(z.object({ name: z.string().trim().min(1), role: z.string().trim().min(1).optional() }))
      .describe("Who made it, with roles: illustrator, art director, photographer, designer"),
    publication: line.describe("Magazine, journal, book or company it appeared in"),
    issue: line.describe("Issue as printed, e.g. 'November 1966' or 'Vol. 215, No. 5'"),
    series: line.describe(
      "The set it belongs to, spelled the same on every piece in it: an article's illustrations, an artist's project, a run of covers. Leave empty for a piece that stands alone.",
    ),
    competition: line.describe("The competition it was entered in, without the year, spelled the same on every piece from it, e.g. 'Nikon Small World'. The year goes in year."),
    award: line.describe("What it won there, as the competition puts it, e.g. '1st Place' or 'Honorable Mention'"),
    year: z.number().int().min(1400).max(2100).nullable(),
    circa: z.boolean().describe("True when the year is approximate"),
    format: z.enum(FORMATS).nullable(),
    subject: line.describe("The biology it shows, e.g. 'Lysozyme' or 'Nerve cell'"),
    description: line.describe("One to three plain sentences on what it looks like: composition, colour, technique, era. Read by search and screen readers, not shown on the card."),
    note: line.describe("Why Nehal saved it, in Nehal's own words"),
    tags: z.array(z.string().trim().toLowerCase().min(1)),
    details: z
      .array(z.object({ label: z.string().trim().min(1), value: z.string().trim().min(1) }))
      .describe("Facts with no field of their own, e.g. Technique, Magnification, Medium, Dimensions. Reuse a label already in use before making a new one."),
    latin: z
      .array(z.string().trim().min(1))
      .describe("Every Latin species or genus name in title, subject, source_text, details, credit or note, exactly as written there, e.g. 'Mycoplasma genitalium', 'Mycoplasma', 'E. coli'. They are set in italics. Leave out 'sp.', and names used as common words, like ginkgo. Never put markup in the text itself."),
    credit: line.describe("Credit line as the source states it"),
    source_url: z.string().url().nullable(),
    source_text: line.describe("The source page's own description of the piece, copied exactly. Needs source_url, which is shown as its credit."),
  })
  .partial();
