# Frontend Design System

Dokumen ini mencatat token, tipografi, warna, dan pola visual frontend JBook.

Terakhir diperbarui: 2026-12

## Authentication

Login, register, forgot-password, and reset-password share `frontend-web/components/auth/AuthLayout.jsx`. Keep their layout and form-control styles there instead of creating page-specific variants.

Theme-dependent authentication colors live in `frontend-web/app/globals.css` as `--auth-*` variables. Update both `:root` and `.dark` values together. The button foreground is controlled separately by `--auth-accent-contrast` so text stays readable in both themes.

Shared form classes are exported from `AuthLayout.jsx`: `authLabelClass`, `authInputClass`, `authButtonClass`, `authIconButtonClass`, and `authLinkClass`. Reuse these exports in authentication pages. Page files should contain form behavior and content, not duplicate visual rules.

## Frontend refresh

Eligible routes receive the `frontend-refresh` scope from `components/common/ClientShell.jsx`. Its semantic tokens (`--ui-surface`, `--ui-border`, `--ui-text`, `--ui-muted`, `--ui-accent`, and status colors) are defined for light and dark themes in `app/globals.css`. Shared primitives include `.ui-card`, `.ui-surface-muted`, `.ui-control`, `.ui-primary-button`, `.ui-page-title`, and `.ui-dashboard-hero`. Prefer these primitives for new or refreshed pages over one-off color values.

Outfit is loaded through `next/font` and self-hosted with the production build. Kaisei Tokumin currently uses the Google Fonts stylesheet because the available Next.js font subset metadata does not provide its Japanese glyph subset; the root layout preconnects to the stylesheet and font host. Keep a Japanese-capable fallback in place if that external font is unavailable.

The Kanji, Bunpo, and Kotoba route trees are intentionally excluded, including their admin pages, so they keep their existing shell and theme styling. Update `lib/frontend-refresh.mjs` and `lib/frontend-refresh.test.mjs` together if this routing boundary changes. Practice pages may use Kanji, Bunpo, or Kotoba content in a workflow; the exclusion applies to those route trees, not shared learning tools.

The refresh scope provides a keyboard skip link, visible focus treatment, native light/dark control color schemes, and reduced-motion support. It is deliberately route-scoped: global defaults must not silently restyle excluded routes.

## Making a change

1. Change semantic colors in matching light and dark `--ui-*` tokens.
2. Reuse shared primitives and keep page-specific layout local only when the workflow genuinely differs.
3. Keep authentication colors in the matching light and dark `--auth-*` tokens and reuse the exported classes in `AuthLayout.jsx`.
4. Run `npm run test:frontend-refresh` and `npx eslint components/common/ClientShell.jsx app/dashboard/layout.jsx app/dashboard/Dashboard.jsx lib/frontend-refresh.mjs lib/frontend-refresh.test.mjs` from `frontend-web`.