# Rayalaseema Jagruthi Mobile UI Audit

## Current baseline

The mobile app has working Supabase feed loading, language persistence, district/category filtering, bookmarks, article routing, notifications, reporting, and guest browsing. It is not yet visually at parity with the supplied reference.

## Priority gaps

- Splash and first-run flow need a native branded transition, explicit language continue state, and district selection.
- Home needs the compact mockup header, icon navigation, breaking hero treatment, highlights sections, and a real five-tab navigation bar.
- Short news needs an immersive full-bleed vertical story presentation with overlay actions and progress.
- Categories and search need dedicated screens rather than only inline filter rows.
- Article detail needs stronger typography, media treatment, reading controls, related stories, and source/report actions.
- Bookmarks, notifications, account, settings, videos, and navigation drawer need mockup-aligned layouts and complete route state.
- Telugu/Hindi typography, iconography, loading skeletons, empty states, safe-area spacing, and dark-mode contrast need a full visual pass.

## Verification policy

Each screen will be marked complete only after typecheck/build validation and an actual device or simulator review. Backend-connected screens must continue using published Supabase data and must not expose drafts.

