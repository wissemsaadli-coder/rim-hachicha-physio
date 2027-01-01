# Sales website

The public website that presents Physiotherapy to clinics: features, videos, demo, prices and contact, in French (`/`), Arabic (`/ar/`) and English (`/en/`). It is static HTML built by one script with no dependencies, and it shares nothing with the app or its database.

## Change something

| What | Where |
| --- | --- |
| Prices, phone, WhatsApp number, email, demo address | `content/config.json` |
| Texts | `content/fr.json`, `content/ar.json`, `content/en.json` |
| Images and videos | `assets/` |

In `config.json`, `pricing.show: false` replaces the prices with an invitation to get in touch, `pricing.launchOffer: false` removes the launch offer, and `whatsapp: ""` removes WhatsApp. The build stops if a value is not valid.

## See it and test it

```bash
npm ci                 # once, at the root of the repository
cd site
npm run preview        # http://localhost:4300
npm test               # browser, accessibility and security tests
```

`serve.mjs` sends the same security headers as Netlify, read from `netlify.toml`.

## Put it online (Netlify)

1. *Add new project > Import an existing project*, and pick this repository. This is a second project, next to the demo's.
2. Set **Base directory** to `site`. Netlify then reads `site/netlify.toml`; leave the other settings as they are. No variable is needed.
3. Deploy. With your own domain, add it in Netlify and deploy once more, so that the addresses given to search engines are the right ones.

Before the first deploy, decide how the page should mention VAT: it does not say whether the prices include it.

## Security

No server code, form handler, cookie, analytics or outside file. The contact form only prepares a WhatsApp or email message that the visitor sends. The content policy allows the site's own files and nothing else, so an injected script would neither run nor send data out. `tests/security.spec.mjs` attacks the site on each of these points.

The fonts are Plus Jakarta Sans and Readex Pro, under the SIL Open Font License (`assets/fonts/`).
