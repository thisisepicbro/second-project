(function () {
  // 1. Setup UI
  document.body.innerHTML = `
    <style>
      body { font-family: sans-serif; background: #222; color: #fff; display: flex; gap: 20px; justify-content: center; padding: 20px; }
      #board { display: grid; grid-template: repeat(8, 60px) / repeat(8, 60px); border: 4px solid #444; user-select: none; }
      .sq { display: flex; align-items: center; justify-content: center; font-size: 42px; cursor: pointer; }
      .light { background: #eeeed2; } .dark { background: #769656; }
      .sel { background: #f6f669 !important; } .hint { box-shadow: inset 0 0 0 4px rgba(0,0,0,0.25); }
      .w { color: #fff; text-shadow: 0 2px 3px #000; } .b { color: #111; }
      #panel { display: flex; flex-direction: column; gap: 10px; width: 220px; }
      select, button { padding: 8px; font-size: 14px; }
    </style>
    <div id="board"></div>
    <div id="panel">
      <h3>JS Chess</h3>
      <select id="mode">
        <option value="friend">2 Players (Friend)</option>
        <option value="david">Easy - David</option>
        <option value="andy" selected>Normal - Andy</option>
        <option value="alex">Hard - Alex</option>
        <option value="levy">Impossible - Levy</option>
      </select>
      <button id="reset">New Game</button>
      <div id="status">White's Turn</div>
    </div>
  `;

  // 2. Constants & State
  const PIECES = { wP:"♙", wN:"♘", wB:"♗", wR:"♖", wQ:"♕", wK:"♔", bP:"♟", bN:"♞", bB:"♝", bR:"♜", bQ:"♛", bK:"♚" };
  const VALS = { P: 10, N: 30, B: 30, R: 50, Q: 90, K: 900 };
  let board, turn, sel, hints, ep, castle, over;

  const $ = id => document.getElementById(id);

  function init() {
    board = [
      ["bR","bN","bB","bQ","bK","bB","bN","bR"],
      ["bP","bP","bP","bP","bP","bP","bP","bP"],
      ...Array(4).fill().map(() => Array(8).fill(null)),
      ["wP","wP","wP","wP","wP","wP","wP","wP"],
      ["wR","wN","wB","wQ","wK","wB","wN","wR"]
    ];
    turn = "w"; sel = null; hints = []; ep = null; over = false;
    castle = { wK: 1, wQ: 1, bK: 1, bQ: 1 };
    render();
  }

  // 3. Rules Engine
  const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

  function getPseudo(b, color, epSq, cr) {
    const moves = [], enemy = color === "w" ? "b" : "w";
    const slide = (r, c, dirs) => dirs.forEach(([dr, dc]) => {
      for (let nr = r + dr, nc = c + dc; inBounds(nr, nc); nr += dr, nc += dc) {
        if (!b[nr][nc]) moves.push({ from: [r, c], to: [nr, nc] });
        else { if (b[nr][nc][0] === enemy) moves.push({ from: [r, c], to: [nr, nc] }); break; }
      }
    });

    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p || p[0] !== color) continue;
      const t = p[1];

      if (t === "P") {
        const d = color === "w" ? -1 : 1, start = color === "w" ? 6 : 1;
        if (inBounds(r + d, c) && !b[r + d][c]) {
          moves.push({ from: [r, c], to: [r + d, c] });
          if (r === start && !b[r + 2 * d][c]) moves.push({ from: [r, c], to: [r + 2 * d, c], ep: [r + d, c] });
        }
        [-1, 1].forEach(dc => {
          const nr = r + d, nc = c + dc;
          if (!inBounds(nr, nc)) return;
          if (b[nr][nc]?.[0] === enemy) moves.push({ from: [r, c], to: [nr, nc] });
          else if (epSq && epSq[0] === nr && epSq[1] === nc) moves.push({ from: [r, c], to: [nr, nc], isEp: 1 });
        });
      }
      if (t === "N") [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(([dr, dc]) => {
        const nr = r + dr, nc = c + dc;
        if (inBounds(nr, nc) && b[nr][nc]?.[0] !== color) moves.push({ from: [r, c], to: [nr, nc] });
      });
      if (t === "B" || t === "Q") slide(r, c, [[-1,-1],[-1,1],[1,-1],[1,1]]);
      if (t === "R" || t === "Q") slide(r, c, [[-1,0],[1,0],[0,-1],[0,1]]);
      if (t === "K") {
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr, nc = c + dc;
          if ((dr || dc) && inBounds(nr, nc) && b[nr][nc]?.[0] !== color) moves.push({ from: [r, c], to: [nr, nc] });
        }
        const row = color === "w" ? 7 : 0;
        if (r === row && c === 4) {
          if (cr[color + "K"] && !b[row][5] && !b[row][6]) moves.push({ from: [r, c], to: [row, 6], castle: "K" });
          if (cr[color + "Q"] && !b[row][1] && !b[row][2] && !b[row][3]) moves.push({ from: [r, c], to: [row, 2], castle: "Q" });
        }
      }
    }
    return moves;
  }

  function makeMove(state, m) {
    const b = state.b.map(r => r.slice()), cr = { ...state.cr };
    const [fr, fc] = m.from, [tr, tc] = m.to, p = b[fr][fc], c = p[0];
    b[tr][tc] = (p[1] === "P" && (tr === 0 || tr === 7)) ? c + "Q" : p;
    b[fr][fc] = null;
    if (m.isEp) b[fr][tc] = null;
    if (m.castle === "K") { b[fr][5] = c + "R"; b[fr][7] = null; }
    if (m.castle === "Q") { b[fr][3] = c + "R"; b[fr][0] = null; }
    if (p[1] === "K") cr[c + "K"] = cr[c + "Q"] = 0;
    if (fr === 7 && fc === 0 || tr === 7 && tc === 0) cr.wQ = 0;
    if (fr === 7 && fc === 7 || tr === 7 && tc === 7) cr.wK = 0;
    if (fr === 0 && fc === 0 || tr === 0 && tc === 0) cr.bQ = 0;
    if (fr === 0 && fc === 7 || tr === 0 && tc === 7) cr.bK = 0;
    return { b, ep: m.ep || null, cr };
  }

  function inCheck(b, color) {
    const enemy = color === "w" ? "b" : "w";
    return getPseudo(b, enemy, null, {}).some(m => b[m.to[0]][m.to[1]] === color + "K");
  }

  function getLegal(b, color, epSq, cr) {
    return getPseudo(b, color, epSq, cr).filter(m => {
      if (m.castle && (inCheck(b, color) || inCheck(makeMove({ b, ep: epSq, cr }, { from: m.from, to: [m.from[0], m.castle === "K" ? 5 : 3] }).b, color))) return false;
      return !inCheck(makeMove({ b, ep: epSq, cr }, m).b, color);
    });
  }

  // 4. AI Bots (Minimax + Alpha-Beta)
  function evalBoard(b) {
    let score = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p) continue;
      // Material + small bonus for controlling center
      const centerBonus = (3.5 - Math.abs(3.5 - r)) + (3.5 - Math.abs(3.5 - c));
      const val = VALS[p[1]] + centerBonus;
      score += p[0] === "w" ? val : -val;
    }
    return score;
  }

  function minimax(state, depth, alpha, beta, isMax) {
    const color = isMax ? "w" : "b";
    const moves = getLegal(state.b, color, state.ep, state.cr);
    if (!depth || !moves.length) {
      if (!moves.length) return inCheck(state.b, color) ? (isMax ? -9999 : 9999) : 0;
      return evalBoard(state.b);
    }
    let best = isMax ? -Infinity : Infinity;
    for (const m of moves) {
      const score = minimax(makeMove(state, m), depth - 1, alpha, beta, !isMax);
      best = isMax ? Math.max(best, score) : Math.min(best, score);
      isMax ? (alpha = Math.max(alpha, best)) : (beta = Math.min(beta, best));
      if (beta <= alpha) break;
    }
    return best;
  }

  function botTurn() {
    const mode = $("mode").value;
    if (mode === "friend" || turn === "w" || over) return;

    const bots = {
      david: { depth: 1, blunder: 0.5 }, // Easy
      andy:  { depth: 2, blunder: 0.2 }, // Normal
      alex:  { depth: 3, blunder: 0.0 }, // Hard
      levy:  { depth: 4, blunder: 0.0 }  // Impossible
    };
    const cfg = bots[mode];
    const moves = getLegal(board, "b", ep, castle);
    if (!moves.length) return;

    let chosen = moves[Math.floor(Math.random() * moves.length)];
    if (Math.random() >= cfg.blunder) {
      let bestScore = Infinity;
      for (const m of moves) {
        const score = minimax(makeMove({ b: board, ep, cr: castle }, m), cfg.depth - 1, -Infinity, Infinity, true);
        if (score < bestScore) { bestScore = score; chosen = m; }
      }
    }
    playMove(chosen);
  }

  // 5. Game Flow & Rendering
  function playMove(m) {
    const next = makeMove({ b: board, ep, cr: castle }, m);
    board = next.b; ep = next.ep; castle = next.cr;
    turn = turn === "w" ? "b" : "w";
    sel = null; hints = [];
    render();
    if (!over && $("mode").value !== "friend" && turn === "b") setTimeout(botTurn, 150);
  }

  function onClick(r, c) {
    if (over || ($("mode").value !== "friend" && turn === "b")) return;
    const move = hints.find(m => m.to[0] === r && m.to[1] === c);
    if (move) return playMove(move);

    if (board[r][c]?.[0] === turn) {
      sel = [r, c];
      hints = getLegal(board, turn, ep, castle).filter(m => m.from[0] === r && m.from[1] === c);
    } else {
      sel = null; hints = [];
    }
    render();
  }

  function render() {
    const legal = getLegal(board, turn, ep, castle);
    const check = inCheck(board, turn);
    if (!legal.length) {
      over = true;
      $("status").textContent = check ? `Checkmate! ${turn === "w" ? "Black" : "White"} wins!` : "Stalemate!";
    } else {
      $("status").textContent = `${turn === "w" ? "White" : "Black"}'s Turn${check ? " (Check!)" : ""}`;
    }

    $("board").innerHTML = "";
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const sq = document.createElement("div");
      const p = board[r][c];
      sq.className = `sq ${(r + c) % 2 ? "dark" : "light"} ${p ? p[0] : ""}`;
      if (sel && sel[0] === r && sel[1] === c) sq.classList.add("sel");
      if (hints.some(m => m.to[0] === r && m.to[1] === c)) sq.classList.add("hint");
      if (p) sq.textContent = PIECES[p];
      sq.onclick = () => onClick(r, c);
      $("board").appendChild(sq);
    }
  }

  $("reset").onclick = init;
  $("mode").onchange = init;
  init();
})();
