# Stockfish Coach for GitHub Pages

Run from web/ with Node 22+, npm and Python 3.

    sh build.sh
    python -m http.server 8112 -d dist

Open http://localhost:8112 and try the example. For a smoke test with the server running, install Python Playwright and its Chromium browser, then run `python smoke.py`. Set CHROMIUM to override the executable.

## Publishing later

From web/ run `sh build.sh` and copy the contents of dist/ into a clean ../docs/ directory on the publishing branch. Commit docs/ including .nojekyll, push, then select that branch and /docs in Settings → Pages → Deploy from a branch. Free personal accounts require a public repository. Review all history before making a repository public. Only the generated site needs to be hosted.

## Data and compatibility

Open one finished standard PGN or import a games JSON report produced by scripts/analyze.py. Export downloads the selected game in the same games envelope. The browser ports the Python scoring logic to JavaScript using chess.js and Stockfish.js Lite single-threaded WebAssembly. Engine versions, depth and search history can change scores. Mate transitions are ranked separately from numeric averages. The board shows the position before each move. No Python server, Lichess requests or AI commentary.

Guest history lives in memory. Creating a profile saves current reviews and downloads a secret .key file. Keep it safe and separate from shared devices. Logging in uses the file locally. History is encrypted with AES-GCM in localStorage. Keys do not sync data or restore cleared storage. Export reviews before changing devices, origins or clearing data. Exports are plaintext. Use one tab per profile to avoid overwriting changes. Browser storage is limited. Other scripts hosted on the same origin share storage, so use a trusted origin and browser. This is local unlocking, not identity verification or site access control.

Stockfish.js 17.1.0 is GPLv3. Keep the included license and corresponding source link when distributing. chess.js includes its BSD license.
