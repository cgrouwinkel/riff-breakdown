# Riff Breakdown

Film a guitar riff and get the tab, up to five fixes and a week of practice. Everything runs in the browser: clips are never uploaded.

The app is plain HTML, CSS and ES modules in the root of this repo. There is no build step, so GitHub Pages serves it as it is.

| Folder | What it holds |
| --- | --- |
| `js/` | The app. `sound.js` hears notes, `notes.js` works out string, fret and finger, `hand.js` and `neck.js` watch the picture, `coach.js` writes the fixes and the plan, `draw.js` draws on the video |
| `ear/`, `hand/` | The note model and the hand model |
| `guitar-map/` | A separate small page: note finder, multi-finger strumming and saved licks. It shares nothing with the app |
| `demo/` | The example lesson, drawn and played by a computer |
| `dev/` | Tests and tools, not used by the app |

To run the tests: `cd dev && ln -s .. public`, start `python3 tools/serve.py`, then `node tests/e2e.mjs` (needs Playwright and Chrome). Some tests also need recordings that are not in this repo.

Licenses of the projects used are in `LICENSES.txt`.
