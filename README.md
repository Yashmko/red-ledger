# Red Ledger — Idea Wall
An illustrated noir, local-first project and thought board. No dependencies, tracking, remote database, remotely loaded fonts, or network calls to store your content.

## Run
Serve `dist/` on an HTTPS static host (or use localhost for development). For example:
```bash
python3 -m http.server 8000 --directory dist
```
Open http://localhost:8000. Vercel: import the GitHub repository, select Other, leave build command blank and set Output Directory to `dist`. Alternatively upload the contents of `dist` to any HTTPS static host.

## Offline and privacy
On the first online visit wait until the footer reports **Offline ready**. The service worker caches the HTML, JavaScript, CSS, manifest and icon. IndexedDB stores board metadata and attached blobs on the device, including offline edits. Landscape is preferred (manifest hint plus responsive layout); iOS may require physically rotating the device with orientation lock disabled. On iOS add to Home Screen via Safari Share if desired. Browser storage may be evicted or cleared; regularly export backups. The same website on a different device has a different local database; use export/import for transfer. Do not commit personal backups to the source repository.

## Features
- Multiple boards, movable note/photo/link/file cards, tags, paper colours.
- Labeled solid or dashed red threads, keyboard controls, touch pinch zoom, pan and fit.
- Local autosave, compressed photos, attachment downloads, search, JSON export/import.
- Offline-first app shell; import creates a new board and does not overwrite existing boards.

## Limitations
Files are limited to 15 MB per attachment. A linked website needs Internet to load; its URL and note remain offline. Storage and performance depend on the browser and number/size of pins. No server-side synchronization.

## Illustrated design
The locally bundled, Latin-subset Caveat handwriting font is distributed under the SIL Open Font License (see dist/handwriting-OFL.txt). The previous version used original lightweight SVG room, lamp and desk illustrations; V3 uses an original, compressed WebP scene. The notes use irregular inked paper contours, and red threads are gently curved. The underlying IndexedDB schema and saved boards are unchanged.

## V3 — point-and-click scene
The game-like environment is original generated concept art compressed as a 1280 × 720 WebP, with the real interactive cards and connections layered over it. The menu is integrated into a shadowed area of the scene. Cards vary in width, ink contours, tilt, tape and paper tint. Existing node locations, attachments and strings are unchanged; the saved viewport may be refit once for the new layout. All art and font assets are cached for offline use.

## V4 — fixed physical corkboard
The live note layer is clipped to the illustrated cork surface. Camera panning is bounded by rotated note extents, and individual drags keep the paper within the available board area. Zoom can traverse larger boards without extending beyond the frame; Fit returns all notes to the available space whenever the zoom range permits. The saved board coordinates and content are preserved; the view is refit for the new frame once. The small original SVG paper texture is cached offline. Run the independent geometry tests with `node --test tests/geometry.test.cjs`.

## V5 — creative toolkit
- Paper selector: natural random, torn, ruled, sticky, journal strip and polaroid. Set width and rotation in the note editor; on a desktop hover a note and drag its resize/rotate handles.
- Follow threads: click one pin to isolate related pins, then a second to trace the shortest path across their existing strings; Escape cancels.
- Draw on wall: pen, handwritten arrow, three inks, erase and undo. Sketch marks save in the same local board and are included in backups.
- Settings > Transfer / back up boards: export the current board or an entire archive, transfer the JSON file, and choose it on the other device. Review counts before importing. Imported boards are new copies with remapped IDs; notes, styles, attachments, strings and sketches are committed in one IndexedDB transaction. Old v1 single-board backups and new v2 archive backups are accepted. No cloud sync. Backups are unencrypted; keep them private.
- File-size cap 100 MB for a JSON archive; split large boards if needed. Individual files remain limited to 15 MB.
- Tests: node --test tests/*.test.cjs. The graph, drawing, viewport and real-photo archive conversion are covered. The browser permission for interactive photo import was not granted during QA; test a disposable file transfer on the intended iPhone/laptop surfaces before migrating important notes.

### V6: paper silhouettes and folding sidebar
Choose a paper material and an independent silhouette (square, portrait, landscape, strip, round, clipped tag, or torn scrap). Size is a uniform 45–230% scale; the corner handle scales the whole note, including handwriting, without changing the aspect ratio. Existing width-only pins are interpreted as proportional size, and old backup formats remain readable. Click/tap the Red Ledger title to collapse the sidebar to its RL logo and expand the actual corkboard. Click it again to unfold; the preference is remembered on this browser. The desk and cork frame are small original SVG illustrations. All assets are cached with the offline shell.

### V7: original room restored
The V5 illustrated corkboard and original two-piece Red Ledger title return. Folding the menu retains a miniature version of the same title and expands the original room artwork and actual cork hit area together. The V6 proportional scaling, shape selector, and larger controls remain.
