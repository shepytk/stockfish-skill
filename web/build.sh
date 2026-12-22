set -eu
npm ci --ignore-scripts --no-audit --no-fund
mkdir -p dist
cp index.html *.js node_modules/chess.js/dist/esm/chess.js node_modules/stockfish/src/*lite-single* node_modules/stockfish/Copying.txt dist/
cp node_modules/chess.js/LICENSE dist/chess-license.txt
touch dist/.nojekyll
