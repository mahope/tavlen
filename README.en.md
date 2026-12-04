# Tavlen

An infinite whiteboard in the browser with sticky notes, arrows, frames, freehand drawing and zoom. Create a board, share the link, and everyone with the link works on the same board at the same time. No accounts, no cookies, no analytics.

Dansk: se [README.md](README.md).

## Features

- Sticky notes with text: create, move (mouse or finger), edit (double-click), resize (drag the corner handle or Shift+Alt+arrow keys) and delete.
- An empty board shows a short guide that disappears with the first element, and the active tool explains itself at the bottom of the board.
- Arrows between notes that follow when a note is moved.
- Frames with a title that group notes (also resizable with the corner handle).
- Freehand pen in several colours and thicknesses.
- Pan and zoom (10%–400%) with mouse, touchpad and two fingers. "Fit the whole board" (Shift+1) brings everything onto the screen.
- Realtime: changes show up for others within a second; cursors with a colour per participant and a participant count.
- Works locally offline; the status clearly shows whether the board is connected.
- Export the whole board as PNG and PDF, with the same paper look on the notes as on screen.
- Undo/redo (Ctrl+Z / Ctrl+Shift+Z) for your own changes.
- Shortcuts: `V` select, `N` note, `A` arrow, `F` frame, `P` pen, `+`/`-` zoom, `0` 100%, `Shift+1` fit the whole board, `Delete` remove, `Esc` deselect.
- Everything works from the keyboard: the toolbar is a single Tab stop with arrow keys, Home and End. Notes and frames are reached with Tab; `Enter` edits, arrow keys move (`Shift` for bigger steps), and `Shift+Alt`+arrow keys resize. A frame moves its notes along.

## Sharing

Press "Del tavle" (share board). A room with a random id (64 hex characters) is created and the link looks like `/#rum=<id>`. The id lives in the URL fragment so it is not sent as a Referer. Anyone with the link can view and edit the board. A room is deleted automatically after 30 days without activity.

## Getting started

Requires Node 24 or newer and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm dev            # frontend only (local board)
pnpm dev:worker     # frontend and Worker together (realtime) via wrangler dev
pnpm build          # typecheck and build to dist/
pnpm test           # Vitest (unit and acceptance)
pnpm e2e            # Playwright against vite preview
pnpm e2e:worker     # Playwright with two browsers against wrangler dev
pnpm test:worker    # WebSocket test against wrangler dev
```

No command requires a Cloudflare account.

## Structure

- `src/tool/`: the tool (React, strict TypeScript, Tailwind v4). `geometri.ts` is pure geometry, `eksport.ts` and `pdf.ts` produce PNG and PDF in the browser, `flags.ts` holds feature flags.
- `src/shipbymorning/rum.ts`: `useRum()`, through which all room traffic goes.
- `worker/`: Cloudflare Worker with the Durable Object class `Rum` (WebSocket Hibernation, SQLite storage). `worker/app.ts` validates elements (note, arrow, frame, stroke).
- Per-room limits: 64 KiB per message, 20 connections, 60 messages per second per connection, 5,000 elements, 8 MiB.

## Privacy and security

No accounts, login or cookies. No personal data; participants have no names, only a colour. No file uploads. The Worker makes no outbound network calls and the frontend loads no external resources (system fonts only). User content is always rendered as text, never as HTML.

Report abuse to misbrug@shipbymorning.app.

## Non-goals

Version history, comments, templates and integrations with other tools.

## License

Apache-2.0, see [LICENSE](LICENSE).
