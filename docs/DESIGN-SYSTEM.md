# SK design system

SK's look is its own: a deep "midnight" canvas, a violet-to-cyan signature gradient, an animated AI orb at the centre, and a distinct visual identity for each section. It deliberately avoids the green-on-black, left-sidebar-plus-grid layout of mainstream streaming apps.

## Tokens (`apps/web/src/styles/tokens.css`)

Tokens are layered as **raw palette → semantic tokens → components**. Components use semantic tokens only.

| Group | Examples |
| --- | --- |
| Surfaces | `--sk-bg`, `--sk-bg-deep`, `--sk-surface-1…3`, `--sk-surface-raised`, `--sk-glass` |
| Text | `--sk-text`, `--sk-text-muted`, `--sk-text-subtle` |
| Accent | `--sk-accent`, `--sk-accent-hover`, `--sk-accent-soft`, `--sk-accent-text`, `--sk-on-accent` |
| Status | `--sk-success`, `--sk-warning`, `--sk-danger` |
| Gradients | `--sk-gradient-signature` (violet → indigo → cyan), `--sk-gradient-aurora` |
| Type | `--sk-font-display` (Sora), `--sk-font-body` (Inter), `--sk-font-script` (Indic scripts); sizes `--sk-text-2xs…3xl` (fluid `clamp`) |
| Space and shape | `--sk-space-1…16`, `--sk-radius-xs…xl`, `--sk-radius-pill` |
| Motion | `--sk-duration-fast/base/slow`, `--sk-ease-out/in-out/spring` |
| Layout | `--sk-rail-width`, `--sk-topbar-height`, `--sk-dock-height`, `--sk-tabbar-height`, `--sk-content-max`, `--sk-gutter` |

**Themes**
- Dark is the default.
- `[data-theme='light']` overrides the semantic layer only.
- "Match device" follows `prefers-color-scheme`.

**Motion**
- `prefers-reduced-motion`, or the in-app "Reduce motion" switch (`[data-motion='reduced']`), shortens all animations and transitions to 1ms.

**Breakpoints:** sm 576 · md 768 · lg 1024 · xl 1280 · xxl 1440.

## Layout

| Width | Navigation | Player |
| --- | --- | --- |
| < 768px | Bottom tab bar (Home, Search, SK AI, Explore, Library) | Mini player above the tab bar |
| 768–1023px | Top bar with search | Full dock |
| 1024–1279px | Compact 88px icon rail | Full dock |
| ≥ 1280px | 240px rail with labels | Full dock |

## Naming

- Classes are BEM with an `sk-` prefix: `.sk-block__element--modifier`.
- State classes are `is-*` (`is-active`, `is-selected`, `is-on`, `is-invalid`).
- Bootstrap 5 is limited to reboot and utilities (for example `visually-hidden`). SK's own CSS provides every component.

## Section identities (Home)

Each section sets a `tone` that colours its eyebrow, and several have their own component:
- Continue Listening uses resume cards.
- Trending is a numbered two-column chart.
- Decades use era-specific tiles: sepia 50s, golden 60s, retro-striped 70s, neon 80s, cassette 90s, chrome 2000s, gradient 2010s and aurora 2020s.
- Languages show tiles with large native script.
- Moods use hue-glow tiles.
- Genres use rotating hue bands.
- Hidden Gems use dashed "discovery" cards.

## Components (`apps/web/src/components`)

| Area | Components |
| --- | --- |
| `ui/` | `Button`, `IconButton`, `Modal` (dialog, sheet, drawer, immersive; focus trap), `Carousel` (native scroll-snap), `Section`, `Menu` (menu-button pattern), `Chip`, `Switch` (`role="switch"`), `Tabs`/`TabPanel` (ARIA tabs), `EmptyState`, `DemoNotice`, `DemoBadge`, `Avatar`, `PageLoader`, `Toasts` |
| `media/` | `TrackList`, `TrackMenu`, `MediaCard`, `ArtistCard`, `MovieCard`, `CardPlayButton`, `ArtistLinks`, mood, language, decade and genre tiles |
| `artwork/` | `Artwork`, `ArtistPortrait`, `MoviePoster`: original generated art from a seed |
| `player/` | `PlayerDock`, `FullscreenPlayer`, `QueueDrawer`, `TransportControls`, `ProgressBar`, `VolumeControl` |
| `assistant/` | `AssistantOrb`, `AssistantConsole`, `AssistantSheet` |
| `layout/` | `AppShell`, `NavRail`, `TopBar`, `MobileTabBar` |

**Icons** are Lucide throughout. Emoji are never used as primary icons.

## Accessibility rules

- Every icon-only button has `aria-label` and a tooltip `title`.
- Focus is always visible through `--sk-focus-ring`.
- A skip link is the first tab stop. `main` is focusable.
- Dialogs trap focus, close on Escape and return focus to their trigger.
- The search box uses the ARIA combobox and listbox pattern.
- **Keyboard shortcuts:**
  - Space: play/pause
  - Shift+←/→: previous/next
  - M: mute
  - /: search
  - All are ignored while typing.
- Primary controls are 40px or larger. Compact secondary icon buttons (in track rows, the queue and the dock) are 32px. Enlarging those to 44px on touch devices is listed as follow-up work.
- Text contrast follows WCAG AA on both themes. This was reviewed by eye on the token pairs and not tool-audited; see the testing report.
