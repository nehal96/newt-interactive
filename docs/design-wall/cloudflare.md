# Moving the design wall's images to Cloudflare

Images move from Vercel Blob to a Cloudflare R2 bucket served at
`images.newtinteractive.com`. The site stays on Vercel and the database on Neon;
only the images and the domain's DNS move. Squarespace stays the registrar.

Keys and secrets go into files and dashboards, never into chat.

## Today

### 1. Turn off DNSSEC at Squarespace

Squarespace → Domains → newtinteractive.com → DNS → DNSSEC → turn off.

The .com registry keeps the old security record for 24 hours, so the nameserver
switch waits until tomorrow. Nothing visible changes today.

### 2. Make the bucket

Cloudflare dashboard → R2 Object Storage. It may ask for a card even though the
first 10 GB is free.

- **Create bucket:** name `newt-images`, location Automatic, Standard storage.
- **Settings → CORS policy → Add**, and paste:

```json
[
  {
    "AllowedOrigins": [
      "https://newtinteractive.com",
      "https://www.newtinteractive.com",
      "https://newt-interactive-git-biology-design-wall-nehal96s-projects.vercel.app",
      "http://localhost:3000",
      "http://localhost:3120"
    ],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]
```

This lets the inbox page send a dropped file straight to the bucket.

### 3. Make a key for the site

R2 Object Storage → **Manage API tokens** → Create API token:

- Permissions: **Object Read & Write**
- Specify bucket: **newt-images** only
- No expiry

Cloudflare shows the secret once. Copy these lines into
`.env.development.local` (in this project folder), then add the same five to
Vercel → Settings → Environment Variables, for Production and Preview:

```
R2_ACCOUNT_ID=…          # the long id in the S3 endpoint URL
R2_ACCESS_KEY_ID=…
R2_SECRET_ACCESS_KEY=…
R2_BUCKET=newt-images
IMAGES_URL=https://images.newtinteractive.com
```

Tell Claude when they're in. From then on new pieces go to R2, and Claude can
copy the existing images over before the domain is ready.

## Tomorrow, once DNSSEC is off

Claude checks first that the security record is gone (`dig DS newtinteractive.com`
returns nothing).

### 4. Add the domain to Cloudflare

Cloudflare → Add a domain → `newtinteractive.com` → Free plan. It copies the
existing records. Check the list against this one; Claude will too:

| Type | Name | Value | Proxy |
|---|---|---|---|
| A | `@` | `76.76.21.21` | **DNS only (grey)** |
| CNAME | `www` | `cname.vercel-dns.com` | **DNS only (grey)** |
| MX | `@` | `aspmx.l.google.com`, priority 1 | — |
| MX | `@` | `alt1.aspmx.l.google.com`, priority 5 | — |
| MX | `@` | `alt2.aspmx.l.google.com`, priority 5 | — |
| MX | `@` | `alt3.aspmx.l.google.com`, priority 10 | — |
| MX | `@` | `alt4.aspmx.l.google.com`, priority 10 | — |
| TXT | `@` | `v=spf1 include:_spf.google.com ~all` | — |
| TXT | `@` | `google-site-verification=6jlQ…` | — |
| TXT | `google._domainkey` | `v=DKIM1; k=rsa; p=MIIB…` | — |

The two Vercel records must be **DNS only**. Cloudflare's proxy in front of
Vercel breaks Vercel's certificates.

### 5. Switch nameservers

Cloudflare shows two nameservers. Squarespace → Domains → newtinteractive.com →
DNS → Nameservers → use custom nameservers → paste both. For a few hours old and
new both answer with the same records, so nothing goes down.

### 6. Connect the images domain

When Cloudflare says the domain is active: R2 → `newt-images` → Settings →
Custom Domains → Connect → `images.newtinteractive.com`. Then Claude switches
the wall over and checks it.

### 7. Turn DNSSEC back on

Wait 48 hours after switching nameservers. Until then some DNS services still ask
the old ones, whose unsigned answers fail once the DS record exists.

Cloudflare → newtinteractive.com → DNS → Settings → Enable DNSSEC. It shows a
DS record; Squarespace → DNSSEC → add it.

### Optional: let Claude manage DNS

My Profile → API Tokens → Create token → "Edit zone DNS" template → Zone:
newtinteractive.com only. Add it as `CLOUDFLARE_DNS_TOKEN` in
`.env.development.local`. Claude can then add or check records from chat.

## If something goes wrong

Put the old nameservers back at Squarespace (`ns-cloud-d1` to `d4.googledomains.com`).
Everything returns within a few hours; nothing is lost. Images stay in both
places until the switch is confirmed.

## Keep in mind

- **Renewal:** newtinteractive.com must not lapse, or the images stop loading.
  Keep auto-renew on at Squarespace.
- **Cost:** free up to 10 GB (about 2,700 pieces), then about $0.0185 per GB a
  month. Visitors loading images cost nothing.
