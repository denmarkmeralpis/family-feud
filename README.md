# Family Feud for the Web

Run a Family Feud night from your browser. One person hosts from a laptop and
the audience watches a game-show board on a TV or projector. The TV can be a
separate device: it follows your game with a 4-letter code. No accounts.

- Flipping answer tiles, the bank, strikes and steals, and double and triple
  rounds
- Fast Money with timers, answer matching and the 200-point goal
- A host panel that always tells you the next step, with full keyboard
  control and undo
- Synthesized sound effects, so there are no audio files
- Built-in packs: **Classic**, **Office & Work** and **Pinoy Edition**. You
  can also build your own in the editor, with JSON import and export.
- Host from a laptop or a phone, and install it as an app
- Refresh-proof: the game is saved in the browser as you play

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
```

## Setup Guide

You need Node.js, a terminal and a browser.

### 1. Install Node.js

Use Node 24, or 22.18 or newer in the 22 line. Node 26 and up also works.
Check what you have:

```bash
node -v
```

If the command isn't found or the version is too old, install Node from
[nodejs.org](https://nodejs.org). On a Mac with Homebrew, `brew install node`
also works. npm, the package manager, comes with Node.

### 2. Install the packages and start the app

In a terminal, from the project folder (the one with `package.json`):

```bash
npm install
npm run dev
```

Open the `Local` address it prints, normally <http://localhost:5173>. You
should see the setup screen with team names and question packs. Leave the
terminal running while you use the app, and press **Ctrl+C** to stop it. Next
time, you only need `npm run dev`.

To edit the code, open the folder in VS Code or any other editor. The browser
updates when you save a file.

### 3. Check that it works

1. Press **Start game** to reach the host screen.
2. Press **B** to open the board window, then click the board once to turn on
   sound.
3. Go back to the host window and press **N** to move the game forward. The
   board should follow.

[Hosting a game](#hosting-a-game) covers the rest.

### Using a TV or another device

With the device on the same Wi-Fi as your computer:

```bash
npm run build
npm start
```

It prints the addresses it runs at. Open one that isn't `localhost` in the
other device's browser, then [connect it with the code](#hosting-a-game). Run
`npm run build` again after changing code. Set `PORT` to use a port other than
8080.

**Don't share the dev server** (`npm run dev -- --host`, or a tunnel to it). It
serves your source files and isn't built to face a network. Point tunnels at
`npm start` instead.

### If something goes wrong

| Problem | Fix |
|---|---|
| `npm` isn't found | Install Node (step 1), then open a new terminal window. |
| `Could not read package.json` | You're in the wrong folder. `cd` into the one with `package.json`. |
| An "unsupported engine" warning or a syntax error on start | Your Node version is too old. Check `node -v` against step 1. |
| The page won't load at port 5173 | The port was busy, so Vite picked another one. Use the address in the terminal. |
| Saved game or custom packs are missing | They're stored per browser and per address, port included. Go back to the browser and address you used before. |
| The board window doesn't open | Allow pop-ups for the page, then press **B** again. |
| The TV says "No host is using this code" | Compare it with the code at the top of the host screen. Both devices must use the same server. |
| The host screen says "TV code · offline" | The page can't reach the relay. Check that the server is running and that any proxy in front of it allows WebSockets. |
| My phone doesn't offer to install the app | On Android, use an `https://` address. On iPhone, use Share > **Add to Home Screen**. |
| The TV can't open the page | Use the computer's network address, not `localhost`, and check that a firewall isn't blocking the port. |

## Hosting a game

Open the app, name the teams, pick a length and a question pack, then press
**Start game**. Then connect the board:

**TV with its own browser** (smart TV, or another computer or tablet):

1. Open the same address on the TV.
2. Under **Is this the TV?**, enter the 4-letter code from the top of your host
   screen and press **Connect**.

You can connect several displays with one code. The code stays the same through
refreshes and new games, so the TV keeps following. To disconnect every
display, choose **Menu > New TV code**.

**TV or projector plugged into the laptop** (as an extended display): click
**Board window** on the host screen (or press **B**). Drag the popup to the TV,
then click it once to enable sound and go fullscreen.

**With one screen:** press **P** for presentation mode. The host window
becomes the board while your keyboard shortcuts keep working. Press **P** or
**Esc** to come back.

### Hosting from your phone

Open the app on your phone and host as usual. The answers, **Strike** and the
bank are laid out for one thumb, and the TV connects with your code.

To install it as an app:

- **iPhone or iPad:** tap Share, then **Add to Home Screen**.
- **Android:** open the app at an `https://` address and tap **Install app** on
  the setup screen. Android browsers don't install apps from plain `http://`.

Install first, then start the game from the app. On iPhone, the installed app
and Safari keep separate saved games and codes.

Over `https://`, the app also keeps your screen awake while you host and opens
without a connection. Over plain `http://`, such as a `192.168…` address, set
your phone's auto-lock to a longer time first. If the phone does lock, the TV
keeps showing the board and follows again once you unlock it.

### Keyboard shortcuts

| Key | Action |
|---|---|
| 1–8 | Reveal answer |
| X | Strike |
| Q | Show or hide the question |
| ← / → | Team 1 or Team 2 plays |
| N | Next step (start, next round, finish, Fast Money) |
| ⌘Z / Ctrl+Z / U | Undo |
| P | Presentation mode |
| B | Open board window |
| M | Sound on or off |
| Space | Fast Money timer start/pause |
| ? | Help |

### Rules in brief

In each round, the **face-off** decides who plays. The playing team guesses
until the board is cleared or they get **3 strikes**. Then the other team may
**steal** with one guess. The winning team banks the round's points times
the multiplier (single, single, double, triple in a Classic game). The team
ahead at the end plays **Fast Money**: two players, five questions, 20 and 25
seconds, and 200 points to win.

## Question packs

Open **Edit question packs** from the home screen. Built-in packs are
read-only, but you can duplicate one to edit it. Custom packs are saved in
this browser. Use **Export** to share a pack and **Import** to load one. The
format:

```json
{
  "name": "My Pack",
  "description": "Questions for the team outing",
  "questions": [
    {
      "prompt": "Name something people bring to a picnic",
      "answers": [
        { "text": "Sandwiches", "points": 32 },
        { "text": "Blanket", "points": 24 },
        { "text": "Drinks", "points": 18 }
      ]
    }
  ]
}
```

Each question needs 3–8 answers. Points are how many of 100 surveyed people
gave that answer, so they should total 100 or less.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm test` | Unit tests (game engine, undo history, relay, storage, pack data) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Typecheck and production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm start` | Production server: the build in `dist/` plus the relay (`PORT`, default 8080) |

## Deploying

The Docker image runs `npm start` on port 80: one process that serves the app
and relays between hosts and displays.

- **Run a single replica.** Codes live in that process's memory, so a host and
  a TV on different replicas wouldn't find each other. Restarts are safe: both
  sides reconnect with the same code, and the game itself is saved in the
  host's browser.
- **Proxies must pass WebSocket upgrades** for `/relay`. Traefik does by
  default; plain nginx needs the `Upgrade` and `Connection` headers set.

`dist/` also works on static hosting such as GitHub Pages, but with no relay
there, only the board window on the host's own computer can connect.

## How it's built

React 19 + TypeScript + Vite. The design, rules, state machine and sync
protocol are documented in [PLAN.md](PLAN.md).

```
public/        app icons, manifest and service worker
server/        production server, relay, and the protocol shared with the browser
src/
  game/        pure engine: types, reducer, selectors, createGame, demo states
  sync/        host ↔ board sync, session code, undo history, React hooks
  audio/       Web Audio synthesized sound cues
  data/        built-in packs, custom pack storage, saved game storage
  components/  board (audience display) and host (control panel) pieces
  screens/     Setup, Host, Board, Editor
  styles/      design tokens and shared UI primitives
```

The host window owns the game state, which runs through a pure reducer. It
saves to `localStorage` and broadcasts every change. Board windows are
read-only mirrors, and they only receive what the audience may see: hidden
answers and upcoming questions never leave the host. Messages travel through
the WebSocket relay to other devices, and through `BroadcastChannel` to a board
window in the same browser.
