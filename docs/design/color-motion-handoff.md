## Handoff Spec: Colour & Colour Motion — Worlex Group (company pages, staff portal, shop)

### Overview
The site was strictly black and white. People found it cold ("like a funeral website").
This spec adds a brand accent palette and gentle colour animation on top of the existing dark/light themes.
It does not change layout, spacing or the logo.

Goals:
- Colour marks **what you can act on** (primary buttons, links, active tabs, badges).
- Colour also marks **what matters** (hero headings, money, live status).
- Surfaces stay neutral, so content (product covers, avatars) is still the most colourful thing on screen.
- Motion is slow and ambient, never blocking. Everything static under `prefers-reduced-motion`.

Files: `public/assets/style.css` (company pages and staff portal, shared), `public/assets/staff.css`, `public/shop.html` (own tokens).

### Design Tokens
New tokens, defined in `style.css :root` (dark) and `html[data-theme="light"]`, and mirrored in `shop.html`.

| Token | Dark | Light | Usage |
|-------|------|-------|-------|
| `--accent` | `#3ee58f` emerald | `#08804a` | Primary buttons, active nav marker, focus ring, links on hover, badges |
| `--accent-2` | `#38bdf8` sky | `#0284c7` | Kicker / eyebrow labels, secondary highlights |
| `--accent-3` | `#a78bfa` violet | `#7c3aed` | Third stop of the brand gradient only |
| `--accent-ink` | `#04150c` | `#ffffff` | Text/icons on `--accent` backgrounds (contrast ≥ 7:1 dark, ≥ 4.5:1 light) |
| `--accent-soft` | accent 14% | accent 12% | Hover fills, selected chips, live pill background |
| `--grad` | `110deg, accent → accent-2 → accent-3 → accent` | same, light values | Gradient text, gradient borders, aurora |
| `--muted` | `#8f98a3` (cool grey) | `#56606b` | Secondary text — was neutral grey, now slightly cool so it sits with the accents |
| `--dim` | `#5d6570` | `#8a929c` | Tertiary text |
| `--glow` | `0 10px 30px -12px` accent 60% | accent 35% | Primary button hover, focused cards |

Existing tokens unchanged: `--bg`, `--panel`, `--line*`, `--text`, `--white`, `--black`, `--err`.
Status `--ok` now aliases `--accent`.

Shop mapping: `--primary → --accent`, `--primary-ink → --accent-ink`, `--primary-hover → accent 85% mixed with white (dark) / black (light)`.

### Typography colour
| Element | Before | After |
|---------|--------|-------|
| Hero h1 `em`, shop hero `em`, homepage greeting name, apply-page brand, team page title | muted grey | animated gradient text (`.grad-text`) |
| `.eyebrow`, `.eyebrow-s`, `.sec-title`, `.sh-kicker`, `.card-k` (mono kickers) | muted | `--accent-2` |
| Body / secondary text | neutral grey | cool grey (`--muted`) |
| Money amounts (wallet balance, revenue `pos`) | text / green | `--accent` |
| Links in body copy (hover) | white | `--accent` |

### Components
| Component | Change |
|-----------|--------|
| `.btn-white` (primary button, company + staff) | bg `--accent`, text `--accent-ink`, border `--accent`. Hover: brightness 1.08 + `--glow`. Active: scale .97 |
| `.act.primary` (homepage shortcut) | Same as primary button. Small text = accent-ink 70% |
| Shop primary (`--primary`) | Inherits via token mapping: "ทั้งหมด" chip, add-to-cart, checkout, tab underline |
| Nav underline (`.nav-links a::after`, shop active tab) | `--grad` instead of currentColor |
| Staff sidebar `.nav-item.active::before` | 3px bar in `--grad` (vertical) |
| `.badge` (staff + company) | bg `--accent`, text `--accent-ink` |
| `.ws-brand em` / shop `.logo-sub` (STAFF / SHOP tag) | bg `--grad` animated, text `--accent-ink` |
| `.live-dot`, `.nav-duty` | `--accent` with accent pulse ring |
| `.theme-toggle:hover` | border `--accent`, icon `--accent` |
| Focus ring (`:focus-visible`) | 2px `--accent`, offset 2px |
| `::selection` | `--accent-soft` bg |
| Hero area (homepage guest hero, shop banner, team header) | `.aurora` layer: 3 blurred radial blobs (accent, accent-2, accent-3) at 18% (dark) / 12% (light) opacity, drifting |
| Shop banner cube art | dots tinted with `--accent` (canvas reads the CSS var) |

### States and Interactions
| Element | State | Behaviour |
|---------|-------|-----------|
| Primary button | Default | accent bg, ink text |
| Primary button | Hover | brightness(1.08), `--glow` shadow, 180ms |
| Primary button | Active | scale .97, 120ms |
| Primary button | Disabled | opacity .45, no glow, not-allowed cursor |
| Primary button | Loading | unchanged (existing spinners inherit `currentColor`) |
| Secondary button | Hover | border `--accent`, text `--text` |
| Link | Hover | colour `--accent` |
| Nav link | Hover / current | gradient underline draws left→right, 250ms |
| Card (`.act`, `.prod`, shop `.card`) | Hover | border colour → accent 45%, lift 3px |
| Input | Focus | border `--accent`, ring accent-soft 3px |

### Animation / Motion
| Element | Trigger | Animation | Duration | Easing |
|---------|---------|-----------|----------|--------|
| `.grad-text` | Always | `background-position` 0% → 200% (gradient slides through the text) | 8s, infinite | linear |
| `.aurora` blobs | Always | translate ±6%, scale 1 ↔ 1.15 | 18s / 22s / 26s, alternate | ease-in-out |
| STAFF / SHOP tag | Always | Same gradient slide as `.grad-text` | 8s | linear |
| Primary button | Hover | glow fade-in | 180ms | ease |
| Live dot | Always | accent ring pulse | 1.8s | ease-out |
| Theme switch | Click | colours cross-fade (existing `theme-anim`) | 250ms | ease |

Reduced motion (`prefers-reduced-motion: reduce`): gradients render static at position 0%, aurora static, no pulse.

### Responsive Behaviour
| Breakpoint | Changes |
|------------|---------|
| Desktop (>1024px) | Full aurora (3 blobs) |
| Tablet (768–1024px) | Same |
| Mobile (<768px) | Aurora reduced to 2 blobs, 70% size. Avoids a muddy look on small screens and saves GPU on low-end phones |

### Edge Cases
- **Light mode contrast**: every accent value was checked for text use against `--bg #f5f5f3`. Emerald `#08804a` = 4.8:1 on the background and 4.9:1 with white text, so it passes AA for text and UI. Body links stay `--text` and turn accent on hover.
- **Gradient text unsupported** (no `background-clip:text`): falls back to solid `--accent` via `@supports`.
- **Danger actions**: keep red (`#b42318`). Accent is never used for destructive buttons.
- **Images**: product covers/avatars stay full colour; no tint overlays.
- **Slow devices**: animations use only `transform`, `opacity` and `background-position`, with no layout work.

### Accessibility Notes
- Focus ring is accent and always visible on keyboard focus (`:focus-visible`). It does not show on mouse click.
- Colour is never the only signal: active nav also has a bar, and badges carry numbers.
- Text on accent uses `--accent-ink` (dark mode 11:1, light mode white on `#08804a` 4.9:1).
- Motion respects `prefers-reduced-motion`.
