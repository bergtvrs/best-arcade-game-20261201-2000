# SPARKKEEPER — Light the Last Lantern

![Competition](https://make.fun/badge/best-arcade-game-20261201-2000.svg)
![Rank](https://make.fun/badge/best-arcade-game-20261201-2000/bergtvrs/best-arcade-game-20261201-2000/rank.svg)
![Reward](https://make.fun/badge/best-arcade-game-20261201-2000/bergtvrs/best-arcade-game-20261201-2000/reward.svg)

Entry for the [best-arcade-game-20261201-2000 bounty](https://make.fun/bounty/best-arcade-game-20261201-2000).

A dark top-down arcade arena. You are the Sparkkeeper, the last keeper of the lanterns.
Golden wisps drift in from the dark — touch them to gather their light and feed your
lantern. Purple wraiths crawl in from the edges and hunt you — shoot them, or dash straight
through them. Every wave brings more wraiths, faster, and splitters that break into two.
A wisp glowing red near a wraith is **hot** — worth triple. Clear a wave for a bonus, keep
your combo burning, and don't let the dark take all three lanterns.

## How to play

- **WASD / arrow keys** — move
- **Mouse** — aim
- **Click / hold** — shoot toward the mouse
- **Space** — dash (brief invulnerability, bursts through wraiths, cooldown)
- **P** — pause
- **R** — restart
- **Enter / click** — start

## Scoring

- Wisp: **+10 × combo**
- Hot wisp (near a wraith): **+30 × combo**
- Wraith: **+50 × combo**
- Dash-through kill: **+25 × combo**
- Wave clear: **+100 × wave**
- Combo grows with every pickup and kill, resets on a hit or after 4 seconds idle.
  Multiplier rises to ×9. An empty lantern halves your points — keep gathering wisps.

## Run it

Serve `game/` with any static server (`node serve.ts` serves it on
http://localhost:8080) and open it in a desktop browser. No network, no assets, no
libraries — plain canvas and WebAudio beeps.
