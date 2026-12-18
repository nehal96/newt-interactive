# Design in Biology commands

```bash
npm run designs -- <command>
```

They read `.env.development.local` for the database and the R2 bucket (see
`docs/design-wall/cloudflare.md`). Downloads go to `tmp/designs/`, which git
ignores.

| Command | What it does |
|---|---|
| `read <url> [folder]` | An article's text, credits and every image in page order, each at the largest size the site has, plus `sheet.jpg` to look at. Videos are listed for `frames`. |
| `frames <video> [count] [folder]` | Stills spread through a video or animation, plus a contact sheet. |
| `add <batch.json> [--dry]` | Stores pieces in the bucket and adds them to the inbox. Skips titles already in the inbox or on the wall. `--dry` only checks the file. |
| `videos [--again]` | Makes the small MP4 the wall plays for every animated piece that lacks one (`add` does it too). Needs ffmpeg. |
| `usage` | Bucket size, what's left of the free 10 GB, and how many pieces that is. |
| `backup [folder]` | Copies every image to `~/Documents/Newt/Design wall backup` and saves the database rows beside them. Only adds; safe to run any time. |
| `migrate [--switch \| --clean]` | One-off move of pieces stored before R2: copy and verify, then `--switch` the database, then `--clean` the Vercel copies. |

## A batch file

An array of pieces. `file` is relative to the batch file; `url` fetches instead.
The other fields are `lib/designs/schema.ts`.

```json
[
  {
    "file": "last-resort/06.jpg",
    "title": "Last Resort, Cover Image",
    "makers": [{ "name": "Maggie Chiang", "role": "illustrator" }],
    "publication": "Grow by Ginkgo",
    "issue": "The Nature Issue",
    "year": 2020,
    "format": "illustration",
    "subject": "Crown-of-thorns starfish",
    "tags": ["painterly", "underwater"],
    "credit": "Illustration by Maggie Chiang for Grow by Ginkgo",
    "source_url": "https://www.growbyginkgo.com/2020/06/23/last-resort/",
    "source_text": "Can biotech interventions prevent the mass extinction of coral reefs?",
    "description": "What it looks like, for search only."
  }
]
```

For an animated piece, add `motion`: the MP4, WebM or GIF, as a file or a link.
It is stored beside the still, untouched, and `add` makes a small H.264 copy
(`video_url`) that the wall plays once when the piece is opened.

A piece from a competition also takes `competition` (no year) and `award`. Facts
with no field of their own go in `details`:
`[{ "label": "Technique", "value": "Image stacking" }]`. Reuse labels already in use. List every species or genus name the text uses in
`latin` (`["Xenopus", "E. coli"]`): those are set in italics, so the text stays plain.

`source_text` is shown on the card and must be the source's own words;
`description` is what it looks like and is only searched.
