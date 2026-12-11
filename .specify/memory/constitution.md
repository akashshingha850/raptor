<!--
Sync Impact Report
- Version change: template → 1.0.0 (first ratification)
- Principles defined: I. Traceable Facts; II. Modular Sources, Generated Pages;
  III. Static and Dependency-Light; IV. Accessible in Every Theme; V. Lean Media
- Added sections: Scope and Constraints; Development Workflow and Quality Gates; Governance
- Removed sections: none
- Templates: plan-template.md "Constitution Check" reads this file at run time; no template edits
- Deferred TODOs: none
- Remove this comment before committing an amendment.
-->

# RAPTOR Constitution

## Core Principles

### I. Traceable Facts

Every number and claim on the site and in `docs/` MUST be traceable to a source: the docs in this
repo, the `bisg_isaac` twin (the source of truth for vehicle numbers), or a linked repo or figure.

- Simulation results MUST say they come from the twin. Nothing measured only in simulation may be
  presented as a real-drone result.
- Estimates and unmeasured values MUST be marked as such (for example "about 0.8 kg, an estimate.
  Not weighed yet").
- Figures and videos MUST be captioned with what they show and where they come from.
- Generation 1 (UltraHack 2026) is the same project's first build and MUST be described as such.

Rationale: the site is a public record of an engineering project. A number that cannot be traced is
worse than no number.

### II. Modular Sources, Generated Pages

The site's pages are generated. Editors change sources, never output.

- Page content lives in `site/src/`: one file per section in `sections/`, the shell in
  `layout.html` and `footer.html`, and settings and the page list in `site.json`.
- `tools/build_site.py` writes the `.html` pages in `site/`. Generated pages MUST NOT be edited by
  hand, and `python3 tools/build_site.py --check` MUST pass before a change is merged.
- Values used in more than one place (name, tagline, URL, author, year) MUST be `vars` in
  `site.json`, not repeated literals.
- A new page is an entry in `pages`; a new block of content is a new section file.

Rationale: the site must stay easy to change. One source of truth per fact and per block keeps
edits small and reviewable.

### III. Static and Dependency-Light

The deployed site is static files on GitHub Pages.

- The build that deploys MUST use the Python standard library only. Authoring tools that need more
  (`tools/render_images.py` needs Chrome and Pillow; `tools/export_site_model.py` needs its venv)
  MUST NOT be required by the deploy workflow; their outputs are committed.
- No front-end framework, no server, no analytics or trackers, and no third-party CDNs. Libraries
  the page runs (three.js) are vendored in `site/vendor/` with their licence.
- Adopting a framework or a new runtime dependency is an amendment to this principle, not a
  feature decision.

Rationale: the site must build in seconds on any machine and keep working with no maintenance.

### IV. Accessible in Every Theme

Every page MUST work in light and dark themes, on phones and desktops, by keyboard, and without
JavaScript for its text content.

- Colours come from the CSS tokens in `style.css`; components MUST NOT hard-code theme colours
  except inside images and figures.
- Images carry `alt` text that says what they show (empty `alt` only when adjacent text already
  says it). Interactive controls have visible focus and accessible names.
- Motion respects `prefers-reduced-motion`. Videos are muted, have controls, and never autoplay
  for visitors who ask for reduced motion.
- JavaScript features (3D viewer, theme switch, video playback) are enhancements with a fallback
  message or a usable default.

Rationale: the audience includes reviewers, collaborators and admissions committees on whatever
device they have.

### V. Lean Media

Pages MUST stay fast on a phone connection.

- Images are WebP (or JPEG for link previews), sized for how large they are shown, with `width`
  and `height` set.
- Videos are short loops, H.264 MP4 with a poster, about 5 MB at most, `preload="none"`, and live
  in `site/media/`, the only place `.gitignore` admits MP4s. Full-length footage stays in its own
  repo and is linked.
- Heavy assets (the 3D model, video) load only when they are about to be seen.
- Flight logs, bags and other large binaries stay out of git, as `.gitignore` enforces.

Rationale: a showcase that loads slowly is not seen.

## Scope and Constraints

- This repo is the hardware record of the current generation (RAPTOR Whoop) plus its website. It
  holds no runtime code; software and the simulator live in `bisg_isaac` and the linked repos.
- RAPTOR stands for Real-time Autonomous Patrol for Tactical Operation & Reconnaissance and MUST
  be expanded that way.
- Links to the author's GitHub use the `akash-bappy` account (`github.com/akash-bappy/...`,
  `akash-bappy.github.io`).
- Content and media from other repos are copied in only as trimmed, captioned excerpts with a link
  back to the source.

## Development Workflow and Quality Gates

- Plan non-trivial site features and documentation with Spec Kit (`/speckit-specify`,
  `/speckit-plan`, `/speckit-tasks`). Each plan's Constitution Check MUST list how it meets
  principles I to V or justify an exception.
- Before merging a site change:
  1. `python3 tools/build_site.py --check` passes.
  2. Every internal link and asset reference resolves.
  3. Visual changes are checked in light and dark, at phone and desktop widths.
  4. If the 3D model, favicon, twin diagram, name or tagline changed, `tools/render_images.py` has
     been rerun and its outputs committed.
- `main` deploys on push through `.github/workflows/pages.yml`. Work that is not ready goes on a
  branch.

## Governance

This constitution takes precedence over other conventions for this repo. Plans, specs and reviews
MUST check compliance with it, and any exception MUST be written down in the plan with its reason.

Amendments are made with `/speckit-constitution`, recorded with a new version and date, and
committed on their own. Versioning follows semantic versioning: MAJOR for removing or redefining a
principle, MINOR for adding a principle or materially expanding guidance, PATCH for wording.

**Version**: 1.0.0 | **Ratified**: 2026-12-11 | **Last Amended**: 2026-12-11
