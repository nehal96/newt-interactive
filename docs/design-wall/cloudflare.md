# The design wall's image bucket

Images live in the Cloudflare R2 bucket `newt-images`, served at
`images.newtinteractive.com`. The site stays on Vercel and the database on Neon.
newtinteractive.com's DNS is on Cloudflare; Squarespace is still the registrar.

Keys and secrets go into files and dashboards, never into chat.

## Settings

Five variables, in `.env.development.local` and in Vercel (Production and
Preview):

```
R2_ACCOUNT_ID=…          # the long id in the S3 endpoint URL
R2_ACCESS_KEY_ID=…
R2_SECRET_ACCESS_KEY=…
R2_BUCKET=newt-images
IMAGES_URL=https://images.newtinteractive.com
```

The key is an R2 API token with Object Read & Write on `newt-images` only.

The bucket's CORS policy (R2 → `newt-images` → Settings) must list every origin
the inbox is used from, or its uploads fail:

```json
[
  {
    "AllowedOrigins": ["https://newtinteractive.com", "https://www.newtinteractive.com", "http://localhost:3000", "http://localhost:3120"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]
```

## DNS

The Vercel records (`A @ 76.76.21.21`, `CNAME www cname.vercel-dns.com`) must be
**DNS only**: Cloudflare's proxy in front of Vercel breaks Vercel's
certificates. Mail is Google Workspace (MX, SPF, DKIM); Resend has `send` and
`resend._domainkey`.

DNSSEC is signed by Cloudflare. If its DS record isn't at Squarespace yet, add
the one Cloudflare shows (DNS → Settings).

## Keep in mind

- **Renewal:** if newtinteractive.com lapses, the images stop loading. Keep
  auto-renew on at Squarespace.
- **Cost:** free up to 10 GB, then about $0.0185 per GB a month. Visitors
  loading images cost nothing. `npm run designs -- usage` shows where it stands.
- **Backup:** `npm run designs -- backup` copies every image and the rows to
  this Mac.
