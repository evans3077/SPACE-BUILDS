# Commercial Release Packaging & Asset Ownership Audit

## Creating a Clean Buyer-Facing Archive

Use `.gitattributes` `export-ignore` rules with `git archive` so internal planning documents, chat attachments, local caches, and secrets are automatically excluded:

```bash
git archive --format=zip --prefix=space-builds-v1.0/ HEAD -o space-builds-v1.0.zip
```

### Excluded from Buyer Archive (`.gitattributes`)
- Internal planning/scratch markdown: `plan.md`, `progress.md`, `project_overview.md`, `requirements.md`, `rules.md`, `scope.md`, `backend.md`, `frontend.md`, `design.md`, `categories_and_builds.md`, `MARKETPLACE_IMPLEMENTATION_REPORT.md`
- Internal chat/test attachments: `public/assets/aistudio/`
- Container/IDE metadata & automation caches: `.aistudio/`, `.playwright-cli/`, `bun.lock`

## Third-Party Assets, Fonts & Icons Ownership Review

Review the following before commercial redistribution of v1.0:

| Asset / Dependency | Source / License | Redistribution Status | Action Needed Before v1.0 |
| --- | --- | --- | --- |
| `lucide-react` icons | ISC License | Permissive commercial use | Keep license attribution notice |
| Google Fonts (`Plus Jakarta Sans`, `Manrope`, `JetBrains Mono`) | SIL Open Font License (OFL 1.1) | Loaded from Google Fonts CDN at runtime | Permitted; optionally self-host for strict GDPR/offline stores |
| React, Express, Vite, Tailwind, `pg`, `sharp`, `stripe` | MIT / Apache-2.0 / BSD | Permissive commercial use | Standard dependency notices via `package-lock.json` |
| `public/assets/products/*.webp` (42 sample images) & `src/assets/images/*.webp` (16 hero/studio images) | Bundled sample/AI-generated hardware product imagery | **Requires commercial review** | Verify commercial license/trademark clearance for any depicted third-party hardware logos/brand names, or replace with licensed merchant photography / neutral renders before broad resale |
| `public/assets/aistudio/*` | Internal screenshot/design attachments | **Excluded** via `.gitattributes` | Must NOT ship in buyer package |
| Seed catalog product names/SKUs (`server/seedCatalog.ts`) | Sample demo hardware catalog | Demo/illustrative only | Merchants should replace with their own catalog during Step 4 of the Setup Wizard |
