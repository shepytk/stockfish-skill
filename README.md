# Stockfish Chess Coach

An AI skill for engine-backed analysis of completed chess games, positions and public Lichess game histories. Uses Stockfish 19 through UCI and python-chess. It was tested on FEN positions, PGN games and a real Lichess game.

## Files

- `SKILL.md` — skill instructions and analysis workflow.
- `scripts/analyze.py` — Stockfish analyzer for FEN, PGN or Lichess NDJSON exports.
- `scripts/setup_engine.sh` — downloads the official Stockfish 19 Linux executable into a user cache.
- `agents/openai.yaml` — skill metadata.
- `assets/icon.svg` — skill icon.

## Setup

Clone the repository and install the Python dependency in a virtual environment:

```bash
git clone https://github.com/shepytk/stockfish-skill.git
cd stockfish-skill
python3 -m venv .venv
source .venv/bin/activate
python -m pip install python-chess==1.999
```

On Linux x86-64 or ARM64, if Stockfish is not already installed:

```bash
export STOCKFISH_BIN="$(bash scripts/setup_engine.sh)"
```

Otherwise install the official Stockfish executable for your platform and set `STOCKFISH_BIN` to its path. Stockfish must identify itself as Stockfish over UCI.

## Usage

Analyze a FEN position:

```bash
python scripts/analyze.py --fen 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' --depth 18 --multipv 3
```

Analyze a completed PGN game:

```bash
python scripts/analyze.py --pgn game.pgn --player YOUR_USERNAME --depth 15
```

Download a public Lichess rapid history and screen it in batches:

```bash
curl -fL -H 'Accept: application/x-ndjson' \
  'https://lichess.org/api/games/user/YOUR_USERNAME?max=75&perfType=rapid&opening=true&moves=true&clocks=true' \
  -o games.ndjson
python scripts/analyze.py --ndjson games.ndjson --player YOUR_USERNAME \
  --seconds 0.06 --max-games 50 --output result.json
```

Use a deeper analysis for important positions. Scores are estimates; centipawn loss is not an Elo estimate or official Lichess accuracy. Use the skill for completed games and study, not live competitive assistance.

## AI skill

Use the repository's `SKILL.md` and bundled scripts when importing a skill into a compatible AI environment. Invocation and installation differ by host. The engine executes in the available runtime, not in the chat model itself.

The repository does not include player game exports, credentials, or the Stockfish engine binary. The setup script obtains Stockfish separately from its official project distribution.
