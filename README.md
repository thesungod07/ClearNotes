# ClearNotes

A completely free, ad-free, 100% local & offline-first iPad note-taking and PDF annotation app (PWA), inspired by Freenotes.

## Features
- **Apple Pencil & Ink Engine**: Ballpoint, Fountain, Brush, Pencil, and behind-ink Highlighter with pressure sensitivity, tilt, palm rejection, and Favorites bar.
- **Hold-to-Snap Shapes & Tools**: Line, Arrow, Rectangle, Rounded Rectangle, Ellipse, Triangle, Diamond, Star, Coordinate Axes, plus Precision & Whole-Stroke Eraser, Freehand & Rectangular Lasso, Text Boxes, Sticky Comments, Laser Pointer, Stickers, and Washi Tape.
- **PDF Import, Hyperlinks & Export**: Import PDFs locally, tap clickable internal & external hyperlinks, navigate PDF Table of Contents, and export annotated notebooks to PDF or PNG.
- **Study & Productivity Tools**: Active Recall Tape (cover/reveal individual or all), Close-Up Zoom Box with auto-advance, Duo Split-Screen (two notebooks or two pages side-by-side), Infinite Canvas mode, and 9 customizable Paper Templates.
- **Audio Recording**: Record lectures inside notebooks with automatic page timestamp markers, playback speed control, trimming, and merging.
- **100% Local & Private**: All notes, PDFs, images, and audio stay on your iPad in IndexedDB, with 1-click `.clearnotes.zip` backup & restore.

## Install on iPad (100% Offline)
1. Host `dist/` on any HTTPS URL (e.g. GitHub Pages via the included `.github/workflows/deploy.yml`, or run locally with `npm run preview` over HTTPS/LAN).
2. Open the URL in **Safari** on your iPad.
3. Tap the **Share** button → **Add to Home Screen** → **Add**.
4. Open **ClearNotes** from your Home Screen. After the first load, it works completely offline with zero ads or subscriptions.

## Local Development
```bash
npm install
npm run dev
```
