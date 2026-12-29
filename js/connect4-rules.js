// Connect Four rules. No DOM or network code, so it can be tested on its own.
export const COLS = 7;
export const ROWS = 6;

export function newGame(starter = 0) {
  return {
    starter,
    moves: [],
    cols: Array.from({ length: COLS }, () => []), // each column, bottom to top
    winner: null, // 0, 1, 'draw' or null
    line: [], // winning [col, row] pairs
  };
}

export const turnOf = (game) => (game.starter + game.moves.length) % 2;

export function canPlay(game, col) {
  return game.winner === null && Number.isInteger(col) && col >= 0 && col < COLS && game.cols[col].length < ROWS;
}

export function play(game, col) {
  if (!canPlay(game, col)) return false;
  const player = turnOf(game);
  const row = game.cols[col].length;
  game.cols[col].push(player);
  game.moves.push(col);
  game.line = findLine(game, col, row, player);
  if (game.line.length) game.winner = player;
  else if (game.moves.length === COLS * ROWS) game.winner = 'draw';
  return true;
}

function findLine(game, col, row, player) {
  const cells = [];
  for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const run = [[col, row]];
    for (const sign of [1, -1]) {
      let c = col + dc * sign;
      let r = row + dr * sign;
      while (r >= 0 && game.cols[c]?.[r] === player) {
        run.push([c, r]);
        c += dc * sign;
        r += dr * sign;
      }
    }
    if (run.length >= 4) cells.push(...run);
  }
  return cells;
}

// Rebuild a game from a move list. Returns null if any move is illegal.
export function replay(starter, moves) {
  if (!Array.isArray(moves) || moves.length > COLS * ROWS) return null;
  const game = newGame(starter);
  return moves.every((col) => play(game, col)) ? game : null;
}
