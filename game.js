(function () {
  "use strict";

  const W = 800;
  const H = 540;
  const GROUND_Y = 478;
  const MAX_LIVES = 3;
  const DASH_COOLDOWN = 1.15;
  const MOUSE_DRAG_THRESHOLD = 12;
  const STORAGE_KEY = "snowdrift_sleigh_best_v1";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  // HUD & UI references
  const hudScore = document.getElementById("hud-score");
  const hudBest = document.getElementById("hud-best");
  const hudCombo = document.getElementById("hud-combo");
  const hudLives = document.getElementById("hud-lives");

  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const btnMute = document.getElementById("btn-mute");
  const btnDash = document.getElementById("btn-dash");
  const btnDashFill = document.getElementById("btn-dash-fill");
  const btnDashLabel = document.getElementById("btn-dash-label");
  const btnPlay = document.getElementById("btn-play");
  const btnResume = document.getElementById("btn-resume");
  const btnPauseRestart = document.getElementById("btn-pause-restart");
  const btnPlayAgain = document.getElementById("btn-play-again");

  const overlayStart = document.getElementById("overlay-start");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayGameOver = document.getElementById("overlay-gameover");
  const gameoverEyebrow = document.getElementById("gameover-eyebrow");
  const finalScore = document.getElementById("final-score");
  const finalBest = document.getElementById("final-best");
  const finalGifts = document.getElementById("final-gifts");
  const finalStreak = document.getElementById("final-streak");

  // Safe localStorage wrapper
  function loadBestScore() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed = Number.parseInt(raw || "0", 10);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch (_err) {
      return 0;
    }
  }

  function saveBestScore(value) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(value));
    } catch (_err) {
      // Ignore storage failures in restricted browsing contexts.
    }
  }

  // Lightweight synthesized sound effects via Web Audio API
  const Sound = (function () {
    let audioCtx = null;
    let muted = false;

    function ensureContext() {
      if (muted) return null;
      if (!audioCtx) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        audioCtx = new AudioCtor();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(function () {});
      }
      return audioCtx;
    }

    function tone(freq, duration, type, volume, delay, slideTo) {
      const ac = ensureContext();
      if (!ac) return;
      const now = ac.currentTime + (delay || 0);
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type || "triangle";
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume || 0.12, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

    return {
      isMuted: function () {
        return muted;
      },
      toggleMute: function () {
        muted = !muted;
        return muted;
      },
      catchGift: function (streak) {
        const idx = Math.min(scale.length - 1, Math.max(0, (streak - 1) % scale.length));
        const freq = scale[idx];
        tone(freq, 0.14, "triangle", 0.13, 0);
        tone(freq * 1.5, 0.1, "sine", 0.07, 0.03);
      },
      catchStar: function () {
        tone(659.25, 0.12, "triangle", 0.13, 0);
        tone(880.0, 0.14, "triangle", 0.13, 0.05);
        tone(1318.51, 0.22, "sine", 0.14, 0.1);
      },
      catchCocoa: function () {
        tone(440, 0.12, "sine", 0.12, 0);
        tone(554.37, 0.14, "sine", 0.12, 0.06);
        tone(659.25, 0.2, "triangle", 0.12, 0.12);
      },
      hitIcicle: function () {
        tone(220, 0.18, "sawtooth", 0.13, 0, 75);
        tone(145, 0.22, "square", 0.08, 0.03, 55);
      },
      missGift: function () {
        tone(240, 0.11, "sine", 0.06, 0, 160);
      },
      dash: function () {
        tone(310, 0.12, "sine", 0.08, 0, 560);
      },
      start: function () {
        tone(523.25, 0.1, "triangle", 0.1, 0);
        tone(659.25, 0.1, "triangle", 0.1, 0.06);
        tone(783.99, 0.16, "triangle", 0.11, 0.12);
      },
      gameOver: function () {
        tone(392, 0.16, "triangle", 0.12, 0);
        tone(329.63, 0.18, "triangle", 0.12, 0.13);
        tone(261.63, 0.3, "triangle", 0.13, 0.27);
      }
    };
  })();

  // Gift palettes for festive variety
  const GIFT_PALETTES = [
    { box: "#e6454d", shade: "#b82530", ribbon: "#f9d65c" },
    { box: "#2c9f6b", shade: "#1b744b", ribbon: "#ff6b6b" },
    { box: "#3c8ce7", shade: "#2563b5", ribbon: "#e8f6ff" },
    { box: "#9b5de5", shade: "#6f35b8", ribbon: "#ffd166" }
  ];

  // Static scenic elements (stars and distant pine silhouettes)
  const bgStars = Array.from({ length: 42 }, function (_, i) {
    return {
      x: ((i * 197) % (W - 24)) + 12,
      y: ((i * 89) % 245) + 14,
      r: (i % 3 === 0 ? 1.8 : 1.1),
      phase: i * 0.7
    };
  });

  const pines = [
    { x: 46, scale: 0.95 },
    { x: 108, scale: 0.7 },
    { x: 185, scale: 1.1 },
    { x: 274, scale: 0.65 },
    { x: 560, scale: 0.72 },
    { x: 640, scale: 1.05 },
    { x: 716, scale: 0.8 },
    { x: 768, scale: 1.0 }
  ];

  const ambientSnow = Array.from({ length: 68 }, function () {
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1 + Math.random() * 2.4,
      vy: 22 + Math.random() * 44,
      vx: -10 + Math.random() * 20,
      alpha: 0.3 + Math.random() * 0.55,
      wobble: Math.random() * Math.PI * 2
    };
  });

  // Game state
  const state = {
    mode: "start", // "start" | "playing" | "paused" | "gameover"
    score: 0,
    best: loadBestScore(),
    lives: MAX_LIVES,
    streak: 0,
    maxStreak: 0,
    giftsCaught: 0,
    elapsed: 0,
    paceLevel: 1,
    spawnTimer: 0.45,
    icicleTimer: 2.2,
    wind: 0,
    windTarget: 0,
    windTimer: 7,
    shakeTime: 0,
    shakeMag: 0,
    flashAlpha: 0,
    lastHeartRender: -1,
    sleigh: {
      x: W / 2,
      y: GROUND_Y - 16,
      w: 94,
      h: 34,
      vx: 0,
      tilt: 0,
      squash: 0,
      invuln: 0,
      dashTime: 0,
      dashDir: 0,
      dashCooldown: 0,
      facing: 1
    },
    items: [],
    warnings: [],
    particles: [],
    popups: []
  };

  // Input controller (seamless keyboard + pointer/touch)
  const input = {
    left: false,
    right: false,
    mode: "keyboard", // "keyboard" | "pointer"
    pointerX: W / 2,
    pointerActive: false,
    pointerDown: false,
    activePointerId: null,
    activePointerType: null,
    pointerDownClientX: 0,
    pointerDownClientY: 0,
    pointerDragged: false,
    pointerDownCanDash: false
  };

  function getMultiplier(streak) {
    if (streak >= 28) return 5;
    if (streak >= 18) return 4;
    if (streak >= 10) return 3;
    if (streak >= 5) return 2;
    return 1;
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  // Render heart icons in HUD
  function renderHearts() {
    if (state.lastHeartRender === state.lives) return;
    state.lastHeartRender = state.lives;
    hudLives.setAttribute("aria-label", state.lives + " of " + MAX_LIVES + " hearts remaining");
    hudLives.innerHTML = "";
    for (let i = 0; i < MAX_LIVES; i++) {
      const span = document.createElement("span");
      span.className = "heart " + (i < state.lives ? "full" : "empty");
      span.innerHTML =
        '<svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16" aria-hidden="true">' +
        '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>' +
        "</svg>";
      hudLives.appendChild(span);
    }
  }

  function syncHud() {
    hudScore.textContent = String(state.score);
    hudBest.textContent = String(state.best);
    const mult = getMultiplier(state.streak);
    hudCombo.textContent = "x" + mult + (state.streak >= 2 ? " (" + state.streak + ")" : "");
    renderHearts();
  }

  let lastDashReady = null;
  let lastDashPct = -1;

  function syncDashButton() {
    if (!btnDash) return;
    const ready = state.sleigh.dashCooldown <= 0;
    const pct = ready ? 1 : clamp(1 - state.sleigh.dashCooldown / DASH_COOLDOWN, 0, 1);
    const roundedPct = Math.round(pct * 200) / 200;

    if (roundedPct !== lastDashPct) {
      lastDashPct = roundedPct;
      if (btnDashFill) {
        btnDashFill.style.transform = "scaleX(" + roundedPct + ")";
      }
    }

    if (ready !== lastDashReady) {
      lastDashReady = ready;
      btnDash.classList.toggle("is-charging", !ready);
      btnDash.setAttribute("aria-disabled", String(!ready));
      if (btnDashLabel) {
        btnDashLabel.textContent = ready ? "Dash" : "Charging";
      }
    }
  }

  function clearPointerPress() {
    input.pointerDown = false;
    input.activePointerId = null;
    input.activePointerType = null;
    input.pointerDragged = false;
    input.pointerDownCanDash = false;
  }

  function setOverlays() {
    overlayStart.classList.toggle("hidden", state.mode !== "start");
    overlayPause.classList.toggle("hidden", state.mode !== "paused");
    overlayGameOver.classList.toggle("hidden", state.mode !== "gameover");
    if (btnDash) {
      btnDash.classList.toggle("hidden", state.mode !== "playing");
    }
    btnPause.textContent = state.mode === "paused" ? "Resume" : "Pause";
    btnPause.disabled = state.mode === "start" || state.mode === "gameover";
  }

  function resetRun() {
    state.score = 0;
    state.lives = MAX_LIVES;
    state.streak = 0;
    state.maxStreak = 0;
    state.giftsCaught = 0;
    state.elapsed = 0;
    state.paceLevel = 1;
    state.spawnTimer = 0.4;
    state.icicleTimer = 2.0;
    state.wind = 0;
    state.windTarget = 0;
    state.windTimer = 8;
    state.shakeTime = 0;
    state.shakeMag = 0;
    state.flashAlpha = 0;

    state.sleigh.x = W / 2;
    state.sleigh.vx = 0;
    state.sleigh.tilt = 0;
    state.sleigh.squash = 0;
    state.sleigh.invuln = 0;
    state.sleigh.dashTime = 0;
    state.sleigh.dashDir = 0;
    state.sleigh.dashCooldown = 0;

    state.items.length = 0;
    state.warnings.length = 0;
    state.particles.length = 0;
    state.popups.length = 0;

    input.pointerX = W / 2;
    clearPointerPress();
    syncHud();
    syncDashButton();
  }

  function startGame() {
    resetRun();
    state.mode = "playing";
    setOverlays();
    Sound.start();
  }

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
      clearPointerPress();
      setOverlays();
    } else if (state.mode === "paused") {
      state.mode = "playing";
      setOverlays();
    }
  }

  function triggerGameOver() {
    state.mode = "gameover";
    clearPointerPress();
    const isRecord = state.score > 0 && state.score >= state.best;
    if (state.score > state.best) {
      state.best = state.score;
      saveBestScore(state.best);
    }
    syncHud();

    finalScore.textContent = String(state.score);
    finalBest.textContent = String(state.best);
    finalGifts.textContent = String(state.giftsCaught);
    finalStreak.textContent = String(state.maxStreak);

    if (isRecord && state.score > 0) {
      gameoverEyebrow.textContent = "New High Score!";
      gameoverEyebrow.classList.add("is-record");
    } else {
      gameoverEyebrow.textContent = "Run Complete";
      gameoverEyebrow.classList.remove("is-record");
    }

    setOverlays();
    Sound.gameOver();
  }

  function triggerDash() {
    if (state.mode !== "playing") return;
    const sleigh = state.sleigh;
    if (sleigh.dashCooldown > 0 || sleigh.dashTime > 0) return;

    let dir = 0;
    if (input.mode === "pointer" && input.pointerActive && Math.abs(input.pointerX - sleigh.x) > 18) {
      dir = Math.sign(input.pointerX - sleigh.x);
    } else if (input.left && !input.right) {
      dir = -1;
    } else if (input.right && !input.left) {
      dir = 1;
    } else if (Math.abs(sleigh.vx) > 25) {
      dir = Math.sign(sleigh.vx);
    } else {
      dir = sleigh.facing || 1;
    }

    sleigh.dashDir = dir;
    sleigh.dashTime = 0.14;
    sleigh.dashCooldown = DASH_COOLDOWN;
    sleigh.facing = dir;
    syncDashButton();
    Sound.dash();

    for (let i = 0; i < 12; i++) {
      state.particles.push({
        x: sleigh.x - dir * 24 + randRange(-8, 8),
        y: sleigh.y + 10 + randRange(-5, 6),
        vx: -dir * randRange(90, 210) + randRange(-25, 25),
        vy: randRange(-65, -10),
        r: randRange(2.2, 4.5),
        color: i % 3 === 0 ? "#8be0ff" : "#ffffff",
        life: randRange(0.24, 0.45),
        maxLife: 0.45,
        gravity: 160
      });
    }
  }

  // Particle & popup helpers
  function addPopup(x, y, text, color, scale) {
    state.popups.push({
      x: clamp(x, 60, W - 60),
      y: y,
      text: text,
      color: color || "#ffffff",
      scale: scale || 1,
      life: 0.95,
      maxLife: 0.95
    });
  }

  function spawnBurst(x, y, colors, count, speedMin, speedMax) {
    for (let i = 0; i < count; i++) {
      const angle = randRange(0, Math.PI * 2);
      const speed = randRange(speedMin, speedMax);
      state.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        r: randRange(2.2, 4.6),
        color: colors[i % colors.length],
        life: randRange(0.35, 0.68),
        maxLife: 0.68,
        gravity: 240
      });
    }
  }

  // Spawning logic
  function pickSafeSpawnX(margin, minDistFromLast) {
    let x = randRange(margin, W - margin);
    const recent = state.items[state.items.length - 1];
    if (recent && Math.abs(x - recent.x) < minDistFromLast) {
      x = clamp(x + (x < W / 2 ? minDistFromLast : -minDistFromLast), margin, W - margin);
    }
    return x;
  }

  function spawnBeneficialItem() {
    const difficulty = Math.min(1, state.elapsed / 95);
    const roll = Math.random();
    const x = pickSafeSpawnX(56, 70);

    // Hot cocoa appears occasionally when the player is missing hearts
    if (state.lives < MAX_LIVES && roll < 0.11) {
      state.items.push({
        kind: "cocoa",
        x: x,
        y: -24,
        vx: randRange(-14, 14),
        vy: randRange(138, 175) + difficulty * 65,
        r: 18,
        rot: randRange(-0.1, 0.1),
        vrot: randRange(-0.8, 0.8)
      });
      return;
    }

    // Golden Star Gift
    if (roll < 0.24) {
      state.items.push({
        kind: "star",
        x: x,
        y: -26,
        vx: randRange(-22, 22),
        vy: randRange(185, 235) + difficulty * 95,
        r: 19,
        rot: 0,
        vrot: randRange(-2.4, 2.4),
        pulse: Math.random() * Math.PI * 2
      });
      return;
    }

    // Standard Wrapped Gift
    const palette = GIFT_PALETTES[Math.floor(Math.random() * GIFT_PALETTES.length)];
    state.items.push({
      kind: "gift",
      x: x,
      y: -26,
      vx: randRange(-18, 18),
      vy: randRange(140, 195) + difficulty * 95,
      r: 18,
      rot: randRange(-0.22, 0.22),
      vrot: randRange(-1.1, 1.1),
      palette: palette
    });
  }

  function scheduleIcicle() {
    const difficulty = Math.min(1, state.elapsed / 95);
    // Aim slightly near player sometimes, but keep fair spread
    let x;
    if (Math.random() < 0.42) {
      x = clamp(state.sleigh.x + randRange(-140, 140), 46, W - 46);
    } else {
      x = randRange(46, W - 46);
    }

    // Avoid overlapping an existing warning right on top of it
    for (let i = 0; i < state.warnings.length; i++) {
      if (Math.abs(state.warnings[i].x - x) < 68) {
        x = clamp(x + (x < W / 2 ? 95 : -95), 46, W - 46);
      }
    }

    state.warnings.push({
      x: x,
      timer: 0.42 - difficulty * 0.08,
      maxTimer: 0.42 - difficulty * 0.08,
      speed: randRange(235, 290) + difficulty * 130
    });
  }

  function updateAmbientSnow(dt) {
    for (let i = 0; i < ambientSnow.length; i++) {
      const f = ambientSnow[i];
      f.wobble += dt * 1.4;
      f.x += (f.vx + Math.sin(f.wobble) * 14 + state.wind * 0.55) * dt;
      f.y += f.vy * dt;
      if (f.y > H + 6) {
        f.y = -6;
        f.x = Math.random() * W;
      }
      if (f.x < -8) f.x = W + 8;
      if (f.x > W + 8) f.x = -8;
    }
  }

  function updateGame(dt) {
    updateAmbientSnow(dt);

    if (state.mode !== "playing") {
      // Gently glide sleigh idle animation on start screen
      if (state.mode === "start") {
        state.sleigh.tilt = Math.sin(performance.now() * 0.0022) * 0.03;
      }
      return;
    }

    state.elapsed += dt;
    const newPace = Math.min(6, 1 + Math.floor(state.elapsed / 20));
    if (newPace > state.paceLevel) {
      state.paceLevel = newPace;
      addPopup(W / 2, 130, "PACE " + state.paceLevel + "!", "#8be0ff", 1.2);
    }

    const difficulty = Math.min(1, state.elapsed / 95);

    // Subtle winter breeze shifts after 18s
    state.windTimer -= dt;
    if (state.windTimer <= 0) {
      state.windTimer = randRange(7, 12);
      if (state.elapsed > 15) {
        state.windTarget = Math.random() < 0.3 ? 0 : randRange(-48, 48);
      } else {
        state.windTarget = 0;
      }
    }
    state.wind += (state.windTarget - state.wind) * Math.min(1, dt * 1.3);

    // Screen shake & flash decay
    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
    }
    if (state.flashAlpha > 0) {
      state.flashAlpha = Math.max(0, state.flashAlpha - dt * 2.4);
    }

    // Update sleigh movement
    const sleigh = state.sleigh;
    if (sleigh.invuln > 0) sleigh.invuln = Math.max(0, sleigh.invuln - dt);
    if (sleigh.dashCooldown > 0) sleigh.dashCooldown = Math.max(0, sleigh.dashCooldown - dt);
    syncDashButton();
    if (sleigh.squash > 0) sleigh.squash = Math.max(0, sleigh.squash - dt * 5);

    const halfW = sleigh.w / 2;
    const minX = halfW + 14;
    const maxX = W - halfW - 14;

    if (sleigh.dashTime > 0) {
      sleigh.dashTime = Math.max(0, sleigh.dashTime - dt);
      sleigh.vx = sleigh.dashDir * 980;
      sleigh.x += sleigh.vx * dt;
    } else if (input.mode === "pointer" && input.pointerActive) {
      const targetX = clamp(input.pointerX, minX, maxX);
      const diff = targetX - sleigh.x;
      const desiredVx = clamp(diff * 15, -660, 660);
      sleigh.vx += (desiredVx - sleigh.vx) * Math.min(1, dt * 20);
      sleigh.x += sleigh.vx * dt;
      if (Math.abs(sleigh.vx) > 20) {
        sleigh.facing = Math.sign(sleigh.vx);
      }
    } else {
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const maxSpeed = 540;
      if (moveDir !== 0) {
        sleigh.vx += moveDir * 2800 * dt;
        sleigh.vx = clamp(sleigh.vx, -maxSpeed, maxSpeed);
        sleigh.facing = moveDir;
      } else {
        // Crisp snow friction
        const friction = Math.pow(0.0005, dt);
        sleigh.vx *= friction;
        if (Math.abs(sleigh.vx) < 8) sleigh.vx = 0;
      }
      sleigh.x += sleigh.vx * dt;
    }

    if (sleigh.x < minX) {
      sleigh.x = minX;
      sleigh.vx = Math.max(0, sleigh.vx);
    } else if (sleigh.x > maxX) {
      sleigh.x = maxX;
      sleigh.vx = Math.min(0, sleigh.vx);
    }

    const targetTilt = clamp(sleigh.vx / 2600, -0.16, 0.16);
    sleigh.tilt += (targetTilt - sleigh.tilt) * Math.min(1, dt * 16);

    // Runner snow spray when gliding fast
    if (Math.abs(sleigh.vx) > 190 && Math.random() < dt * 28) {
      state.particles.push({
        x: sleigh.x - Math.sign(sleigh.vx) * 28 + randRange(-6, 6),
        y: GROUND_Y - 1,
        vx: -Math.sign(sleigh.vx) * randRange(25, 75),
        vy: randRange(-50, -18),
        r: randRange(1.6, 3.2),
        color: "#e6f4ff",
        life: randRange(0.18, 0.34),
        maxLife: 0.34,
        gravity: 190
      });
    }

    // Spawn beneficial items
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnBeneficialItem();
      const baseInterval = 0.96 - difficulty * 0.44;
      state.spawnTimer = randRange(baseInterval * 0.82, baseInterval * 1.18);
    }

    // Spawn telegraphed icicles
    state.icicleTimer -= dt;
    if (state.icicleTimer <= 0) {
      scheduleIcicle();
      const baseIcicle = 1.95 - difficulty * 1.05;
      state.icicleTimer = randRange(baseIcicle * 0.8, baseIcicle * 1.25);
    }

    // Advance icicle warnings into active falling icicles
    for (let i = state.warnings.length - 1; i >= 0; i--) {
      const w = state.warnings[i];
      w.timer -= dt;
      if (w.timer <= 0) {
        state.items.push({
          kind: "icicle",
          x: w.x,
          y: -18,
          vx: 0,
          vy: w.speed,
          r: 14,
          rot: 0,
          vrot: 0
        });
        state.warnings.splice(i, 1);
      }
    }

    // Update falling items & check collisions
    const catchHalfW = sleigh.w * 0.52;
    const catchTop = sleigh.y - 18;
    const catchBottom = sleigh.y + 18;

    for (let i = state.items.length - 1; i >= 0; i--) {
      const item = state.items[i];
      const windFactor = item.kind === "icicle" ? 0.12 : 0.45;
      item.x += (item.vx + state.wind * windFactor) * dt;
      item.y += item.vy * dt;
      item.rot += item.vrot * dt;
      if (item.pulse !== undefined) item.pulse += dt * 7;

      // Soft bounce off side walls so wind never pushes gifts offscreen
      if (item.x < 24) {
        item.x = 24;
        item.vx = Math.abs(item.vx) * 0.6;
      } else if (item.x > W - 24) {
        item.x = W - 24;
        item.vx = -Math.abs(item.vx) * 0.6;
      }

      // Check collision with sleigh
      const hitPad = item.kind === "icicle" ? item.r * 0.62 : item.r * 0.95;
      const inX = Math.abs(item.x - sleigh.x) <= catchHalfW + hitPad - (item.kind === "icicle" ? 12 : 0);
      const inY = item.y + hitPad >= catchTop && item.y - hitPad <= catchBottom;

      if (inX && inY) {
        if (item.kind === "icicle") {
          if (sleigh.invuln <= 0) {
            state.lives -= 1;
            state.streak = 0;
            sleigh.invuln = 1.35;
            state.shakeTime = 0.28;
            state.shakeMag = 7;
            state.flashAlpha = 0.34;
            Sound.hitIcicle();
            spawnBurst(item.x, item.y, ["#d8f6ff", "#7bd6ff", "#ffffff"], 18, 70, 230);
            addPopup(sleigh.x, sleigh.y - 34, "OUCH! -1", "#ff6b7a", 1.15);
            syncHud();
            state.items.splice(i, 1);
            if (state.lives <= 0) {
              triggerGameOver();
              return;
            }
            continue;
          }
        } else if (item.kind === "gift" || item.kind === "star") {
          state.streak += 1;
          if (state.streak > state.maxStreak) state.maxStreak = state.streak;
          state.giftsCaught += 1;
          const mult = getMultiplier(state.streak);
          const basePts = item.kind === "star" ? 35 : 10;
          const pts = basePts * mult;
          state.score += pts;
          if (state.score > state.best) {
            state.best = state.score;
            saveBestScore(state.best);
          }
          sleigh.squash = 1;

          if (item.kind === "star") {
            Sound.catchStar();
            spawnBurst(item.x, item.y, ["#fff2a6", "#f7c948", "#ffffff"], 20, 80, 220);
            addPopup(item.x, sleigh.y - 32, "+" + pts + " STAR!", "#ffe169", 1.18);
          } else {
            Sound.catchGift(state.streak);
            spawnBurst(item.x, item.y, [item.palette.box, item.palette.ribbon, "#ffffff"], 12, 60, 175);
            const label = mult > 1 ? "+" + pts + " x" + mult : "+" + pts;
            addPopup(item.x, sleigh.y - 28, label, mult >= 3 ? "#ffd166" : "#ffffff", 1);
          }

          if (state.streak === 5 || state.streak === 10 || state.streak === 18 || state.streak === 28) {
            addPopup(sleigh.x, sleigh.y - 58, "COMBO x" + mult + "!", "#6be5b5", 1.2);
          }

          syncHud();
          state.items.splice(i, 1);
          continue;
        } else if (item.kind === "cocoa") {
          const healed = state.lives < MAX_LIVES;
          if (healed) {
            state.lives += 1;
          }
          const pts = 15 * getMultiplier(state.streak);
          state.score += pts;
          if (state.score > state.best) {
            state.best = state.score;
            saveBestScore(state.best);
          }
          sleigh.squash = 1;
          Sound.catchCocoa();
          spawnBurst(item.x, item.y, ["#ffbe86", "#ffffff", "#ff6b7a"], 16, 65, 180);
          addPopup(item.x, sleigh.y - 32, healed ? "+1 HEART!" : "+" + pts + " COCOA", "#ff9e7d", 1.15);
          syncHud();
          state.items.splice(i, 1);
          continue;
        }
      }

      // Hit snow ground
      if (item.y + item.r >= GROUND_Y + 8) {
        if (item.kind === "gift") {
          if (state.streak >= 3) {
            Sound.missGift();
            addPopup(item.x, GROUND_Y - 14, "Streak lost", "#a9c0d9", 0.9);
          }
          state.streak = 0;
          syncHud();
          spawnBurst(item.x, GROUND_Y + 4, ["#e6f4ff", "#bcd8f0"], 6, 30, 85);
        } else if (item.kind === "icicle") {
          spawnBurst(item.x, GROUND_Y + 4, ["#bfefff", "#ffffff"], 7, 40, 110);
        }
        state.items.splice(i, 1);
      }
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // Update floating score popups
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        state.popups.splice(i, 1);
        continue;
      }
      pop.y -= 42 * dt;
    }
  }

  // Drawing helpers
  function drawSky(timeSec) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    skyGrad.addColorStop(0, "#081426");
    skyGrad.addColorStop(0.55, "#112b49");
    skyGrad.addColorStop(1, "#1e4268");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle winter aurora ribbon
    ctx.save();
    ctx.globalAlpha = 0.16;
    const auroraGrad = ctx.createLinearGradient(80, 40, W - 80, 180);
    auroraGrad.addColorStop(0, "rgba(74, 222, 180, 0)");
    auroraGrad.addColorStop(0.35, "rgba(74, 222, 180, 0.75)");
    auroraGrad.addColorStop(0.68, "rgba(104, 181, 255, 0.65)");
    auroraGrad.addColorStop(1, "rgba(147, 112, 255, 0)");
    ctx.fillStyle = auroraGrad;
    ctx.beginPath();
    ctx.moveTo(0, 125);
    for (let x = 0; x <= W; x += 40) {
      const wave = Math.sin(x * 0.008 + timeSec * 0.55) * 18;
      ctx.lineTo(x, 95 + wave);
    }
    ctx.lineTo(W, 185);
    for (let x = W; x >= 0; x -= 40) {
      const wave = Math.sin(x * 0.008 + timeSec * 0.55 + 1.2) * 16;
      ctx.lineTo(x, 165 + wave);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Twinkling stars
    for (let i = 0; i < bgStars.length; i++) {
      const s = bgStars[i];
      const alpha = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(timeSec * 1.8 + s.phase));
      ctx.fillStyle = "rgba(235, 246, 255, " + alpha.toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft glowing crescent moon
    ctx.save();
    ctx.fillStyle = "rgba(255, 247, 214, 0.12)";
    ctx.beginPath();
    ctx.arc(695, 76, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff4cf";
    ctx.beginPath();
    ctx.arc(695, 76, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0e223d";
    ctx.beginPath();
    ctx.arc(703, 71, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLandscape() {
    // Distant snow hills
    ctx.fillStyle = "#19385a";
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(190, 412, 390, 452);
    ctx.quadraticCurveTo(610, 405, W, 448);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // Pine silhouettes
    for (let i = 0; i < pines.length; i++) {
      const p = pines[i];
      const baseY = GROUND_Y - 2;
      const sc = p.scale;
      ctx.fillStyle = "#112b45";
      for (let tier = 0; tier < 3; tier++) {
        const y = baseY - (tier * 22 + 12) * sc;
        const w = (34 - tier * 7) * sc;
        const h = (34 - tier * 3) * sc;
        ctx.beginPath();
        ctx.moveTo(p.x, y - h);
        ctx.lineTo(p.x - w, y);
        ctx.lineTo(p.x + w, y);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Foreground snowy meadow
    const snowGrad = ctx.createLinearGradient(0, GROUND_Y - 6, 0, H);
    snowGrad.addColorStop(0, "#eef7ff");
    snowGrad.addColorStop(0.28, "#d4e8fb");
    snowGrad.addColorStop(1, "#a7c8e8");
    ctx.fillStyle = snowGrad;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 2);
    ctx.quadraticCurveTo(W * 0.25, GROUND_Y - 8, W * 0.5, GROUND_Y + 1);
    ctx.quadraticCurveTo(W * 0.75, GROUND_Y + 9, W, GROUND_Y - 2);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // Subtle snow track highlight
    ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 3);
    ctx.quadraticCurveTo(W * 0.25, GROUND_Y - 7, W * 0.5, GROUND_Y + 2);
    ctx.quadraticCurveTo(W * 0.75, GROUND_Y + 10, W, GROUND_Y - 1);
    ctx.stroke();
  }

  function drawWindIndicator() {
    if (Math.abs(state.wind) < 10 || state.mode !== "playing") return;
    const dir = Math.sign(state.wind);
    const strength = Math.min(1, Math.abs(state.wind) / 48);
    ctx.save();
    ctx.globalAlpha = 0.65 + strength * 0.35;
    ctx.fillStyle = "rgba(15, 39, 68, 0.8)";
    roundRect(ctx, 14, GROUND_Y + 24, 108, 26, 13);
    ctx.fill();
    ctx.fillStyle = "#e4f4ff";
    ctx.font = "700 12px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(dir > 0 ? "BREEZE >>" : "<< BREEZE", 68, GROUND_Y + 37.5);
    ctx.restore();
  }

  function roundRect(context, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + radius, y);
    context.lineTo(x + w - radius, y);
    context.quadraticCurveTo(x + w, y, x + w, y + radius);
    context.lineTo(x + w, y + h - radius);
    context.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    context.lineTo(x + radius, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - radius);
    context.lineTo(x, y + radius);
    context.quadraticCurveTo(x, y, x + radius, y);
    context.closePath();
  }

  function drawGift(item) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.rot);

    const s = 30;
    const half = s / 2;

    // Box body
    ctx.fillStyle = item.palette.box;
    roundRect(ctx, -half, -half + 3, s, s - 3, 5);
    ctx.fill();

    // Lid
    ctx.fillStyle = item.palette.shade;
    roundRect(ctx, -half - 2, -half, s + 4, 9, 3);
    ctx.fill();

    // Ribbons
    ctx.fillStyle = item.palette.ribbon;
    ctx.fillRect(-3.5, -half, 7, s);
    ctx.fillRect(-half, -1, s, 6);

    // Bow loops
    ctx.strokeStyle = item.palette.ribbon;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(-6, -half - 3, 5, 3, -0.35, 0, Math.PI * 2);
    ctx.ellipse(6, -half - 3, 5, 3, 0.35, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawStarGift(item) {
    ctx.save();
    ctx.translate(item.x, item.y);
    const glow = 24 + Math.sin(item.pulse || 0) * 4;
    const rad = ctx.createRadialGradient(0, 0, 4, 0, 0, glow);
    rad.addColorStop(0, "rgba(255, 232, 128, 0.85)");
    rad.addColorStop(1, "rgba(255, 200, 50, 0)");
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(0, 0, glow, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(item.rot);
    ctx.fillStyle = "#ffd95a";
    ctx.strokeStyle = "#fff9db";
    ctx.lineWidth = 2;
    ctx.beginPath();
    const spikes = 5;
    const outerR = 17;
    const innerR = 8;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawCocoa(item) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.rot);

    // Warm halo
    ctx.fillStyle = "rgba(255, 173, 118, 0.25)";
    ctx.beginPath();
    ctx.arc(0, 2, 22, 0, Math.PI * 2);
    ctx.fill();

    // Handle
    ctx.strokeStyle = "#f4f8ff";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(11, 2, 6, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    // Mug body
    ctx.fillStyle = "#d94b4b";
    roundRect(ctx, -12, -8, 24, 22, 6);
    ctx.fill();

    // Rim & cocoa surface
    ctx.fillStyle = "#5c2c16";
    ctx.beginPath();
    ctx.ellipse(0, -8, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Marshmallows
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-4, -9, 3, 0, Math.PI * 2);
    ctx.arc(3, -8, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Little heart badge on mug
    ctx.fillStyle = "#ffe3e8";
    ctx.beginPath();
    ctx.arc(-2.5, 3, 2.5, 0, Math.PI * 2);
    ctx.arc(2.5, 3, 2.5, 0, Math.PI * 2);
    ctx.lineTo(0, 8.5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawIcicle(item) {
    ctx.save();
    ctx.translate(item.x, item.y);

    // Sharp frosted icicle
    const grad = ctx.createLinearGradient(0, -22, 0, 22);
    grad.addColorStop(0, "#effbff");
    grad.addColorStop(0.5, "#83dcff");
    grad.addColorStop(1, "#2f93d1");
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(-11, -18);
    ctx.lineTo(11, -18);
    ctx.lineTo(5, 2);
    ctx.lineTo(0, 22);
    ctx.lineTo(-6, 1);
    ctx.closePath();
    ctx.fill();

    // Bright facet edge
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3, -16);
    ctx.lineTo(0, 17);
    ctx.stroke();

    ctx.restore();
  }

  function drawWarnings() {
    for (let i = 0; i < state.warnings.length; i++) {
      const w = state.warnings[i];
      const progress = 1 - w.timer / w.maxTimer;
      const pulse = 0.55 + 0.45 * Math.sin(progress * Math.PI * 4);

      ctx.save();
      ctx.translate(w.x, 18);
      ctx.globalAlpha = 0.55 + pulse * 0.45;

      // Danger glint cone
      const grad = ctx.createLinearGradient(0, -10, 0, 42);
      grad.addColorStop(0, "rgba(139, 224, 255, 0.65)");
      grad.addColorStop(1, "rgba(139, 224, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-14, -10);
      ctx.lineTo(14, -10);
      ctx.lineTo(3, 42);
      ctx.lineTo(-3, 42);
      ctx.closePath();
      ctx.fill();

      // Warning diamond
      ctx.fillStyle = "#ff6b7a";
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(9, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("!", 0, 0.5);

      ctx.restore();
    }
  }

  function drawSleigh() {
    const sleigh = state.sleigh;
    // Blink during invulnerability frames
    if (sleigh.invuln > 0 && Math.floor(sleigh.invuln * 16) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(sleigh.x, sleigh.y);
    ctx.rotate(sleigh.tilt);

    // Subtle squash-and-stretch on gift catch
    const sx = 1 + sleigh.squash * 0.08;
    const sy = 1 - sleigh.squash * 0.08;
    ctx.scale(sx, sy);

    // Ground shadow
    ctx.fillStyle = "rgba(19, 49, 82, 0.26)";
    ctx.beginPath();
    ctx.ellipse(0, 20, 46, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gold runners
    ctx.strokeStyle = "#f2c14e";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-46, 17);
    ctx.lineTo(38, 17);
    ctx.quadraticCurveTo(50, 17, 50, 5);
    ctx.stroke();

    // Runner struts
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-26, 8);
    ctx.lineTo(-26, 16);
    ctx.moveTo(22, 8);
    ctx.lineTo(22, 16);
    ctx.stroke();

    // Sleigh cargo interior (dark cushion)
    ctx.fillStyle = "#6f1520";
    roundRect(ctx, -38, -9, 74, 16, 6);
    ctx.fill();

    // Main crimson sleigh hull
    const hullGrad = ctx.createLinearGradient(0, -14, 0, 12);
    hullGrad.addColorStop(0, "#ee4d55");
    hullGrad.addColorStop(1, "#b41f2b");
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.moveTo(-44, -14);
    ctx.quadraticCurveTo(-36, -16, -28, -4);
    ctx.lineTo(30, -4);
    ctx.quadraticCurveTo(44, -4, 46, -13);
    ctx.quadraticCurveTo(48, 8, 30, 11);
    ctx.lineTo(-32, 11);
    ctx.quadraticCurveTo(-46, 10, -44, -14);
    ctx.closePath();
    ctx.fill();

    // Gold trim along sleigh edge
    ctx.strokeStyle = "#ffd66b";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-43, -13);
    ctx.quadraticCurveTo(-35, -14, -27, -3);
    ctx.lineTo(30, -3);
    ctx.quadraticCurveTo(42, -3, 45, -12);
    ctx.stroke();

    // Small festive lantern glow at front
    ctx.fillStyle = "rgba(255, 224, 115, 0.35)";
    ctx.beginPath();
    ctx.arc(43, -9, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff1a8";
    ctx.beginPath();
    ctx.arc(43, -9, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Dash trail glow
    if (sleigh.dashTime > 0) {
      ctx.strokeStyle = "rgba(139, 224, 255, 0.7)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawAmbientSnow() {
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < ambientSnow.length; i++) {
      const f = ambientSnow[i];
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles() {
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPopups() {
    for (let i = 0; i < state.popups.length; i++) {
      const pop = state.popups[i];
      const alpha = clamp(pop.life / pop.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "800 " + Math.round(16 * pop.scale) + "px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "rgba(7, 16, 29, 0.78)";
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  function render(timeMs) {
    const timeSec = timeMs * 0.001;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(W * dpr);
    const targetH = Math.round(H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Apply brief impact shake
    if (state.shakeTime > 0) {
      const mag = state.shakeMag * (state.shakeTime / 0.28);
      ctx.translate(randRange(-mag, mag), randRange(-mag, mag));
    }

    drawSky(timeSec);
    drawLandscape();
    drawAmbientSnow();
    drawWarnings();

    for (let i = 0; i < state.items.length; i++) {
      const item = state.items[i];
      if (item.kind === "gift") drawGift(item);
      else if (item.kind === "star") drawStarGift(item);
      else if (item.kind === "cocoa") drawCocoa(item);
      else if (item.kind === "icicle") drawIcicle(item);
    }

    drawSleigh();
    drawParticles();
    drawPopups();
    drawWindIndicator();

    if (state.flashAlpha > 0) {
      ctx.fillStyle = "rgba(255, 86, 102, " + state.flashAlpha.toFixed(3) + ")";
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  // Main animation loop
  let lastTs = 0;
  function frame(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    updateGame(dt);
    render(ts);
    window.requestAnimationFrame(frame);
  }

  // Coordinate mapping for pointer/touch events
  function pointerToCanvasX(clientX) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return W / 2;
    return ((clientX - rect.left) / rect.width) * W;
  }

  // Event wiring: Keyboard
  window.addEventListener("keydown", function (e) {
    const key = e.key;
    const code = e.code;

    if (key === "ArrowLeft" || key === "a" || key === "A") {
      e.preventDefault();
      input.left = true;
      input.mode = "keyboard";
      return;
    }
    if (key === "ArrowRight" || key === "d" || key === "D") {
      e.preventDefault();
      input.right = true;
      input.mode = "keyboard";
      return;
    }

    if (e.repeat) return;

    if (code === "Space" || key === "Enter") {
      if (state.mode === "start" || state.mode === "gameover") {
        e.preventDefault();
        startGame();
        return;
      }
      if (code === "Space" && state.mode === "playing") {
        e.preventDefault();
        triggerDash();
        return;
      }
    }

    if (key === "Shift" && state.mode === "playing") {
      triggerDash();
      return;
    }

    if (key === "p" || key === "P" || key === "Escape") {
      if (state.mode === "playing" || state.mode === "paused") {
        e.preventDefault();
        togglePause();
      }
      return;
    }

    if (key === "r" || key === "R") {
      e.preventDefault();
      startGame();
      return;
    }

    if (key === "m" || key === "M") {
      const isMuted = Sound.toggleMute();
      btnMute.textContent = isMuted ? "Sound: Off" : "Sound: On";
      btnMute.setAttribute("aria-pressed", String(isMuted));
    }
  });

  window.addEventListener("keyup", function (e) {
    const key = e.key;
    if (key === "ArrowLeft" || key === "a" || key === "A") {
      input.left = false;
    }
    if (key === "ArrowRight" || key === "d" || key === "D") {
      input.right = false;
    }
  });

  // Event wiring: Pointer & Touch on canvas
  canvas.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (input.pointerDown && input.activePointerId !== null && input.activePointerId !== e.pointerId) {
      return;
    }

    input.mode = "pointer";
    input.pointerActive = true;
    input.pointerDown = true;
    input.activePointerId = e.pointerId;
    input.activePointerType = e.pointerType || "mouse";
    input.pointerDownClientX = e.clientX;
    input.pointerDownClientY = e.clientY;
    input.pointerDragged = false;
    input.pointerDownCanDash = state.mode === "playing" && input.activePointerType === "mouse";
    input.pointerX = pointerToCanvasX(e.clientX);

    if (canvas.setPointerCapture) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_err) {
        // Ignore capture failures on synthetic events.
      }
    }
  });

  canvas.addEventListener("pointermove", function (e) {
    const isActivePointer = input.pointerDown && input.activePointerId === e.pointerId;
    if (isActivePointer) {
      input.mode = "pointer";
      input.pointerActive = true;
      input.pointerX = pointerToCanvasX(e.clientX);
      if (!input.pointerDragged) {
        const dx = e.clientX - input.pointerDownClientX;
        const dy = e.clientY - input.pointerDownClientY;
        if (Math.hypot(dx, dy) >= MOUSE_DRAG_THRESHOLD) {
          input.pointerDragged = true;
        }
      }
      return;
    }

    if (e.pointerType === "mouse" && !input.pointerDown) {
      input.mode = "pointer";
      input.pointerActive = true;
      input.pointerX = pointerToCanvasX(e.clientX);
    }
  });

  canvas.addEventListener("pointerup", function (e) {
    if (!input.pointerDown || input.activePointerId !== e.pointerId) return;
    const shouldDash =
      input.pointerDownCanDash &&
      input.activePointerType === "mouse" &&
      !input.pointerDragged &&
      state.mode === "playing";
    clearPointerPress();
    if (shouldDash) {
      triggerDash();
    }
  });

  canvas.addEventListener("pointercancel", function (e) {
    if (input.activePointerId === null || input.activePointerId === e.pointerId) {
      clearPointerPress();
    }
  });

  // Auto-pause if tab becomes hidden while playing
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && state.mode === "playing") {
      state.mode = "paused";
      clearPointerPress();
      setOverlays();
    }
  });

  window.addEventListener("blur", function () {
    input.left = false;
    input.right = false;
    clearPointerPress();
  });

  // Button handlers (blur after click so Space/Enter stay dedicated to gameplay)
  btnPlay.addEventListener("click", function () {
    btnPlay.blur();
    startGame();
  });
  btnPlayAgain.addEventListener("click", function () {
    btnPlayAgain.blur();
    startGame();
  });
  btnRestart.addEventListener("click", function () {
    btnRestart.blur();
    startGame();
  });
  btnPauseRestart.addEventListener("click", function () {
    btnPauseRestart.blur();
    startGame();
  });
  btnPause.addEventListener("click", function () {
    btnPause.blur();
    togglePause();
  });
  btnResume.addEventListener("click", function () {
    btnResume.blur();
    togglePause();
  });

  btnMute.addEventListener("click", function () {
    btnMute.blur();
    const isMuted = Sound.toggleMute();
    btnMute.textContent = isMuted ? "Sound: Off" : "Sound: On";
    btnMute.setAttribute("aria-pressed", String(isMuted));
  });

  if (btnDash) {
    let lastDashPointerTs = 0;

    btnDash.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      e.stopPropagation();
      lastDashPointerTs = performance.now();
      triggerDash();
    });

    btnDash.addEventListener("click", function (e) {
      e.stopPropagation();
      btnDash.blur();
      // Allow keyboard activation (Enter/Space on focused button) without double-triggering after pointerdown
      if (performance.now() - lastDashPointerTs > 400) {
        triggerDash();
      }
    });
  }

  // Initialize UI & start render loop
  syncHud();
  syncDashButton();
  setOverlays();
  window.requestAnimationFrame(frame);
})();
