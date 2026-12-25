# Neon Echo Courier

A tiny original top-down delivery game for the **Ultimate AI Game Hackathon** (Starfield Labs).
You are ECHO-1, the last courier van on a neon harbour grid. Pick up three parcels,
dodge the patrol drones, beat the clock — and mind how you treat Mira, the night
dispatcher: her trust in you, and your choices after every drop, decide how the night ends.

## How to run

No build step, no server, no dependencies. Either:

- Open `index.html` in any modern browser, **or**
- Serve the folder statically, e.g. `python3 -m http.server` and visit the page
  (this is also exactly how it runs on GitHub Pages).

## Controls

- **Drive:** WASD or arrow keys (on-screen touch pad on mobile)
- **Pick up / deliver:** drive onto the glowing marker — no button needed
- **Dialogue choices:** click / tap a choice when Mira checks in after a delivery
- **Restart:** "Drive again" button on the end screen

## How to play

1. Drive to the yellow **PICK UP** marker, then to the green **DROP** marker.
2. Patrol drones bounce you and cost reputation; speeding and collisions make
   Mira progressively less polite (watch the dispatch line at the top).
3. After each of the first two deliveries Mira offers a choice:
   **rush** (gain +10s on the clock, lose trust) or **run it clean** (gain trust).
4. Finish all 3 deliveries before the 4-minute clock ends. Your ending —
   *Harbour Legend*, *Chaos Courier* or *Steady Echo* — depends on your
   reputation, collisions and choices. Run out of time and the shift is lost.

## Project structure

| File | What it is |
|---|---|
| `index.html` | Page, overlays (start / dialogue / end screens), touch pad |
| `style.css` | Neon styling |
| `game.js` | Browser layer: Canvas rendering, input, main loop, city layout |
| `logic.js` | Pure game rules: state machine, delivery tracking, collision maths, dispatcher system, endings. No DOM — loads in Node for tests |
| `logic.test.js` | Node unit tests (`node --test`, zero dependencies) |

## How AI was used

Honest breakdown, as the hackathon asks:

- **AI-assisted development:** the code and the unit tests in this repo were
  written with the help of an AI coding assistant and reviewed/tested by running
  them (`node --test`, all passing).
- **AI inside the game:** the dispatcher, Mira, is a deterministic in-game
  rule system (in `logic.js`): she tracks collisions, speed, delivery progress
  and your dialogue choices, changes mood across five bands (proud → furious),
  comments accordingly, and steers the run toward one of three endings.
  It needs no network, no API key and no runtime cost — judges can always play.
- **Planned, not yet present:** pre-generated ElevenLabs voice lines for Mira
  (text-to-speech clips shipped as static audio) are planned if a Creator code
  is granted through the hackathon. **No voice lines are in this build yet** —
  all dialogue is currently on-screen text.
- **Assets:** everything is drawn in code with Canvas (city, van, drones,
  markers). No third-party art, audio, text or game assets are used, and
  nothing is copied from any existing game.
