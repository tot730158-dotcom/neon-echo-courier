/*
 * Neon Echo Courier — browser layer.
 * Rendering, input and the main loop live here; all rules live in logic.js.
 */
(function () {
  'use strict';
  var L = window.NeonLogic;

  var WORLD = { w: 960, h: 640 };
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  /* ------- city layout: buildings are solid neon blocks ------- */
  var BUILDINGS = [
    { x: 120, y: 90,  w: 150, h: 100 }, { x: 360, y: 90,  w: 170, h: 100 },
    { x: 620, y: 90,  w: 150, h: 100 }, { x: 860, y: 90,  w: 60,  h: 100 },
    { x: 120, y: 280, w: 150, h: 110 }, { x: 360, y: 280, w: 170, h: 110 },
    { x: 620, y: 280, w: 150, h: 110 }, { x: 860, y: 280, w: 60,  h: 110 },
    { x: 120, y: 480, w: 150, h: 90  }, { x: 360, y: 480, w: 170, h: 90  },
    { x: 620, y: 480, w: 150, h: 90  }
  ];
  var WATER = { x: 830, y: 470, w: 130, h: 170 }; // harbour, bottom-right; solid

  /* ------- jobs: pickup -> dropoff pairs, in order ------- */
  var JOBS = [
    { pickup: { x: 60,  y: 560 }, drop: { x: 880, y: 40  }, from: 'Pier 9 bakery',   to: 'Skyline clinic' },
    { pickup: { x: 880, y: 560 }, drop: { x: 60,  y: 40  }, from: 'Ferry terminal',  to: 'Old market roof' },
    { pickup: { x: 480, y: 560 }, drop: { x: 480, y: 40  }, from: 'Tram depot',      to: 'Lighthouse keeper' }
  ];

  var state, player, drones, started, lastTime, keys, touchDir, msg, msgTimer, lowTimeWarned;

  function resetGame() {
    state = L.createState();
    player = { x: 470, y: 320, w: 30, h: 20, angle: -Math.PI / 2, speed: 0 };
    drones = [
      makeDrone(0, 235, 1, 0, 70),   // horizontal sweeps along the avenues
      makeDrone(0, 425, -1, 0, 90),
      makeDrone(315, 0, 0, 1, 60),   // vertical sweeps along the streets
      makeDrone(575, WORLD.h, 0, -1, 80),
      makeDrone(WORLD.w, 235, -1, 0, 55)
    ];
    keys = {};
    touchDir = { up: false, down: false, left: false, right: false };
    msg = L.dispatcherLine(state, 'start');
    msgTimer = 6;
    lowTimeWarned = false;
    started = false;
    hideOverlays();
    document.getElementById('start-screen').classList.remove('hidden');
  }

  function makeDrone(x, y, dx, dy, speed) {
    return { x: x, y: y, r: 12, dx: dx, dy: dy, speed: speed, hitCooldown: 0 };
  }

  /* ---------------- input ---------------- */
  var KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right'
  };
  window.addEventListener('keydown', function (e) {
    if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
    if ((e.code === 'Space' || e.code === 'Enter') && !started) startGame();
  });
  window.addEventListener('keyup', function (e) {
    if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false;
  });
  document.querySelectorAll('[data-dir]').forEach(function (btn) {
    var dir = btn.getAttribute('data-dir');
    function on(e) { e.preventDefault(); touchDir[dir] = true; }
    function off(e) { e.preventDefault(); touchDir[dir] = false; }
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointerleave', off);
    btn.addEventListener('pointercancel', off);
  });

  function input(name) { return !!(keys[name] || touchDir[name]); }

  /* ---------------- overlays ---------------- */
  function hideOverlays() {
    ['start-screen', 'dialogue-screen', 'end-screen'].forEach(function (id) {
      document.getElementById(id).classList.add('hidden');
    });
  }
  function startGame() {
    started = true;
    document.getElementById('start-screen').classList.add('hidden');
    lastTime = performance.now();
    requestAnimationFrame(loop);
  }
  function showDialogue() {
    var d = L.dialogueFor(state);
    document.getElementById('dialogue-prompt').textContent = d.prompt;
    var box = document.getElementById('dialogue-choices');
    box.innerHTML = '';
    d.choices.forEach(function (c) {
      var b = document.createElement('button');
      b.textContent = c.text;
      b.addEventListener('click', function () {
        L.applyChoice(state, c.id);
        document.getElementById('dialogue-screen').classList.add('hidden');
        say(c.id === 'rush' ? 'Mira: Fast it is. Try not to redecorate the harbour.'
                            : 'Mira: Clean run. That\'s why the good clients ask for you.');
      });
      box.appendChild(b);
    });
    document.getElementById('dialogue-screen').classList.remove('hidden');
  }
  function showEnd() {
    var e = L.endingFor(state);
    document.getElementById('end-title').textContent = e.title;
    document.getElementById('end-text').textContent = e.text;
    document.getElementById('end-stats').textContent =
      'Deliveries: ' + state.deliveries + '/' + state.totalDeliveries +
      ' · Collisions: ' + state.collisions +
      ' · Time left: ' + Math.ceil(state.timeLeft) + 's' +
      ' · Dispatcher mood: ' + L.moodOf(state);
    document.getElementById('end-screen').classList.remove('hidden');
  }

  document.getElementById('start-btn').addEventListener('click', startGame);
  document.getElementById('restart-btn').addEventListener('click', function () {
    resetGame(); startGame();
  });

  function say(line) { msg = line; msgTimer = 5; }

  /* ---------------- update ---------------- */
  function update(dt) {
    if (state.status === 'dialogue') { showDialogueOnce(); return; }
    if (state.status !== 'playing') return;

    L.tick(state, dt);
    if (state.status === 'lost') { showEnd(); return; }
    if (state.timeLeft <= 30 && !lowTimeWarned) {
      lowTimeWarned = true;
      say(L.dispatcherLine(state, 'lowTime'));
    }
    if (msgTimer > 0) msgTimer -= dt;

    // steering: accelerate / brake / turn
    var ACCEL = 240, MAXF = 300, MAXR = -120;
    if (input('up')) player.speed += ACCEL * dt;
    if (input('down')) player.speed -= ACCEL * dt;
    player.speed *= Math.pow(0.6, dt); // drag
    if (player.speed > MAXF) player.speed = MAXF;
    if (player.speed < MAXR) player.speed = MAXR;
    if (input('left')) player.angle -= 2.6 * dt * (player.speed >= 0 ? 1 : -1);
    if (input('right')) player.angle += 2.6 * dt * (player.speed >= 0 ? 1 : -1);
    L.registerSpeed(state, Math.abs(player.speed));

    var nx = player.x + Math.cos(player.angle) * player.speed * dt;
    var ny = player.y + Math.sin(player.angle) * player.speed * dt;
    var next = { x: nx - player.w / 2, y: ny - player.h / 2, w: player.w, h: player.h };
    var blocked = BUILDINGS.some(function (b) { return L.rectsOverlap(next, b); }) ||
                  L.rectsOverlap(next, WATER);
    if (!blocked) {
      var clamped = L.clampToWorld(next, WORLD);
      player.x = clamped.x + player.w / 2;
      player.y = clamped.y + player.h / 2;
    } else {
      player.speed *= -0.25; // bounce off, gently
    }

    // drones patrol and bounce at world edges
    drones.forEach(function (d) {
      d.x += d.dx * d.speed * dt;
      d.y += d.dy * d.speed * dt;
      if (d.x < d.r || d.x > WORLD.w - d.r) d.dx *= -1;
      if (d.y < d.r || d.y > WORLD.h - d.r) d.dy *= -1;
      d.x = Math.max(d.r, Math.min(d.x, WORLD.w - d.r));
      d.y = Math.max(d.r, Math.min(d.y, WORLD.h - d.r));
      if (d.hitCooldown > 0) d.hitCooldown -= dt;
      var pr = { x: player.x - player.w / 2, y: player.y - player.h / 2, w: player.w, h: player.h };
      if (d.hitCooldown <= 0 && L.circleHitsRect(d, pr)) {
        d.hitCooldown = 1.2;
        player.speed *= -0.4;
        L.registerCollision(state);
        say(L.dispatcherLine(state, 'collision'));
      }
    });

    // pickup / dropoff markers
    var job = JOBS[state.currentJob];
    var pr2 = { x: player.x - player.w / 2, y: player.y - player.h / 2, w: player.w, h: player.h };
    if (!state.carrying && job) {
      if (L.rectsOverlap(pr2, markerRect(job.pickup))) {
        if (L.pickUp(state)) {
          say(L.dispatcherLine(state, 'pickup') + ' (' + job.from + ' → ' + job.to + ')');
        }
      }
    } else if (state.carrying && job) {
      if (L.rectsOverlap(pr2, markerRect(job.drop))) {
        var wasLast = state.deliveries + 1 >= state.totalDeliveries;
        if (L.deliver(state)) {
          say(L.dispatcherLine(state, 'delivered'));
          if (wasLast) showEnd();
        }
      }
    }
  }

  var dialogueShown = false;
  function showDialogueOnce() {
    if (!dialogueShown) { dialogueShown = true; showDialogue(); }
  }

  function markerRect(p) { return { x: p.x - 18, y: p.y - 18, w: 36, h: 36 }; }

  /* ---------------- draw ---------------- */
  function draw() {
    ctx.fillStyle = '#0b0e1a';
    ctx.fillRect(0, 0, WORLD.w, WORLD.h);

    // streets (gaps between building rows/columns glow faintly)
    ctx.fillStyle = '#141a30';
    ctx.fillRect(0, 225, WORLD.w, 40);
    ctx.fillRect(0, 425, WORLD.w, 40);
    ctx.fillRect(300, 0, 45, WORLD.h);
    ctx.fillRect(565, 0, 45, WORLD.h);
    ctx.fillRect(795, 0, 35, WORLD.h);

    // harbour water
    ctx.fillStyle = '#0a2e4a';
    ctx.fillRect(WATER.x, WATER.y, WATER.w, WATER.h);
    ctx.strokeStyle = '#19c2ff';
    ctx.strokeRect(WATER.x, WATER.y, WATER.w, WATER.h);
    ctx.fillStyle = '#19c2ff';
    ctx.font = '12px monospace';
    ctx.fillText('~ HARBOUR ~', WATER.x + 22, WATER.y + 24);

    // buildings with neon window grids
    BUILDINGS.forEach(function (b, i) {
      ctx.fillStyle = '#1b2140';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = i % 2 ? '#ff2e88' : '#00e5ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = 'rgba(255,230,150,0.75)';
      for (var wx = b.x + 12; wx < b.x + b.w - 8; wx += 22) {
        for (var wy = b.y + 12; wy < b.y + b.h - 8; wy += 24) {
          if ((wx * 7 + wy * 13 + i * 31) % 3 !== 0) ctx.fillRect(wx, wy, 9, 6);
        }
      }
    });

    // job markers
    var job = JOBS[state.currentJob];
    if (job && state.status !== 'won') {
      if (!state.carrying) drawMarker(job.pickup, '#ffd319', 'PICK UP');
      else drawMarker(job.drop, '#3dff7a', 'DROP');
    }

    // drones
    drones.forEach(function (d) {
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fillStyle = d.hitCooldown > 0 ? '#ff5252' : '#b388ff';
      ctx.fill();
      ctx.strokeStyle = '#e6e6fa';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(d.x, d.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    });

    // player van
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.fillStyle = '#ffd319';
    ctx.fillRect(-15, -10, 30, 20);
    ctx.fillStyle = '#19c2ff';
    ctx.fillRect(4, -7, 8, 14);
    ctx.fillStyle = '#0b0e1a';
    ctx.fillRect(-12, -7, 9, 14);
    if (state.carrying) {
      ctx.fillStyle = '#ff2e88';
      ctx.fillRect(-6, -4, 8, 8);
    }
    ctx.restore();

    drawHud();
  }

  function drawMarker(p, colour, label) {
    var pulse = 3 + Math.sin(performance.now() / 250) * 2;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 3;
    ctx.strokeRect(p.x - 18 - pulse / 2, p.y - 18 - pulse / 2, 36 + pulse, 36 + pulse);
    ctx.fillStyle = colour;
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, p.x, p.y - 26);
    ctx.textAlign = 'left';
  }

  function drawHud() {
    ctx.fillStyle = 'rgba(5,8,20,0.82)';
    ctx.fillRect(0, 0, WORLD.w, 44);
    ctx.fillStyle = '#e8f6ff';
    ctx.font = 'bold 16px monospace';
    var mm = Math.floor(state.timeLeft / 60), ss = Math.floor(state.timeLeft % 60);
    ctx.fillText('⏱ ' + mm + ':' + (ss < 10 ? '0' : '') + ss, 14, 28);
    ctx.fillText('📦 ' + state.deliveries + '/' + state.totalDeliveries +
      (state.carrying ? ' (carrying)' : ''), 130, 28);
    ctx.fillStyle = state.timeLeft <= 30 ? '#ff5252' : '#e8f6ff';
    if (msgTimer > 0) {
      ctx.fillStyle = '#9be7ff';
      ctx.font = '14px monospace';
      ctx.fillText(msg, 330, 28);
    }
  }

  /* ---------------- main loop ---------------- */
  function loop(now) {
    var dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    if (state.status !== 'dialogue') dialogueShown = false;
    update(dt);
    draw();
    if (state.status === 'won' || state.status === 'lost') return; // end screen is up
    requestAnimationFrame(loop);
  }

  resetGame();
  draw();
})();
