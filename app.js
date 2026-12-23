/* =========================================================
   CALC-3D — Safe Expression Parser, Audio Synth & 3D Orbit
   ========================================================= */

(() => {
  'use strict';

  /* ---------- DOM References ---------- */
  const html = document.documentElement;
  const viewport = document.getElementById('viewport');
  const rig = document.getElementById('calc-rig');
  const floorShadow = document.getElementById('floor-shadow');
  const frontSheen = document.getElementById('front-sheen');
  const displayGlare = document.getElementById('display-glare');
  const displayScreen = document.getElementById('display-screen');
  const displayValue = document.getElementById('display-value');
  const displayExpr = document.getElementById('display-expr');
  const displayOp = document.getElementById('display-op');
  const angleBadge = document.getElementById('angle-badge');
  const copyBadge = document.getElementById('copy-badge');
  const keyAngleLabel = document.querySelector('#key-angle .key-label');
  const powerLed = document.getElementById('power-led');
  const sciPanel = document.getElementById('sci-panel');
  const btnSnake = document.getElementById('btn-snake');
  const btnSci = document.getElementById('btn-sci');
  const btnSound = document.getElementById('btn-sound');
  const btnHistory = document.getElementById('btn-history');
  const btnClearHistory = document.getElementById('btn-clear-history');
  const btnFlip = document.getElementById('btn-flip');
  const tapeDrawer = document.getElementById('tape-drawer');
  const tapeList = document.getElementById('tape-list');
  const snakeStage = document.getElementById('snake-stage');
  const snakeCanvas = document.getElementById('snake-canvas');
  const snakeScoreEl = document.getElementById('snake-score');
  const snakeBestEl = document.getElementById('snake-best');
  const snakeStateEl = document.getElementById('snake-state');
  const snakeHintEl = document.getElementById('snake-hint');
  const sctx = snakeCanvas.getContext('2d');

  /* ---------- Mechanical Switch Audio Synth ---------- */
  let soundEnabled = true;
  let audioCtx = null;

  function ensureAudio() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playClick(kind = 'num') {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    const profiles = {
      num:  { f0: 210, f1: 72,  dur: 0.048, peak: 0.14, type: 'triangle' },
      op:   { f0: 280, f1: 96,  dur: 0.056, peak: 0.15, type: 'triangle' },
      eq:   { f0: 360, f1: 118, dur: 0.075, peak: 0.19, type: 'sine' },
      func: { f0: 170, f1: 58,  dur: 0.058, peak: 0.14, type: 'square' },
      sci:  { f0: 320, f1: 130, dur: 0.042, peak: 0.10, type: 'triangle' }
    };
    const p = profiles[kind] || profiles.num;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);

    osc.type = p.type;
    osc.frequency.setValueAtTime(p.f0, now);
    osc.frequency.exponentialRampToValueAtTime(p.f1, now + p.dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(p.peak, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + p.dur + 0.01);
  }

  function pulseLed() {
    powerLed.classList.remove('pulse');
    void powerLed.offsetWidth;
    powerLed.classList.add('pulse');
    setTimeout(() => powerLed.classList.remove('pulse'), 140);
  }

  function playTone(freqStart, freqEnd, dur, type = 'square', peak = 0.11, delay = 0) {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;
    const t0 = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.015);
  }

  /* ---------- Built-in LCD Snake Game ---------- */
  const SNAKE_COLS = 22;
  const SNAKE_ROWS = 12;
  const SNAKE_CELL = 10;
  const SNAKE_PALETTES = {
    braun:    { bg: 'rgba(155, 178, 138, 0.25)', dot: 'rgba(28, 38, 24, 0.10)', body: '#24301f', head: '#141d11', food: '#d65010', bonus: '#141d11', text: '#1c2618' },
    obsidian: { bg: 'rgba(8, 10, 14, 0.45)',     dot: 'rgba(255, 175, 102, 0.08)', body: '#ff9b42', head: '#ffd0a1', food: '#ff5e5e', bonus: '#fff0d6', text: '#ffaf66' },
    mint:     { bg: 'rgba(110, 198, 178, 0.22)', dot: 'rgba(15, 47, 43, 0.11)', body: '#12423c', head: '#0a2622', food: '#e0483c', bonus: '#0a2622', text: '#0f2f2b' }
  };

  let savedBest = 0;
  try { savedBest = Number(localStorage.getItem('calc3d_snake_best')) || 0; } catch {}

  const snake = {
    active: false,
    mode: 'ready', // 'ready' | 'playing' | 'paused' | 'gameover'
    body: [],
    dir: { x: 1, y: 0 },
    dirQueue: [],
    food: { x: 16, y: 6 },
    bonus: null,   // { x, y, life }
    applesEaten: 0,
    score: 0,
    best: savedBest,
    timer: null,
    flash: 0
  };

  function getSnakePalette() {
    return SNAKE_PALETTES[html.getAttribute('data-theme')] || SNAKE_PALETTES.braun;
  }

  function pad3(n) {
    return String(Math.min(999, Math.max(0, n))).padStart(3, '0');
  }

  function updateSnakeHud() {
    snakeScoreEl.textContent = `SCR ${pad3(snake.score)}`;
    snakeBestEl.textContent = `HI ${pad3(snake.best)}`;
    if (snake.mode === 'ready') {
      snakeStateEl.textContent = 'SNAKE';
      snakeHintEl.textContent = '8↑ 2↓ 4← 6→ · = PLAY';
    } else if (snake.mode === 'playing') {
      snakeStateEl.textContent = 'RUN';
      snakeHintEl.textContent = '= PAUSE · AC EXIT';
    } else if (snake.mode === 'paused') {
      snakeStateEl.textContent = 'PAUSE';
      snakeHintEl.textContent = '= RESUME · AC EXIT';
    } else {
      snakeStateEl.textContent = 'OVER';
      snakeHintEl.textContent = '= RETRY · AC EXIT';
    }
  }

  function randomEmptyCell() {
    const occupied = new Set(snake.body.map(s => `${s.x},${s.y}`));
    if (snake.food) occupied.add(`${snake.food.x},${snake.food.y}`);
    if (snake.bonus) occupied.add(`${snake.bonus.x},${snake.bonus.y}`);
    const free = [];
    for (let y = 0; y < SNAKE_ROWS; y++) {
      for (let x = 0; x < SNAKE_COLS; x++) {
        const key = `${x},${y}`;
        if (!occupied.has(key)) free.push({ x, y });
      }
    }
    if (!free.length) return { x: 0, y: 0 };
    return free[Math.floor(Math.random() * free.length)];
  }

  function resetSnakeBoard() {
    snake.body = [
      { x: 9, y: 6 },
      { x: 8, y: 6 },
      { x: 7, y: 6 },
      { x: 6, y: 6 }
    ];
    snake.dir = { x: 1, y: 0 };
    snake.dirQueue = [];
    snake.bonus = null;
    snake.applesEaten = 0;
    snake.score = 0;
    snake.flash = 0;
    snake.food = randomEmptyCell();
    updateSnakeHud();
    drawSnake();
  }

  function stopSnakeLoop() {
    if (snake.timer) {
      clearTimeout(snake.timer);
      snake.timer = null;
    }
  }

  function scheduleSnakeTick() {
    stopSnakeLoop();
    if (!snake.active || snake.mode !== 'playing') return;
    const delay = Math.max(68, 158 - snake.score * 3);
    snake.timer = setTimeout(stepSnake, delay);
  }

  function saveSnakeBest() {
    if (snake.score > snake.best) {
      snake.best = snake.score;
      try { localStorage.setItem('calc3d_snake_best', String(snake.best)); } catch {}
    }
  }

  function queueSnakeDir(nx, ny) {
    if (!snake.active) return;
    if (snake.mode === 'ready' || snake.mode === 'gameover') {
      if (snake.mode === 'gameover') resetSnakeBoard();
      snake.mode = 'playing';
      updateSnakeHud();
      scheduleSnakeTick();
    } else if (snake.mode === 'paused') {
      snake.mode = 'playing';
      updateSnakeHud();
      scheduleSnakeTick();
    }
    const last = snake.dirQueue.length ? snake.dirQueue[snake.dirQueue.length - 1] : snake.dir;
    if ((nx === -last.x && ny === -last.y) || (nx === last.x && ny === last.y)) return;
    if (snake.dirQueue.length < 2) snake.dirQueue.push({ x: nx, y: ny });
  }

  function toggleSnakePlayPause() {
    if (!snake.active) return;
    if (snake.mode === 'ready') {
      snake.mode = 'playing';
      playTone(420, 620, 0.08, 'square', 0.09);
      scheduleSnakeTick();
    } else if (snake.mode === 'playing') {
      snake.mode = 'paused';
      stopSnakeLoop();
      playTone(300, 220, 0.07, 'square', 0.08);
    } else if (snake.mode === 'paused') {
      snake.mode = 'playing';
      playTone(360, 520, 0.07, 'square', 0.08);
      scheduleSnakeTick();
    } else if (snake.mode === 'gameover') {
      resetSnakeBoard();
      snake.mode = 'playing';
      playTone(420, 660, 0.08, 'square', 0.09);
      scheduleSnakeTick();
    }
    updateSnakeHud();
    drawSnake();
  }

  function stepSnake() {
    if (!snake.active || snake.mode !== 'playing') return;

    if (snake.dirQueue.length) {
      snake.dir = snake.dirQueue.shift();
    }

    const head = snake.body[0];
    const next = { x: head.x + snake.dir.x, y: head.y + snake.dir.y };

    // Wall collision
    if (next.x < 0 || next.x >= SNAKE_COLS || next.y < 0 || next.y >= SNAKE_ROWS) {
      triggerGameOver();
      return;
    }

    // Self collision (allow moving into tail if tail is moving away)
    const willEatFood = next.x === snake.food.x && next.y === snake.food.y;
    const willEatBonus = snake.bonus && next.x === snake.bonus.x && next.y === snake.bonus.y;
    const checkLen = willEatFood || willEatBonus ? snake.body.length : snake.body.length - 1;
    for (let i = 0; i < checkLen; i++) {
      if (snake.body[i].x === next.x && snake.body[i].y === next.y) {
        triggerGameOver();
        return;
      }
    }

    snake.body.unshift(next);

    if (willEatFood) {
      snake.applesEaten += 1;
      snake.score += 1;
      saveSnakeBest();
      playTone(540, 880, 0.075, 'square', 0.09);
      snake.food = randomEmptyCell();
      if (snake.applesEaten % 5 === 0 && !snake.bonus) {
        const b = randomEmptyCell();
        snake.bonus = { x: b.x, y: b.y, life: 42 };
      }
    } else if (willEatBonus) {
      snake.score += 3;
      saveSnakeBest();
      snake.bonus = null;
      playTone(620, 1080, 0.08, 'square', 0.1);
      playTone(840, 1280, 0.09, 'square', 0.1, 0.07);
    } else {
      snake.body.pop();
    }

    if (snake.bonus) {
      snake.bonus.life -= 1;
      if (snake.bonus.life <= 0) snake.bonus = null;
    }

    updateSnakeHud();
    drawSnake();
    scheduleSnakeTick();
  }

  function triggerGameOver() {
    snake.mode = 'gameover';
    snake.flash = 1;
    saveSnakeBest();
    stopSnakeLoop();
    playTone(260, 180, 0.1, 'sawtooth', 0.12, 0);
    playTone(190, 120, 0.12, 'sawtooth', 0.12, 0.1);
    playTone(135, 72, 0.2, 'sawtooth', 0.12, 0.22);
    updateSnakeHud();
    drawSnake();
    setTimeout(() => { snake.flash = 0; if (snake.active) drawSnake(); }, 180);
  }

  function drawSnake() {
    const p = getSnakePalette();
    sctx.clearRect(0, 0, snakeCanvas.width, snakeCanvas.height);

    // Subtle LCD pixel grid background
    sctx.fillStyle = p.bg;
    sctx.fillRect(0, 0, snakeCanvas.width, snakeCanvas.height);

    sctx.fillStyle = p.dot;
    for (let y = 0; y < SNAKE_ROWS; y++) {
      for (let x = 0; x < SNAKE_COLS; x++) {
        sctx.fillRect(x * SNAKE_CELL + 4, y * SNAKE_CELL + 4, 2, 2);
      }
    }

    // Food (chunky retro pixel apple)
    if (snake.food) {
      const fx = snake.food.x * SNAKE_CELL;
      const fy = snake.food.y * SNAKE_CELL;
      sctx.fillStyle = p.food;
      sctx.fillRect(fx + 2, fy + 2, 6, 6);
      sctx.fillRect(fx + 4, fy + 1, 2, 8);
      sctx.fillRect(fx + 1, fy + 4, 8, 2);
    }

    // Bonus pulsing diamond fruit
    if (snake.bonus && Math.floor(snake.bonus.life / 2) % 2 === 0) {
      const bx = snake.bonus.x * SNAKE_CELL;
      const by = snake.bonus.y * SNAKE_CELL;
      sctx.fillStyle = p.bonus;
      sctx.fillRect(bx + 1, by + 1, 8, 8);
      sctx.fillStyle = p.food;
      sctx.fillRect(bx + 3, by + 3, 4, 4);
    }

    // Snake body segments
    for (let i = snake.body.length - 1; i >= 0; i--) {
      const seg = snake.body[i];
      const sx = seg.x * SNAKE_CELL;
      const sy = seg.y * SNAKE_CELL;
      sctx.fillStyle = i === 0 ? p.head : p.body;
      sctx.fillRect(sx + 1, sy + 1, SNAKE_CELL - 2, SNAKE_CELL - 2);
      if (i === 0) {
        // Tiny eyes on head facing direction
        sctx.fillStyle = p.bg;
        if (snake.dir.x !== 0) {
          const ex = snake.dir.x > 0 ? sx + 6 : sx + 2;
          sctx.fillRect(ex, sy + 2, 2, 2);
          sctx.fillRect(ex, sy + 6, 2, 2);
        } else {
          const ey = snake.dir.y > 0 ? sy + 6 : sy + 2;
          sctx.fillRect(sx + 2, ey, 2, 2);
          sctx.fillRect(sx + 6, ey, 2, 2);
        }
      }
    }

    // Flash on crash
    if (snake.flash) {
      sctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      sctx.fillRect(0, 0, snakeCanvas.width, snakeCanvas.height);
    }

    // Crisp overlay banner for ready / paused / gameover
    if (snake.mode === 'ready' || snake.mode === 'paused' || snake.mode === 'gameover') {
      sctx.fillStyle = html.getAttribute('data-theme') === 'obsidian'
        ? 'rgba(10, 12, 16, 0.76)'
        : 'rgba(225, 236, 222, 0.78)';
      sctx.fillRect(34, 38, 152, 44);
      sctx.strokeStyle = p.text;
      sctx.lineWidth = 1.5;
      sctx.strokeRect(34, 38, 152, 44);

      sctx.fillStyle = p.text;
      sctx.font = 'bold 13px ui-monospace, Consolas, monospace';
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      const title = snake.mode === 'ready' ? 'SNAKE' : snake.mode === 'paused' ? 'PAUSED' : 'GAME OVER';
      const sub = snake.mode === 'ready' ? 'PRESS = TO START' : snake.mode === 'paused' ? 'PRESS = TO RESUME' : `SCORE ${snake.score} · RETRY =`;
      sctx.fillText(title, 110, 53);
      sctx.font = '600 9px ui-monospace, Consolas, monospace';
      sctx.fillText(sub, 110, 69);
    }
  }

  function setSnakeActive(on) {
    snake.active = on;
    html.classList.toggle('snake-open', on);
    btnSnake.classList.toggle('active', on);
    snakeStage.setAttribute('aria-hidden', String(!on));
    displayScreen.title = on ? 'Click to start / pause Snake' : 'Click to copy result';

    if (on) {
      snake.mode = 'ready';
      resetSnakeBoard();
      playTone(360, 540, 0.07, 'square', 0.08);
      playTone(540, 720, 0.09, 'square', 0.08, 0.07);
    } else {
      stopSnakeLoop();
      updateDisplay();
      playTone(440, 280, 0.07, 'square', 0.08);
    }
  }

  /* ---------- Safe Arithmetic Expression Parser ---------- */
  // Supports +, -, *, /, ^, parentheses, unary minus, decimals
  const OP_PRECEDENCE = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3, 'u-': 4 };
  const OP_RIGHT_ASSOC = { '^': true, 'u-': true };
  const OP_SYMBOL = { '+': '+', '-': '−', '*': '×', '/': '÷', '^': '^' };

  function cleanNumber(n) {
    if (!Number.isFinite(n)) return n;
    // Eliminate IEEE-754 drift like 0.1 + 0.2 = 0.30000000000000004
    const rounded = Number(n.toPrecision(12));
    return Object.is(rounded, -0) ? 0 : rounded;
  }

  function formatDisplay(raw) {
    if (raw === 'Error') return 'Error';
    const str = String(raw);
    if (str.includes('e') || str.includes('E')) return str;
    const neg = str.startsWith('-');
    const unsigned = neg ? str.slice(1) : str;
    const [intPart, decPart] = unsigned.split('.');
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const result = decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
    return neg ? `-${result}` : result;
  }

  function numToString(n) {
    if (!Number.isFinite(n)) return 'Error';
    const c = cleanNumber(n);
    if (Math.abs(c) >= 1e12 || (c !== 0 && Math.abs(c) < 1e-8)) {
      return c.toExponential(6).replace(/\.?0+e/, 'e');
    }
    return String(c);
  }

  function evalExpression(expr) {
    // Tokenize
    const tokens = [];
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (ch === ' ') { i++; continue; }
      if (/[0-9.]/.test(ch)) {
        let num = '';
        while (i < expr.length && /[0-9.eE]/.test(expr[i])) {
          if ((expr[i] === 'e' || expr[i] === 'E') && (expr[i + 1] === '+' || expr[i + 1] === '-')) {
            num += expr[i] + expr[i + 1];
            i += 2;
            continue;
          }
          num += expr[i++];
        }
        const parsed = Number(num);
        if (!Number.isFinite(parsed)) return NaN;
        tokens.push({ type: 'num', value: parsed });
        continue;
      }
      if (ch === '(' || ch === ')') {
        tokens.push({ type: 'paren', value: ch });
        i++;
        continue;
      }
      if (ch in OP_PRECEDENCE) {
        const prev = tokens[tokens.length - 1];
        const isUnary = ch === '-' && (!prev || prev.type === 'op' || (prev.type === 'paren' && prev.value === '('));
        if (isUnary) {
          tokens.push({ type: 'op', value: 'u-' });
        } else {
          tokens.push({ type: 'op', value: ch });
        }
        i++;
        continue;
      }
      return NaN;
    }

    // Shunting-yard to RPN
    const output = [];
    const ops = [];
    for (const t of tokens) {
      if (t.type === 'num') {
        output.push(t);
      } else if (t.type === 'op') {
        while (ops.length) {
          const top = ops[ops.length - 1];
          if (top.type !== 'op') break;
          const pTop = OP_PRECEDENCE[top.value];
          const pCur = OP_PRECEDENCE[t.value];
          if (pTop > pCur || (pTop === pCur && !OP_RIGHT_ASSOC[t.value])) {
            output.push(ops.pop());
          } else {
            break;
          }
        }
        ops.push(t);
      } else if (t.value === '(') {
        ops.push(t);
      } else if (t.value === ')') {
        while (ops.length && ops[ops.length - 1].value !== '(') {
          output.push(ops.pop());
        }
        if (!ops.length) return NaN;
        ops.pop();
      }
    }
    while (ops.length) {
      const top = ops.pop();
      if (top.type === 'paren') return NaN;
      output.push(top);
    }

    // Evaluate RPN
    const stack = [];
    for (const t of output) {
      if (t.type === 'num') {
        stack.push(t.value);
      } else if (t.value === 'u-') {
        if (stack.length < 1) return NaN;
        stack.push(-stack.pop());
      } else {
        if (stack.length < 2) return NaN;
        const b = stack.pop();
        const a = stack.pop();
        switch (t.value) {
          case '+': stack.push(a + b); break;
          case '-': stack.push(a - b); break;
          case '*': stack.push(a * b); break;
          case '/': if (b === 0) return Infinity; stack.push(a / b); break;
          case '^': stack.push(Math.pow(a, b)); break;
          default: return NaN;
        }
      }
    }
    return stack.length === 1 ? cleanNumber(stack[0]) : NaN;
  }

  /* ---------- Calculator State ---------- */
  const state = {
    current: '0',
    expr: '',           // accumulated raw expression when chaining or using parens
    pendingOp: null,
    waitingForNew: false,
    lastRepeat: null,   // { op, operand } for repeated "=" presses
    lastDisplayExpr: '',
    angleMode: 'DEG',
    error: false,
    history: []
  };

  function updateDisplay() {
    const shown = state.error ? 'Error' : formatDisplay(state.current);
    displayValue.textContent = shown;
    displayValue.classList.remove('compact', 'tiny');
    if (shown.length > 13) displayValue.classList.add('tiny');
    else if (shown.length > 9) displayValue.classList.add('compact');

    const prettyExpr = (state.expr || state.lastDisplayExpr)
      .replace(/\*/g, '×')
      .replace(/\//g, '÷')
      .replace(/-/g, '−');
    displayExpr.textContent = prettyExpr || '\u00a0';
    displayOp.textContent = state.pendingOp ? OP_SYMBOL[state.pendingOp] : '';

    angleBadge.textContent = state.angleMode;
    keyAngleLabel.textContent = state.angleMode;

    // Highlight active operator key
    document.querySelectorAll('.key-op').forEach(btn => {
      btn.classList.toggle('op-active', btn.dataset.op === state.pendingOp && state.waitingForNew);
    });
  }

  function addHistory(exprText, resultStr) {
    const pretty = exprText
      .replace(/\*/g, '×')
      .replace(/\//g, '÷')
      .replace(/-/g, '−');
    state.history.unshift({ expr: pretty, result: resultStr });
    if (state.history.length > 40) state.history.pop();
    renderHistory();
  }

  function renderHistory() {
    if (!state.history.length) {
      tapeList.innerHTML = '<div class="tape-empty">No calculations yet.</div>';
      return;
    }
    tapeList.innerHTML = '';
    for (const item of state.history) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tape-item';
      btn.innerHTML = `<div class="tape-item-expr"></div><div class="tape-item-res"></div>`;
      btn.querySelector('.tape-item-expr').textContent = `${item.expr} =`;
      btn.querySelector('.tape-item-res').textContent = formatDisplay(item.result);
      btn.addEventListener('click', () => {
        state.error = false;
        state.current = item.result;
        state.waitingForNew = true;
        state.lastDisplayExpr = `${item.expr} =`;
        playClick('sci');
        updateDisplay();
      });
      tapeList.appendChild(btn);
    }
  }

  function resetAll() {
    state.current = '0';
    state.expr = '';
    state.pendingOp = null;
    state.waitingForNew = false;
    state.lastRepeat = null;
    state.lastDisplayExpr = '';
    state.error = false;
    updateDisplay();
  }

  function inputDigit(d) {
    if (state.error) resetAll();
    state.lastRepeat = null;
    if (state.waitingForNew) {
      state.current = d;
      state.waitingForNew = false;
      if (state.lastDisplayExpr.endsWith('=')) state.lastDisplayExpr = '';
    } else if (state.current === '0') {
      state.current = d;
    } else if (state.current.replace('-', '').replace('.', '').length < 15) {
      state.current += d;
    }
    updateDisplay();
  }

  function inputDecimal() {
    if (state.error) resetAll();
    state.lastRepeat = null;
    if (state.waitingForNew) {
      state.current = '0.';
      state.waitingForNew = false;
      if (state.lastDisplayExpr.endsWith('=')) state.lastDisplayExpr = '';
    } else if (!state.current.includes('.')) {
      state.current += '.';
    }
    updateDisplay();
  }

  function backspace() {
    if (state.error) { resetAll(); return; }
    if (state.waitingForNew) return;
    if (state.current.length <= 1 || (state.current.length === 2 && state.current.startsWith('-'))) {
      state.current = '0';
    } else {
      state.current = state.current.slice(0, -1);
    }
    updateDisplay();
  }

  function toggleSign() {
    if (state.error || state.current === '0') return;
    state.current = state.current.startsWith('-') ? state.current.slice(1) : `-${state.current}`;
    updateDisplay();
  }

  function applyPercent() {
    if (state.error) return;
    const val = Number(state.current);
    if (!Number.isFinite(val)) return;
    state.current = numToString(val / 100);
    updateDisplay();
  }

  function inputOperator(op) {
    if (state.error) resetAll();
    state.lastRepeat = null;
    state.lastDisplayExpr = '';

    // Replace trailing operator if user switches operator before entering next digit
    if (state.waitingForNew && state.expr && /[+\-*/^]\s*$/.test(state.expr)) {
      state.expr = state.expr.replace(/[+\-*/^]\s*$/, `${op} `);
      state.pendingOp = op;
      updateDisplay();
      return;
    }

    if (state.expr.endsWith(')')) {
      state.expr += ` ${op} `;
    } else {
      state.expr += `${state.current} ${op} `;
    }
    state.pendingOp = op;
    state.waitingForNew = true;

    // Show live running preview only when parentheses are balanced and op is + or -
    const openCount = (state.expr.match(/\(/g) || []).length;
    const closeCount = (state.expr.match(/\)/g) || []).length;
    if (openCount === closeCount) {
      const partial = state.expr.replace(/[+\-*/^]\s*$/, '').trim();
      const val = evalExpression(partial);
      if (Number.isFinite(val)) state.current = numToString(val);
    }
    updateDisplay();
  }

  function inputParen(p) {
    if (state.error) resetAll();
    state.lastRepeat = null;
    state.lastDisplayExpr = '';
    if (p === '(') {
      if (!state.waitingForNew && state.expr === '' && state.current !== '0') {
        state.expr = `${state.current} * (`;
      } else {
        state.expr += '(';
      }
      state.waitingForNew = true;
    } else {
      const openCount = (state.expr.match(/\(/g) || []).length;
      const closeCount = (state.expr.match(/\)/g) || []).length;
      if (openCount > closeCount) {
        if (!state.expr.endsWith(')')) state.expr += state.current;
        state.expr += ')';
        state.waitingForNew = true;
      }
    }
    updateDisplay();
  }

  function applyScientificFn(fn) {
    if (state.error) resetAll();
    const x = Number(state.current);
    if (!Number.isFinite(x)) return;
    const rad = state.angleMode === 'DEG' ? (x * Math.PI) / 180 : x;
    let res;
    let label;

    switch (fn) {
      case 'sin':  res = Math.abs(Math.sin(rad)) < 1e-12 ? 0 : Math.sin(rad); label = `sin(${state.current})`; break;
      case 'cos':  res = Math.abs(Math.cos(rad)) < 1e-12 ? 0 : Math.cos(rad); label = `cos(${state.current})`; break;
      case 'tan':
        if (Math.abs(Math.cos(rad)) < 1e-12) { state.error = true; state.current = 'Error'; updateDisplay(); return; }
        res = Math.tan(rad);
        label = `tan(${state.current})`;
        break;
      case 'sqrt':
        if (x < 0) { state.error = true; state.current = 'Error'; updateDisplay(); return; }
        res = Math.sqrt(x);
        label = `√(${state.current})`;
        break;
      case 'sq':
        res = x * x;
        label = `(${state.current})²`;
        break;
      case 'ln':
        if (x <= 0) { state.error = true; state.current = 'Error'; updateDisplay(); return; }
        res = Math.log(x);
        label = `ln(${state.current})`;
        break;
      default:
        return;
    }

    const out = numToString(res);
    if (out === 'Error') {
      state.error = true;
      state.current = 'Error';
    } else {
      state.current = out;
      if (!state.expr) state.lastDisplayExpr = `${label} =`;
      addHistory(label, out);
      state.waitingForNew = true;
    }
    updateDisplay();
  }

  function evaluateEquals() {
    if (state.error) { resetAll(); return; }

    // Repeated equals behavior (e.g. 5 + 2 = = = => 7, 9, 11)
    if (!state.expr && state.lastRepeat) {
      const exprText = `${state.current} ${state.lastRepeat.op} ${state.lastRepeat.operand}`;
      const res = evalExpression(exprText);
      const out = numToString(res);
      if (out === 'Error') {
        state.error = true;
        state.current = 'Error';
      } else {
        state.current = out;
        state.lastDisplayExpr = `${exprText} =`;
        addHistory(exprText, out);
      }
      state.waitingForNew = true;
      updateDisplay();
      return;
    }

    if (!state.expr) return;

    let fullExpr = state.expr.trim();
    const lastOperand = state.current;
    const lastOp = state.pendingOp;

    if (/[+\-*/^]$/.test(fullExpr)) {
      fullExpr = `${fullExpr} ${state.current}`;
    } else if (!fullExpr.endsWith(')')) {
      fullExpr = `${fullExpr}${state.current}`;
    }

    // Auto-close unmatched parentheses
    const openCount = (fullExpr.match(/\(/g) || []).length;
    const closeCount = (fullExpr.match(/\)/g) || []).length;
    if (openCount > closeCount) fullExpr += ')'.repeat(openCount - closeCount);

    const res = evalExpression(fullExpr);
    const out = numToString(res);
    if (out === 'Error') {
      state.error = true;
      state.current = 'Error';
      state.lastDisplayExpr = fullExpr;
    } else {
      state.current = out;
      state.lastDisplayExpr = `${fullExpr} =`;
      addHistory(fullExpr, out);
      if (lastOp) state.lastRepeat = { op: lastOp, operand: lastOperand };
    }

    state.expr = '';
    state.pendingOp = null;
    state.waitingForNew = true;
    updateDisplay();
  }

  /* ---------- Key Binding Handlers ---------- */
  function handleKeyElement(btn) {
    pulseLed();

    if (snake.active) {
      const d = btn.dataset.digit;
      const a = btn.dataset.action;
      if (d === '8') { playClick('num'); queueSnakeDir(0, -1); return; }
      if (d === '2' || d === '5') { playClick('num'); queueSnakeDir(0, 1); return; }
      if (d === '4') { playClick('num'); queueSnakeDir(-1, 0); return; }
      if (d === '6') { playClick('num'); queueSnakeDir(1, 0); return; }
      if (a === 'equals') { playClick('eq'); toggleSnakePlayPause(); return; }
      if (a === 'clear') { playClick('func'); setSnakeActive(false); return; }
      return;
    }

    if (btn.dataset.digit !== undefined) {
      playClick('num');
      inputDigit(btn.dataset.digit);
    } else if (btn.dataset.op) {
      playClick(btn.classList.contains('key-sci') ? 'sci' : 'op');
      inputOperator(btn.dataset.op);
    } else if (btn.dataset.fn) {
      playClick('sci');
      applyScientificFn(btn.dataset.fn);
    } else if (btn.dataset.token) {
      playClick('sci');
      inputParen(btn.dataset.token);
    } else if (btn.dataset.action) {
      const a = btn.dataset.action;
      if (a === 'clear') { playClick('func'); resetAll(); }
      else if (a === 'sign') { playClick('func'); toggleSign(); }
      else if (a === 'percent') { playClick('func'); applyPercent(); }
      else if (a === 'backspace') { playClick('num'); backspace(); }
      else if (a === 'decimal') { playClick('num'); inputDecimal(); }
      else if (a === 'equals') { playClick('eq'); evaluateEquals(); }
      else if (a === 'angle') {
        playClick('sci');
        state.angleMode = state.angleMode === 'DEG' ? 'RAD' : 'DEG';
        updateDisplay();
      }
    }
  }

  document.querySelectorAll('.key-3d').forEach(btn => {
    btn.addEventListener('pointerdown', e => {
      e.stopPropagation();
      btn.classList.add('is-pressed');
    });
    btn.addEventListener('pointerup', () => btn.classList.remove('is-pressed'));
    btn.addEventListener('pointerleave', () => btn.classList.remove('is-pressed'));
    btn.addEventListener('pointercancel', () => btn.classList.remove('is-pressed'));
    btn.addEventListener('click', e => {
      e.stopPropagation();
      handleKeyElement(btn);
    });
  });

  /* ---------- Copy Display Value (or Play/Pause in Snake mode) ---------- */
  let copyTimer = null;
  displayScreen.addEventListener('click', async e => {
    e.stopPropagation();
    if (snake.active) {
      toggleSnakePlayPause();
      return;
    }
    const raw = state.error ? '' : state.current;
    if (!raw) return;
    try {
      await navigator.clipboard.writeText(raw);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = raw;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    copyBadge.classList.remove('hidden');
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => copyBadge.classList.add('hidden'), 1100);
    playClick('sci');
  });

  /* ---------- Keyboard Support ---------- */
  function flashKey(selector) {
    const el = document.querySelector(selector);
    if (!el) return null;
    el.classList.add('is-pressed');
    setTimeout(() => el.classList.remove('is-pressed'), 105);
    return el;
  }

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;

    if (snake.active) {
      if (k === 'ArrowUp' || k.toLowerCase() === 'w' || k === '8') { e.preventDefault(); flashKey('.key-3d[data-digit="8"]'); playClick('num'); queueSnakeDir(0, -1); return; }
      if (k === 'ArrowDown' || k.toLowerCase() === 's' || k === '2' || k === '5') { e.preventDefault(); flashKey('.key-3d[data-digit="2"]'); playClick('num'); queueSnakeDir(0, 1); return; }
      if (k === 'ArrowLeft' || k.toLowerCase() === 'a' || k === '4') { e.preventDefault(); flashKey('.key-3d[data-digit="4"]'); playClick('num'); queueSnakeDir(-1, 0); return; }
      if (k === 'ArrowRight' || k.toLowerCase() === 'd' || k === '6') { e.preventDefault(); flashKey('.key-3d[data-digit="6"]'); playClick('num'); queueSnakeDir(1, 0); return; }
      if (k === ' ' || k === 'Enter' || k === '=') { e.preventDefault(); flashKey('.key-3d[data-action="equals"]'); playClick('eq'); toggleSnakePlayPause(); return; }
      if (k === 'Escape') { e.preventDefault(); flashKey('.key-3d[data-action="clear"]'); setSnakeActive(false); return; }
      return;
    }

    let btn = null;

    if (/^[0-9]$/.test(k)) btn = flashKey(`.key-3d[data-digit="${k}"]`);
    else if (k === '.') btn = flashKey(`.key-3d[data-action="decimal"]`);
    else if (k === '+' || k === '-' || k === '*' || k === '/' || k === '^') btn = flashKey(`.key-3d[data-op="${k}"]`);
    else if (k === 'Enter' || k === '=') { e.preventDefault(); btn = flashKey(`.key-3d[data-action="equals"]`); }
    else if (k === 'Backspace') { e.preventDefault(); btn = flashKey(`.key-3d[data-action="backspace"]`); }
    else if (k === 'Escape' || k.toLowerCase() === 'c') btn = flashKey(`.key-3d[data-action="clear"]`);
    else if (k === '%') btn = flashKey(`.key-3d[data-action="percent"]`);
    else if (k === '(' || k === ')') btn = flashKey(`.key-3d[data-token="${k}"]`);

    if (btn) handleKeyElement(btn);
  });

  /* ---------- HUD Controls ---------- */
  document.querySelectorAll('[data-theme-btn]').forEach(btn => {
    btn.addEventListener('click', () => {
      html.setAttribute('data-theme', btn.dataset.themeBtn);
      document.querySelectorAll('[data-theme-btn]').forEach(b => b.classList.toggle('active', b === btn));
      if (snake.active) drawSnake();
      playClick('sci');
    });
  });

  btnSnake.addEventListener('click', () => {
    setSnakeActive(!snake.active);
  });

  btnSci.addEventListener('click', () => {
    const open = html.classList.toggle('sci-open');
    btnSci.classList.toggle('active', open);
    sciPanel.setAttribute('aria-hidden', String(!open));
    playClick('sci');
  });

  btnSound.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    btnSound.classList.toggle('active', soundEnabled);
    btnSound.setAttribute('aria-pressed', String(soundEnabled));
    if (soundEnabled) playClick('num');
  });
  btnSound.classList.add('active');

  btnHistory.addEventListener('click', () => {
    const open = tapeDrawer.classList.toggle('open');
    btnHistory.classList.toggle('active', open);
    playClick('sci');
  });

  btnClearHistory.addEventListener('click', () => {
    state.history = [];
    renderHistory();
    playClick('func');
  });

  /* ---------- Smooth 3D Orbit & Camera Engine ---------- */
  const cam = {
    rotX: 20,
    rotY: -18,
    zoom: 1,
    targetX: 20,
    targetY: -18,
    targetZoom: 1,
    dragging: false,
    lastX: 0,
    lastY: 0,
    pointerId: null
  };

  const PRESETS = {
    desk:  { x: 20, y: -18, z: 1.0 },
    front: { x: 0,  y: 0,   z: 1.05 },
    side:  { x: 10, y: -68, z: 1.0 },
    back:  { x: 8,  y: -180, z: 0.98 }
  };

  function setPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    cam.targetX = p.x;
    cam.targetY = p.y;
    cam.targetZoom = p.z;
    document.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('active', b.dataset.cam === name));
  }

  document.querySelectorAll('[data-cam]').forEach(btn => {
    btn.addEventListener('click', () => {
      setPreset(btn.dataset.cam);
      playClick('sci');
    });
  });

  btnFlip.addEventListener('click', () => {
    cam.targetY -= 360;
    playClick('eq');
  });

  // Orbit by dragging viewport backdrop
  viewport.addEventListener('pointerdown', e => {
    if (e.target.closest('.key-3d') || e.target.closest('.display-screen')) return;
    cam.dragging = true;
    cam.pointerId = e.pointerId;
    cam.lastX = e.clientX;
    cam.lastY = e.clientY;
    viewport.classList.add('dragging');
    viewport.setPointerCapture(e.pointerId);
    document.querySelectorAll('[data-cam]').forEach(b => b.classList.remove('active'));
  });

  viewport.addEventListener('pointermove', e => {
    if (!cam.dragging || e.pointerId !== cam.pointerId) return;
    const dx = e.clientX - cam.lastX;
    const dy = e.clientY - cam.lastY;
    cam.lastX = e.clientX;
    cam.lastY = e.clientY;
    cam.targetY += dx * 0.45;
    cam.targetX = Math.max(-78, Math.min(78, cam.targetX - dy * 0.42));
  });

  function stopDrag(e) {
    if (!cam.dragging) return;
    if (e && e.pointerId !== undefined && e.pointerId !== cam.pointerId) return;
    cam.dragging = false;
    cam.pointerId = null;
    viewport.classList.remove('dragging');
  }
  viewport.addEventListener('pointerup', stopDrag);
  viewport.addEventListener('pointercancel', stopDrag);

  // Zoom with scroll wheel
  viewport.addEventListener('wheel', e => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.07 : 0.07;
    cam.targetZoom = Math.max(0.62, Math.min(1.48, cam.targetZoom + delta));
  }, { passive: false });

  // Double-click backdrop resets to Desk view
  viewport.addEventListener('dblclick', e => {
    if (e.target.closest('.calc-rig')) return;
    setPreset('desk');
  });

  // Render loop with spring smoothing & dynamic specular sheen
  function renderFrame() {
    const ease = cam.dragging ? 0.28 : 0.11;
    cam.rotX += (cam.targetX - cam.rotX) * ease;
    cam.rotY += (cam.targetY - cam.rotY) * ease;
    cam.zoom += (cam.targetZoom - cam.zoom) * ease;

    // Gentle responsive scale on shorter viewports
    const targetH = html.classList.contains('snake-open')
      ? (html.classList.contains('sci-open') ? 694 : 600)
      : (html.classList.contains('sci-open') ? 605 : 515);
    const autoScale = Math.min(1, (window.innerHeight - 170) / targetH);
    const scale = cam.zoom * Math.max(0.62, autoScale);

    rig.style.transform = `scale(${scale.toFixed(4)}) rotateX(${cam.rotX.toFixed(2)}deg) rotateY(${cam.rotY.toFixed(2)}deg)`;

    // Dynamic soft shadow shifts with rotation
    const radY = (cam.rotY * Math.PI) / 180;
    const radX = (cam.rotX * Math.PI) / 180;
    const shadowX = Math.sin(radY) * -42;
    const shadowScale = 0.86 + Math.abs(Math.cos(radY)) * 0.22;
    floorShadow.style.transform = `translate(${shadowX.toFixed(1)}px, ${(248 * scale).toFixed(1)}px) rotateX(78deg) scale(${(shadowScale * scale).toFixed(3)})`;
    floorShadow.style.opacity = String(0.55 + Math.abs(Math.cos(radX)) * 0.28);

    // Dynamic specular highlight on glass LCD and shell
    const gx = Math.max(-28, Math.min(28, cam.rotY * 0.55));
    const gy = Math.max(-20, Math.min(20, -cam.rotX * 0.45));
    displayGlare.style.transform = `translate(${gx.toFixed(1)}px, ${gy.toFixed(1)}px)`;

    const sheenAngle = 115 + cam.rotY * 0.8 - cam.rotX * 0.5;
    frontSheen.style.background = `linear-gradient(${sheenAngle.toFixed(1)}deg, rgba(255,255,255,0.34) 0%, transparent 44%, rgba(0,0,0,0.09) 100%)`;

    requestAnimationFrame(renderFrame);
  }

  updateDisplay();
  requestAnimationFrame(renderFrame);
})();
