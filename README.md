# Red Ledger

A private, offline-first idea wall inspired by detective games. Pin your thoughts, connect them with red string, and turn scattered ideas into a visual map.

**[Try Red Ledger live](https://red-ledger-five.vercel.app/)**

![Red Ledger's hand-illustrated corkboard with five connected ideas](docs/screenshots/idea-wall.jpg)

## Features

- **Pin anything:** notes, photos, links, and files on multiple boards.
- **Make connections:** labelled red strings, connection tracing, freehand sketches and arrows.
- **Make it yours:** varied paper textures and shapes, colours, proportional resizing, rotation and a foldable sidebar.
- **Work offline:** local autosave, search, pan and zoom, and portable JSON backups.

<p align="center">
  <img src="docs/screenshots/follow-threads.jpg" width="48%" alt="Tracing a path between two ideas">
  <img src="docs/screenshots/paper-editor.jpg" width="48%" alt="Paper customization with shape, size and rotation">
</p>

## Run locally

```bash
git clone https://github.com/Yashmko/red-ledger.git
cd red-ledger
python3 -m http.server 8000 --directory dist
```

Open [localhost:8000](http://localhost:8000). For deployment, serve `dist/` over HTTPS. A Vercel configuration is included.

## Under the hood

Vanilla HTML, CSS and JavaScript • IndexedDB • Service Worker • No runtime dependencies • ~123 KB compressed app shell.

```bash
node --test tests/*.test.cjs
```

All 17 automated tests passed for V7. The interface is designed for low-spec laptops and landscape mobile use; real-device attachment restoration is still to be verified.

**Privacy:** Your notes and attachments remain in your browser. Devices do not sync automatically. Export backups before changing browsers or clearing website data.

## License

Red Ledger is released under the [MIT License](LICENSE). The bundled Caveat font remains under its own [SIL Open Font License](dist/handwriting-OFL.txt).

[Development history](docs/CHANGELOG.md)
