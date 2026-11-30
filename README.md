# KUROKO

An AI I built that plays the browser game [TankTrouble](https://tanktrouble.com) by itself.

Built by **Suhail Brahimi**. Designed on paper from May 2026, built from early June to November 2026.

**Project page:** https://schwi-roll.github.io/Kuroko/
**90-second presentation:** https://schwi-roll.github.io/Kuroko/present.html

| | |
|---|---|
| vs Laika, the game's own AI (offline, 7,200 rounds) | 7,134 wins, 6 losses |
| vs my 3 hardest test bots (9,600 rounds) | 96.4% wins |
| vs me | 40 – 1 |

Videos: [vs Laika](https://youtu.be/K7kqb7BN4sE) · [vs me](https://youtu.be/h4vbNfQQcZI)

How it works, in short: a copy of the game's physics that predicts every ricochet, a neural network that drives and shoots, and a safety check that simulates every bullet 0.6 s ahead before each move. The page has replays of real rounds with its predictions drawn in, and a storm lab where it dodges designed bullet storms.

It only ever plays local matches on my own computer, never online against other people.

This repo just hosts the project page. The bot's code is private; I'm happy to share it on request.
