# Client Mind: multi-device change orders

**Status: all 22 implemented on 14 Dec 2026** and checked in the browser pane at 375×812 (touch), 844×390, 768×1024, 1024×768, 1280×800, 1440×900, 1920×1080 and 3840×2160. Differences from the text below:

- Data tables become cards below `md` using a shared `.rtable` style in `app.css` (labels from `data-l`), not a second template. Plan history's change tables use a short list instead.
- The Proposal side column sits on the right from 1400px (not 1280). Between `lg` and 1400px its two cards sit side by side under the table.
- Side columns are sticky only when the window is tall enough: Proposal from 1100px high, workflow from 820px.
- Touch sizes use exact 44px, because the app's 15px base makes Tailwind's `min-h-11` 41px.
- Full screen (button and F key) calls the browser's full-screen request; the desktop app's test pane doesn't act on it, so it still needs a check in a normal browser.

Audit of `client-mind-poc.html` (built from `src/`), 12 Dec 2026. Tested in the desktop app's browser pane at 375×812 (mobile emulation with touch), 844×390, 768×1024, 1024×768, 1280×800, 1440×900, 1920×1080 and 3840×2160, on every route in the brief, the four modals, the undo toast, the timeline race and the Delivery chart. Measurements below are CSS pixels unless noted. Base font is `html { font-size: 15px }`, so `text-xs` = 11.25px and `text-sm` = 13.1px.

## 1. Summary

- **Phone (375–430 wide): blocked.** The 225px sidebar is always shown, leaving `main` 150px wide. Every staff page is wider than the screen, so the phone browser zooms out to 0.70 (layout viewport 507–607px), which makes all text and buttons about 30% smaller than their CSS sizes. Present mode is usable but overflows sideways (418px), and its race chart and roadmap shrink to 9–13px-wide tracks.
- **Tablet: works, but cramped.** Portrait: `main` is 528px and the Clients, Proposal, Delivery, History and Open items tables all scroll sideways. On the workflow page the value card sits 3,346px down the page. Landscape (1024) is mostly fine. Proposal and Open items tables still scroll.
- **Laptop: good at 1440. At 1280 there are two faults.** The Proposal workflows table is cut off (Scope column hidden, 796px table in a 648px card), and the sticky Assumptions column is 970px tall in an 800px window, so its bottom 250px can't be seen until the page ends.
- **TV: Present mode is too small and stranded.** At 1920 the slide is a 1080px column (56% of the width), with 11px labels that can't be read from 3 m. At 4K it is 28% of the width. Staff pages at 4K stretch tables to 3,538px and the Delivery chart to 3148×250.
- **Top 3 problems:** (1) no phone layout: the sidebar never collapses (CO-01). (2) Present mode has no phone/touch design and no "big screen" scale (CO-02, CO-03, CO-04). (3) Data tables and input grids have no narrow-screen form and use 13px inputs, which trigger iOS zoom (CO-05, CO-06, CO-07).

Count: 22 change orders. 6 × P1, 10 × P2, 6 × P3.

---

## 2. Change orders

### CO-01: Collapse the sidebar into a drawer below `lg`
- **Priority:** P1
- **Devices affected:** Phone (portrait and landscape), tablet portrait
- **Screens/routes affected:** All staff routes (`#/`, `#/c/<id>/*`, `#/c/<id>/w/<id>`)
- **Problem:** `sidebar()` renders `aside.sticky.top-0.h-screen.w-60.shrink-0` at every width. At 375px the aside is 225px and `main` is 150px. Measured layout widths at the 375 viewport: `#/` 535px, Proposal 507px, Delivery 607px, History 546px, Items 518px, workflow 546px. iOS/Android then zoom out to fit (measured `visualViewport.scale` = 0.70), so a 32px button becomes about 22px on screen. The H1 "Clients" is 85px wide and the Needs-attention text wraps to 1–2 words per line. At 768 portrait the sidebar still takes 225 of 768px (29%).
- **Change:**
  - `shell()`: below `lg` (1024px), don't render the aside in the flex row. Add a menu button (☰, 44×44) at the left of `topbar()` that opens the same `sidebar()` content as an off-canvas drawer: `fixed inset-y-0 left-0 z-40 w-72 max-w-[85vw]` with a `bg-ink/30` scrim. It closes on scrim tap, Esc, or any navigation (`hashchange`). Keep focus inside it while it's open, the same way the modal does.
  - At `lg:` and up, keep today's sticky sidebar (`lg:sticky lg:flex`; `hidden lg:flex` on the inline aside).
  - On client routes below `md`, add a horizontal tab strip under the topbar for Proposal / Delivery / Plan history / Open items (`overflow-x-auto`, pill links, `min-h-11`), so the four main tabs are one tap away without opening the drawer. Workflow links stay in the drawer.
  - `main`: `px-4 sm:px-6 xl:px-10`.
- **Acceptance check:** At 375×812 with touch emulation, `document.documentElement.scrollWidth === innerWidth` (375) and `visualViewport.scale === 1` on every staff route. Every page in the sidebar can be reached in ≤2 taps. At 1024+ the layout is unchanged from today.

### CO-02: Rebuild the Present header and footer for phones and touch
- **Priority:** P1
- **Devices affected:** Phone portrait and landscape, tablet (touch)
- **Screens/routes affected:** `#/present/<id>/<n>`
- **Problem:**
  - At 375px the Present page is 418px wide. The header (logo + "INNOVATION" + 5 slide dots + counter + Exit) doesn't fit: Exit sits at x=377–418, off screen, and "1 / 5" wraps into a vertical stack. The header is 87px tall.
  - The footer shows "Arrow keys move between slides; Esc exits" on touch devices.
  - Slide dots are 15×6px tap targets, Exit is 41×25, Back/Next are 74×32.
  - There's no swipe or tap-to-advance: the code has no touch or pointer handlers, only `keydown`.
  - In landscape phone (844×390), header (61px) + footer (63px) take 124 of 390px, leaving 266px for the slide.
- **Change (`present()` in app.js):**
  - Header: below `sm`, hide the "INNOVATION" wordmark and the dot strip (`hidden sm:flex`). Show only the logo, "2 / 5" and Exit. Use `px-4 sm:px-8 py-3`, and `whitespace-nowrap` on the counter. Give Exit `min-h-11 min-w-11` on coarse pointers.
  - Dots: keep the 6px visual bar, but wrap each in a ≥24×44 hit area (`py-5 px-1` on the `<a>`, bar as an inner span).
  - Footer: replace the hint with `pointer-coarse:hidden`, and add a "Swipe or tap the arrows" variant `pointer-fine:hidden`. Back/Next buttons: `min-h-11 px-5`.
  - Add swipe: `pointerdown`/`pointerup` on the Present root. A horizontal move >50px with less vertical travel goes to the next/previous slide. Ignore it when it starts inside the race chart, a `details` element or a button.
  - Short landscape (`@media (max-height: 500px)`): make the header non-sticky (scrolls away) and shrink the footer to icon buttons (`py-2`), or hide it and show floating 44px ←/→ buttons at the bottom corners.
  - Add `viewport-fit=cover` to the viewport meta in `index.html`. Pad the fixed footer with `pb-[max(1rem,env(safe-area-inset-bottom))]` and the header with `pt-[env(safe-area-inset-top)]`. Pad the sides with `env(safe-area-inset-left/right)` for landscape notches.
- **Acceptance check:** At 375×812, `scrollWidth === 375`, Exit is fully visible, and the counter is on one line. Swiping left/right changes slide. Every Present control is ≥44px tall on touch. At 844×390, ≥320px of slide content is visible below the header.

### CO-03: Make the timeline race chart work on narrow screens
- **Priority:** P1
- **Devices affected:** Phone (portrait), small tablet portrait in Present
- **Screens/routes affected:** `#/c/<id>/w/<id>` (workflows with `flow`: e.g. sharp `qgrk0b8`, `9lfnbl4`; tony `eh1oakk`; janet `unxzq43`), and the matching Present slides
- **Problem:** `race()` uses `grid-cols-[minmax(0,17rem)_minmax(0,1fr)]` on each row. The label column takes its full 17rem (255px) before the bar track gets anything. At 375 in Present, the race box is 268px wide: label column 255px, **bar track 13px**. All bars and dashes collapse into a sliver, and duration labels stack over each other. At 768 in-app the track is 189px. The playhead is positioned with a hard-coded `calc(17rem + (100% - 17rem) * x)` in `runFlow()`, so it would break if the label width changed.
- **Change:**
  - Below `sm`, stack each row: the label (step name + who) on its own line, with the full-width bar track under it (`grid-cols-1 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]`). Put the same template on the ticks row.
  - In `runFlow()`, stop hard-coding `17rem`: read the bar track's `offsetLeft` and `offsetWidth` from the first `.relative.h-[42px]` and position the playhead in pixels. Recompute on resize.
  - Keep duration labels inside the track: if a label would overflow on the right, already flip it to the left (`right` flag). Also flip it when the track is under 200px wide.
  - Optional for phones: a "Today / With AI" segmented toggle that shows one lane at a time, with the stamp ("Records at the kennel 2.2 hours sooner") always visible above.
- **Acceptance check:** At 375px every bar track is ≥300px wide, no duration labels overlap, and "Play the morning" sweeps the playhead exactly over the bars. Same check at 768, 1280 and 1920.

### CO-04: Give Present mode a TV / big-screen scale
- **Priority:** P1
- **Devices affected:** TV 1920×1080 and 3840×2160, projectors, large external monitors
- **Screens/routes affected:** `#/present/<id>/<n>`
- **Problem:**
  - Present `main` is `max-w-6xl` (1080px) at every width. At 1920 it fills 56% of the width. At 3840 it fills 28%, starting at x=1380.
  - Type is fixed in rem: H1 56px. Sub-heads 18.75px. Breakdown labels and notes, gantt months, race step text and the footer hint are 11–13px.
  - From 3 m on a 55" 1080p set, 11px text is about 7mm tall. It can't be read; about 24px is the practical minimum.
  - Slides are scrolling pages, not screens. The workflow slide is 2,191px tall at 1920×1080, so the presenter must scroll in front of the client.
- **Change:**
  - Add a fluid root scale for Present only. Example: put a `.present` class on the root `div` and set `.present { font-size: clamp(15px, 0.55vw + 8px, 28px) }`, then convert the hard-coded `text-[11px]`/`text-[13px]` in `race()`/`gantt()` to `em` units when `dark` is true, so they scale with it. Target at 1920: body ≈ 20px, small labels ≥ 16px, H1 ≈ 72px. At 3840 everything doubles.
  - Widen the container with the screen: `max-w-6xl 2xl:max-w-[min(90vw,110rem)]`. Use `px-[4vw]` above `2xl`.
  - Fit each slide to one screen at ≥1280 wide. At `lg+` make `main` `min-h-[calc(100dvh-header-footer)]` with a two-column composition (headline + key numbers left, chart right). Move long parts ("What we heard", Safeguards, "The numbers behind this") to a second slide, or into a `details` that opens below the fold. Never require scrolling to see the headline number and the chart together.
  - Add a **Fullscreen** button in the Present header (`document.documentElement.requestFullscreen()`, toggled with the `F` key). It hides the browser chrome on TV and laptop.
  - Optional: a `?tv=1` or "Large text" toggle in the header that bumps the scale one step for rooms with distant seating.
- **Acceptance check:** At 1920×1080 no text on a slide is under 16px computed. The summary slide's headline, breakdown and roadmap fit within 1080px of height without scrolling. At 3840×2160 the content spans ≥70% of the width and the type is about 2× the 1920 size. Fullscreen enters and leaves with button and `F`.

### CO-05: Raise all form inputs to 16px on touch to stop iOS zoom
- **Priority:** P1
- **Devices affected:** iPhone, iPad (Safari and every iOS browser)
- **Screens/routes affected:** Every page with inputs. The count of visible inputs/selects under 16px: Proposal 20, Delivery 8, History 6, Items 44, workflow page 58, every modal (6 fields in New client)
- **Problem:** `.field` uses `text-sm` (13.1px), and several inputs add `text-xs` (11.25px), e.g. source-type selects, source inputs and moat cost inputs. iOS Safari zooms the page when a field under 16px gets focus, and doesn't zoom back, which on top of CO-01 makes editing a number on the phone painful.
- **Change:** In `app.css`, `.field`: add `pointer-coarse:text-base` (Tailwind v4 variant), or `@media (pointer: coarse) { .field { font-size: 16px } }`. Remove the per-input `text-xs` overrides on coarse pointers (`pointer-coarse:text-base`), or move those inputs into the full-size style. Keep the 13px desktop look on fine pointers.
- **Acceptance check:** At 375×812 with touch emulation, `[...document.querySelectorAll('input,select,textarea')].every(e => parseFloat(getComputedStyle(e).fontSize) >= 16)`. On a real iPhone, focusing any field does not zoom.

### CO-06: Add a stacked "card" form for data tables below `md`, and fix the 1280 Proposal table
- **Priority:** P1 (phone), P2 (tablet/laptop)
- **Devices affected:** Phone, tablet portrait, 1024 landscape, laptop 1280
- **Screens/routes affected:** `#/` client table; `#/c/<id>/proposal` workflows table; `#/c/<id>/delivery` workflows table; `#/c/<id>/history` versions + diff tables; `#/c/<id>/items`
- **Problem (measured table width vs card width):**
  - Clients: 545 vs 481 at 768.
  - Proposal: 796 vs 481 at 768, 796 vs 737 at 1024, **796 vs 648 at 1280**. At 1280 the Scope column (right edge 1060px) is cut off inside the card. That breaks the owner's "no sideways scroll unless it can't fit" rule on a standard laptop.
  - Delivery: 588 vs 481 at 768.
  - History: 585 vs 481 at 768.
  - Items: 958 vs 481 at 768 and 958 vs 737 at 1024, because the question input is `min-w-72` and the row carries 7 columns, including 3 controls.
  - On phone, every table scrolls inside a card that is itself wider than the screen.
- **Change:**
  - **Proposal workflows table (`proposal()`):** at `xl` with the 19rem aside, drop "Staff hours" into the "Added profit" cell as a second line, and merge "Cost a month" under it (`hidden 2xl:table-cell` for the separate columns). Or move the aside under the table between `xl` and `2xl` (`2xl:grid-cols-[minmax(0,1fr)_19rem]`). Either way the table must fit at 1280 with the aside showing.
  - **Below `md`, render each row as a card** instead of a `<tr>` (one `<li class="card p-4">` per row; same data):
    - Clients: name + health chip on the first line; stage, next step and due on the next lines; results and LBC a month as two small stats. The whole card is tappable (it already uses `data-act="openrow"`).
    - Proposal: title + confidence + moat chip; a 3-up row of Added profit / Hours / Cost; Goes-live and Scope selects full-width underneath.
    - Delivery: title + phase select; "On target" and key metric bar.
    - History versions: "v3 · Dec 11 · You", the reason text, Year-one / Three-year as two numbers, "Restore" button full width. Diff tables: one line per change, "Area · What: ~~was~~ → now".
    - Items: question input full width, answer under it, then a 2-column grid of Workflow / Owner / Due, then the two flag checkboxes and Delete on one row. Remove `min-w-72` below `md`.
  - Implement this as a second template in each function (`<ul class="md:hidden">` and `<table class="hidden md:table">`), or with CSS (`display:block` on `tr/td` plus `data-label` pseudo-labels) if keeping one template matters more.
  - At `md`–`lg`, hide low-value columns: Clients → hide "Results to date" detail line; Items → put Owner and Due on a second line inside the Question cell.
- **Acceptance check:** No `.overflow-x-auto` element has `scrollWidth > clientWidth` at 375, 768, 1024, 1280 or 1440 on these routes (today 1–2 per route fail at ≤1280). At 375 every row's data and controls are visible without sideways scroll.

### CO-07: Make touch targets 44px on coarse pointers
- **Priority:** P2
- **Devices affected:** Phone, tablet, touch laptops
- **Screens/routes affected:** All
- **Problem:** At the phone viewport, 26 of 28 tap targets on `#/` and all 95 on Items are under 44px tall, and the phone's 0.70 zoom shrinks them further. Measured CSS sizes:
  - `.btn` 32px
  - `.btn-sm` 25px (Remove, Add metric, Play the morning, Restore)
  - `.navlink` 34px
  - filter chips 26px
  - sort header buttons 15px tall
  - "Open" links in Needs attention 29×15
  - topbar Stage/Health selects 28px
  - range slider 16px
  - checkboxes 13×13
  - toast "Undo" 34×19
  - Present dots 15×6, Exit 41×25
- **Change (app.css components):**
  - `.btn`: add `pointer-coarse:min-h-11 pointer-coarse:px-4`. `.btn-sm`: `pointer-coarse:min-h-10`. `.navlink`: `pointer-coarse:py-3`. `.chip` used as a button (the filter chips): `pointer-coarse:min-h-10 px-4`. `.field`: `pointer-coarse:min-h-11`.
  - Sort buttons in `th`: make the whole `th` the button, with `py-3` on coarse pointers.
  - Checkboxes: `pointer-coarse:size-5`, and make the whole label row the hit area (most already are labels; the Items "Settled" checkbox is not: wrap it in a label with padding).
  - Range: `pointer-coarse:h-8`, with a custom larger thumb (`::-webkit-slider-thumb` 24px).
  - Needs-attention rows: drop the separate "Open" link on touch, because the row is already tappable (`openrow`). Keep it for keyboard users as a visually hidden focus target, or make it `pointer-coarse:hidden`.
  - Undo in toast: `px-3 py-2 -my-2` so it's ≥44px tall.
- **Acceptance check:** With touch emulation at 375 and 768, every visible `a, button, select, input, summary` has a hit box ≥44px tall (or ≥24px with ≥44px spacing for inline text links), measured with `getBoundingClientRect()`.

### CO-08: Make modals fit short screens and the on-screen keyboard
- **Priority:** P2
- **Devices affected:** Phone landscape, phone portrait with keyboard open, small tablets
- **Screens/routes affected:** New client, Add workflow, Add metric, Save version modals (`modal()` in app.js)
- **Problem:** The modal overlay is `fixed inset-0 flex items-center justify-center p-4` with no max height or scroll. At 844×390 the New client dialog is 435px tall: its top is at −22px (title cut off) and the Create button is below the screen. Nothing can be scrolled. With the iOS keyboard open (about 300px), even portrait phones will hit this on Add metric (324px) and New client.
- **Change:** In `modal()`, make the overlay `overflow-y-auto` and align it to the top on short screens (`items-start sm:items-center`, `py-6`). Give the dialog `max-h-[calc(100dvh-2rem)] flex flex-col`, with the form body `overflow-y-auto` and the footer (`mfoot`) sticky at the bottom of the card. Below `sm`, show the modal as a bottom sheet: `fixed inset-x-0 bottom-0 rounded-t-2xl max-h-[90dvh]`, footer padded by `env(safe-area-inset-bottom)`. Two-column field pairs in New client (`grid-cols-2`) become one column below `sm`.
- **Acceptance check:** At 844×390 and at 375×500 (simulated keyboard), each of the four modals shows its title on open, and its primary button can be reached by scrolling inside the modal, never by scrolling the page behind it.

### CO-09: Show the workflow value card near the top below `xl`
- **Priority:** P2
- **Devices affected:** Phone, tablet, 1024 landscape
- **Screens/routes affected:** `#/c/<id>/w/<id>`
- **Problem:** The value card (added profit, hours, cost, net a year) is in an `aside` that becomes a sticky right column only at `xl` (1280). Below that it drops after the whole story, race chart, steps, safeguards and moat section. At 768 it starts at y=3,346px of a 5,260px page. A staff member checking "what is this worth" on a tablet has to scroll past 3+ screens.
- **Change:** Below `xl`, render a compact horizontal summary strip right under the H1/control panel: Added profit · Hours freed · Cost a month · Net a year (4 stats, `grid-cols-2 sm:grid-cols-4`), with a "Details" link that jumps to the full card. Keep the full card (line items, moat, open items) where it is. At `xl+`, no change.
  - Also put the control panel (`ctl`, 195px tall at 768) into a collapsible "Plan settings" `details` below `md`, open by default only when the workflow isn't scheduled yet.
- **Acceptance check:** At 375 and 768 the four value numbers are visible within the first screen of the workflow page. At 1280+ the page is unchanged.

### CO-10: Fix the Proposal sticky aside overflowing short laptop screens
- **Priority:** P2
- **Devices affected:** Laptop 1280×800, 1366×768, any `xl` window under about 1000px tall
- **Screens/routes affected:** `#/c/<id>/proposal`; also the workflow aside (725px, fine at 800 but marginal at 768)
- **Problem:** The Proposal aside (Assumptions + Before the pitch) is `xl:sticky xl:top-20 xl:self-start` and measures 970px tall. In an 800px window its bottom 250px (most of "Before the pitch") stays off-screen until the main column ends, about 2,200px later.
- **Change:** Add `xl:max-h-[calc(100dvh-6rem)]` to the sticky aside, plus one of these:
  - (a) Preferred, given the owner's no-inner-scrollbar rule: make only the Assumptions card sticky and let "Before the pitch" flow under it, unsticky.
  - (b) Use sticky only when `@media (min-height: 1000px)`, through a custom variant `tall:` in app.css (`@custom-variant tall (@media (min-height: 1000px))`), so it becomes `xl:tall:sticky`.
  - Apply the same rule to the workflow aside.
- **Acceptance check:** At 1280×800 and 1366×768, every part of the aside can be reached by normal page scrolling at any scroll position, with no inner scrollbar.

### CO-11: Reflow the Present stat grids and breakdown for small screens
- **Priority:** P2
- **Devices affected:** Phone, small tablet
- **Screens/routes affected:** Present summary slide, workflow slides, "What it takes" slide. Also the in-app Proposal breakdown.
- **Problem:**
  - The workflow-slide stats use `dl.grid.grid-cols-3` with no breakpoint. At 375 each cell is 74px wide, but "Added profit a year" values need 116px, so they overflow and run into each other.
  - `breakdown()` uses `grid-cols-2 md:grid-cols-5`. The fifth cell, "= Net in year one", has `border-l pl-6`, so on two columns it sits alone on the left with a stray left border and indent. The total, the most important number, looks like a leftover.
  - The H1 is a fixed `text-6xl` (56px). At 375 "$50,000 net in the first year" wraps to 4 lines, 295px tall: a third of the screen before any content.
- **Change:**
  - Workflow-slide stats: `grid-cols-1 sm:grid-cols-3`.
  - `breakdown()`: below `md`, give the Net cell `col-span-2 border-l-0 border-t pt-4 pl-0`, with a larger value (`text-3xl`), so the total spans the full width at the bottom like a sum line. At `md+` keep the current border-left style.
  - Present H1s: `text-4xl sm:text-5xl lg:text-6xl` (then scaled further by CO-04 on TV). Sub-copy: `text-lg sm:text-xl`.
  - Present `main`: `px-5 sm:px-8 pt-8 sm:pt-14`.
- **Acceptance check:** At 375 no stat value overflows its cell (`scrollWidth <= clientWidth` on each `dd`). The Net figure is full-width on the last row. The summary H1 is ≤3 lines.

### CO-12: Make the roadmap (gantt) readable on phones
- **Priority:** P2
- **Devices affected:** Phone, tablet portrait
- **Screens/routes affected:** Proposal Roadmap card, Present summary slide ("When each part goes live")
- **Problem:** `gantt()` uses `grid-template-columns: minmax(9rem,15rem) repeat(12, minmax(0,1fr))`. In Present at 375 the label column is 225px and **each month column is 9px**. Month names are clipped to a single letter ("J", "F"…) and the bars are slivers.
- **Change:** Below `sm`, switch the gantt to a list: one row per workflow, showing "Front desk phones: setup Dec, live Jan 2027" with a small full-width 12-month bar under the name (label above, track below, like CO-03). Or reduce to quarterly ticks (`Q1 Q2 Q3 Q4`) with the label column at `minmax(7rem,9rem)`. At `sm`–`md` use 3-letter months every other column.
- **Acceptance check:** At 375 every month or quarter label is fully readable, and each bar is ≥200px track width.

### CO-13: Draw the Delivery chart to the real container width, with a sensible height and type on big screens
- **Priority:** P2
- **Devices affected:** Phone (overflow), 4K / TV (stretched)
- **Screens/routes affected:** `#/c/<id>/delivery`; Present "Results so far" slide (`#/present/tony/1`)
- **Problem:**
  - `drawCharts()` uses `Math.max(320, el.clientWidth)`. In Present at 375 the container is 268px but the SVG is 320px, so it overflows the card, and the 18 month labels at 11px collide into one string ("OctNovDecJanFeb…").
  - At 3840 the SVG is 3148×250: a very flat strip with 11px text. Height is fixed at 250 and font size at 11 regardless of width.
  - The sticky Present header also covers the chart's top when it's scrolled into view on phones.
- **Change (`chartSvg`, `drawCharts`):**
  - Use `el.clientWidth` without the 320 floor.
  - Make height proportional: `H = clamp(200, W * 0.32, 420)`, ×1.4 in Present on screens ≥1920.
  - Thin the month labels when `cw < 34`: label every 2nd or 3rd month, or use single letters, and always keep "Today".
  - Scale font: `fs = W >= 1600 ? 14 : 11`, ×1.6 in Present at TV sizes (tie to CO-04's scale).
  - Cap the in-app chart width at `2xl` (see CO-15).
- **Acceptance check:** At 375 the SVG width equals its container, with no overlapping labels. At 3840 the chart's aspect ratio is ≤ 4:1 and the axis text is ≥ 18px in Present.

### CO-14: Make the log list and other fixed grids narrow-safe
- **Priority:** P2
- **Devices affected:** Phone
- **Screens/routes affected:** Delivery "Recent changes", History "Change log" (`logList`); Needs attention list on `#/`; moat alternative rows
- **Problem:**
  - `logList` uses `grid-cols-[6rem_6.5rem_minmax(0,1fr)]`. At a 375 width (after CO-01), that leaves about 75px for the entry text.
  - Needs-attention rows give the client name a fixed `w-44` (165px), leaving almost nothing for the message. On `#/` at phone width, the message wraps one or two words per line (visible in the 375 screenshot).
  - Janet appears in 3 separate rows with repeated names.
- **Change:**
  - `logList`: below `sm`, use `grid-cols-[auto_minmax(0,1fr)]`, with the date and kind chip stacked in the first column, or put date + chip on one line above the text.
  - Needs attention: below `sm`, stack the name (small, bold) above the message, and drop the `w-44` (`sm:w-44`). Group by client with a count ("Janet's Accounting · 3"), expandable, so the phone list is shorter.
  - Moat cost/notes grid already collapses at `md`. Check it after CO-01.
- **Acceptance check:** At 375, log and attention text get ≥ 260px of line width.

### CO-15: Cap line length and content width on wide staff screens
- **Priority:** P2
- **Devices affected:** 1920, 2560, 4K monitors and TVs showing staff pages
- **Screens/routes affected:** All staff routes
- **Problem:** `main` has no max width. At 3840 it is 3,615px wide, and tables stretch to 3,538px with 13–15px text, so the eye travels across the room between "Client" and "LBC a month". Paragraphs already have `max-w-3xl`, but tables, cards, the Delivery chart and the topbar don't. At 1920 History's H1 runs 1,605px on one line.
- **Change:**
  - Wrap `main` content in `mx-auto w-full max-w-[110rem]` (1650px at 15px base), as a container that fills the screen up to that width.
  - At `min-[2200px]`, raise the base size for staff pages (`html { font-size: 17px }`, or `clamp(15px, 0.4vw + 8px, 20px)`), so a 4K display at 100% scaling stays readable.
  - H1s: add `max-w-5xl` (proposal/delivery already have `max-w-4xl`; workflow, history, items don't).
- **Acceptance check:** At 3840×2160 no table is wider than about 1,800px, body text is ≥ 17px, and no heading line is over about 90 characters.

### CO-16: Shorten and stack the topbar on narrow screens
- **Priority:** P2
- **Devices affected:** Phone, tablet portrait
- **Screens/routes affected:** All client routes
- **Problem:** `topbar()` holds the breadcrumb, "Saved 10:35 AM", Stage and Health selects, and the Present button in one sticky `flex-wrap` bar. At 768 it wraps to 2–3 rows and is 117px tall, sticky, which costs 11% of a portrait tablet screen on every scroll. On phone it will take more after CO-01.
- **Change:**
  - Below `md`: show only ☰ (CO-01), the client name (truncate) and a Present button (icon + "Present"). Move Stage and Health into a small "Status" sheet or the drawer header, with each select full width.
  - Hide "Saved…" below `md` (or show it as a dot icon with `aria-live` text kept for screen readers).
  - Breadcrumb: show only the last two crumbs below `lg`.
  - Keep one row (≤ 56px) at every width.
- **Acceptance check:** At 375 and 768 the sticky topbar is ≤ 56px tall on every client route.

### CO-17: Keep the screen awake and handle orientation in Present
- **Priority:** P3
- **Devices affected:** Phone, tablet (presenting across a table), laptops on battery
- **Screens/routes affected:** `#/present/*`
- **Problem:** Nothing stops the device from dimming or locking during a pitch. Nothing tells a phone user that landscape gives a better race chart.
- **Change:** While on a Present route, request the Screen Wake Lock (`navigator.wakeLock.request('screen')`), re-request it on `visibilitychange`, and release it on exit. On phones in portrait, on slides with a race chart, show a one-time hint chip: "Turn sideways for the full timeline" (`pointer-coarse` + `orientation: portrait` only).
- **Acceptance check:** In Chrome/Safari on a phone, the screen stays on for 5+ minutes in Present. The hint appears once per session and never on desktop.

### CO-18: Replace hover-only information with tap-reachable text
- **Priority:** P3
- **Devices affected:** Phone, tablet
- **Screens/routes affected:** Proposal table (moat chip `title` = MOAT_TIP; "Moat" `th` title), roadmap bars ("LBC setup"/"Live" titles), gantt month titles, race milestone dot ("Same event in both lanes"), sidebar health dots (title only), Unsaved-changes chip in the sidebar
- **Problem:** These explanations exist only in `title` attributes, which touch devices never show. A staff member on a tablet can't learn what "54 Fair" means from the Proposal table.
- **Change:** For the moat chip, make it a button that opens a small popover (or links to `#moat`, as the workflow page does with `tomoat`). For the sidebar health dot, add visible text in the drawer ("At risk"). For chart titles, rely on the legends that already exist and add `aria-label`s. Remove hover as the only path.
- **Acceptance check:** Every `title`-only explanation is either visible text or reachable by tapping.

### CO-19: Use the right mobile keyboards for number and date fields
- **Priority:** P3
- **Devices affected:** Phone, tablet
- **Screens/routes affected:** Workflow assumptions grid, delivery metrics table, measured value inputs, Proposal fees, workflow "Client tools a month", Items due dates
- **Problem:** Number fields are `type="number"` with no `inputmode`. On iOS this opens the full keyboard on its number row, with no decimal-pad layout. Values like "$300" also show spinner arrows on desktop that are easy to scroll-change by accident (wheel over a focused field).
- **Change:** Add `inputmode="decimal"` (or `"numeric"` for whole numbers, such as fees) and `enterkeyhint="done"` to these inputs. Consider `type="text" inputmode="decimal" pattern="[0-9]*[.]?[0-9]*"` for money fields, to avoid wheel changes. On phones, make the per-month metric grid (CO-06) one month per row with label + input, rather than a wide table of `w-20` inputs.
- **Acceptance check:** On an iPhone, focusing a money or metric field opens the decimal keypad. Scrolling the page over a focused number field doesn't change its value.

### CO-20: Place the toast above safe areas and fixed bars
- **Priority:** P3
- **Devices affected:** Phone (home indicator), Present mode
- **Screens/routes affected:** `#toast` in `index.html`; `toast()`
- **Problem:** The toast is `fixed bottom-6` with no safe-area offset, so on iPhones it sits close to the home indicator. In Present mode it would sit on top of the fixed slide-navigation bar (both at the bottom, z-50 vs none). The Undo button is 34×19 (CO-07).
- **Change:** `bottom-[calc(1.5rem+env(safe-area-inset-bottom))]`. On Present routes, offset it above the nav (`bottom-24`). Make the toast wrap on narrow screens (`max-w-[calc(100vw-2rem)]`, remove `rounded-full` below `sm` in favour of `rounded-2xl`).
- **Acceptance check:** On an iPhone with a home indicator, the toast clears it by ≥ 16px. In Present the toast never covers Back/Next.

### CO-21: Tighten the Present header and slide indicator for TV
- **Priority:** P3
- **Devices affected:** TV, projector
- **Screens/routes affected:** `#/present/*`
- **Problem:** At 1920 the slide counter is 13px, and the dots are 6px tall bars. From across the room the audience can't tell where they are in the deck. The footer hint (11px) is staff-only noise on the shared screen.
- **Change:** With CO-04's scale, render the counter at ≥ 18px at 1920. Hide the keyboard hint once the presenter has pressed an arrow key once (store in `sessionStorage`), or after 5 s. Optional: hide the header and footer after 3 s of no mouse movement in fullscreen, and show them again on pointer move or key press.
- **Acceptance check:** At 1920×1080 in fullscreen, after 3 s idle only slide content is visible. The counter is readable from 3 m when shown.

### CO-22: Smaller polish found along the way
- **Priority:** P3
- **Devices affected:** As noted
- **Screens/routes affected:** As noted
- **Problem / Change:**
  - Portfolio stat "Needs attention 1" wraps the label above the number on tablet (`flex-wrap gap-x-10`). Use `grid grid-cols-3` at `sm+` and `grid-cols-1` with inline label:value rows below `sm`.
  - Sidebar workflow names are truncated at 768–1279 ("Sick visits and lab r…", "Reminders and onli…"). After CO-01 the drawer is `w-72`, so allow two lines (`line-clamp-2`) instead of `truncate`.
  - The search box is fixed `w-64`. Make it `w-full sm:w-64`, on its own row below `sm`.
  - Present `<span role="tablist">` holds plain links. Use `nav` + `aria-current` (already set) and drop `role="tablist"`, which promises arrow-key tab behaviour it doesn't have.
- **Acceptance check:** Visual check at 375, 768 and 1280. axe shows no "tablist without tabs" warning.

---

## 3. Already works well (don't break)

- **Laptop 1440×900 and desktop 1920 staff pages:** no table overflows. The Proposal and workflow two-column layouts (`xl:grid-cols-[1fr_19rem/20rem]`) read well, and the sticky asides fit at 900px+ height.
- **Present mode's look:** dark night palette, coral→rose gradient on the headline number, generous spacing, clear "Prepared for <client>" eyebrow. On a laptop (1280–1440) it already presents well. Keep the visual language and only change scale and layout.
- **Present keyboard control:** ←/→/PageUp/PageDown/Esc work and ignore keys typed in inputs. Clickers that send PageUp/PageDown work today.
- **The page scrolls, not cards.** No inner vertical scrollbars on cards or tables (the owner's rule). Keep that when fixing CO-06 and CO-10.
- **Delivery chart redraws on resize** (`resize` listener, 120 ms debounce). Keep it, and only fix the width floor and scaling.
- **Modals:** focus goes to the first field, Tab is trapped, Esc and scrim-click close. Keep this in the bottom-sheet version.
- **Undo toasts** for destructive actions (remove fact, item, metric, workflow, restore version, reset) are a good safety net on touch, where mis-taps are common.
- **Rows are tappable as a whole** (`data-act="openrow"` on client rows and attention items), which is already touch-friendly.
- **Responsive grids already in place:** assumptions grid (`sm:grid-cols-2 xl:grid-cols-3`), Today / With AI and Safeguards (`md:grid-cols-2`), stat rows (`grid-cols-2 md:grid-cols-4`). These collapse correctly once the sidebar stops taking the width.
- **Tabular numbers (`.num`)** keep money columns aligned at every size.
