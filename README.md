# Sunset Strikers

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/skyblue-girl/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/skyblue-girl/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Sunset Strikers is a 5-a-side street soccer game that plays offline in a desktop browser from its own files. Sunset Strikers (amber) take on Harbour City (teal) in a two-minute match under the lights: pass, press, sprint on a stamina budget, shoot — and watch the shot rise, the crowd jump, and the scoreboard tell the story.

## How it plays

- **Move** with WASD or the arrow keys. **Shift** sprints while your stamina lasts; it drains fast and needs to recover past a quarter before you can sprint again.
- **Space** passes to the teammate best placed in the direction you are moving; **K** shoots at the goal, and a **mouse click** shoots toward the pointer.
- **P** pauses, **Enter** kicks off and plays again after full time. The match is two minutes, and it always ends: the clock runs only while the ball is live, and full time brings a result screen with the final score and your best winning margin (kept in local storage).
- The ball is a free physics object: it rolls, bounces off the rebound walls, and a shot lifts it into the air — high over the bar it rattles the woodwork and comes back; low and true it beats the keeper. A close defender can win it back with a sustained press, and the keeper shadows the ball on the line and dives at shots that come near.
- Control follows the ball: when your side wins it back, the ring moves to the home player nearest the ball. The away side plays for real — it presses in twos, lays the ball off under pressure, and shoots when it gets a sight of goal.

## What is in the game

- `game/index.html` — the page; `game/src/main.js` boots the loop and the screens.
- `game/src/world.js` — the match: players, ball physics, possession, tackles, keeper saves, goals, clock.
- `game/src/render.js` — everything seen: striped pitch, goals with nets, the crowd, the players, the ball with its shadow and trail, the scoreboard and the screens.
- `game/src/input.js` — keyboard and mouse, with pass and shoot as one-shot actions.
- `game/src/audio.js` — all sound is synthesised in WebAudio: kick thump, referee's whistle, crowd bed that roars on a goal. No audio files.
- `game/src/shots.js` — the four screenshot scenes, each staged by replaying the real rules from a seed.
- `game/src/config.js` — every tuning number in one place. `game/src/random.js` — the seeded generator.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

## Run it

Serve the game folder with any static server and open `game/index.html`, for example:

```sh
python3 -m http.server 8080 --directory game
```

then open http://localhost:8080. No network, no accounts, nothing leaves the browser.

## Screenshots

The four screenshots are real renders of the game's own code, staged from a seed through `?shot=`:

1. `1-start.jpg` — kick-off, the title screen over the formation
2. `2-play.jpg` — open play, the ball moving up the pitch
3. `3-goal.jpg` — a goal, the crowd on its feet
4. `4-end.jpg` — full time, the final score

## License

MIT — see `LICENSE`.
