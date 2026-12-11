# EzyHotels.com — Coming Soon

Static "Opening Soon" landing for **ezyhotels.com**, served by GitHub Pages from
the **`gh-pages`** branch of `ezyhotelweb` (the Next.js app stays on `master`).

- `index.html` — the live page: shows the brand banner (`banner.jpg`), centered
  and responsive, linking to WhatsApp. This is what visitors see for now.
- `full.html` — an alternative fully-responsive HTML page (logo, property types,
  customer/owner sections, WhatsApp/email). Swap it in when you want a
  text-based, more mobile-readable page instead of the banner.
- `banner.jpg` — the "Under Construction / Opening Soon" artwork.
- `ezyhotels-logo.png` / `ezyhotels-mark.png` / `favicon.png` — brand assets.
- `CNAME` — custom domain (`ezyhotels.com`) for GitHub Pages.

## Deploy (one-time)
1. This branch (`gh-pages`) is pushed to `ezyhotelweb`.
2. GitHub → repo **Settings → Pages** → Source: **`gh-pages` / root**.
3. Custom domain = `ezyhotels.com` → save → tick **Enforce HTTPS**.
4. GoDaddy DNS → point the domain at GitHub Pages:
   - **A** `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - **CNAME** `www` → `nagasatisharigela.github.io`

To update the page later: edit on `gh-pages`, commit, push — Pages redeploys.
When the Next.js app is ready, host it elsewhere (Vercel/Netlify/Node) and
repoint DNS.

TODO: replace the `#` social links in `full.html` with real profile URLs.
