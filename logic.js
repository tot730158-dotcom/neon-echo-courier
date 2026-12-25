/*
 * Neon Echo Courier — pure game logic.
 * No DOM, no Canvas, no timers: everything here is deterministic and
 * unit-testable in Node (UMD-style export guard at the bottom).
 */
(function (global) {
  'use strict';

  var TOTAL_DELIVERIES = 3;
  var START_TIME = 240; // seconds on the clock at shift start

  /* ---------------- geometry / collision ---------------- */

  // Axis-aligned rectangle overlap. Rects are {x, y, w, h} (top-left origin).
  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // Circle {x, y, r} (centre) vs rect {x, y, w, h}.
  function circleHitsRect(c, r) {
    var nx = Math.max(r.x, Math.min(c.x, r.x + r.w));
    var ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
    var dx = c.x - nx, dy = c.y - ny;
    return dx * dx + dy * dy < c.r * c.r;
  }

  // Keep a rect inside a world of {w, h}; returns a new rect.
  function clampToWorld(rect, world) {
    return {
      x: Math.max(0, Math.min(rect.x, world.w - rect.w)),
      y: Math.max(0, Math.min(rect.y, world.h - rect.h)),
      w: rect.w, h: rect.h
    };
  }

  /* ---------------- game state ---------------- */

  // status: 'playing' | 'dialogue' | 'won' | 'lost'
  function createState() {
    return {
      status: 'playing',
      carrying: false,          // is a package on board?
      deliveries: 0,            // completed deliveries
      totalDeliveries: TOTAL_DELIVERIES,
      timeLeft: START_TIME,
      collisions: 0,
      reputation: 0,            // dispatcher trust: polite/clean driving raises it
      rushChoices: 0,
      careChoices: 0,
      topSpeedSeen: 0,          // px/s, for dispatcher speed comments
      currentJob: 0             // index of the active job (pickup/dropoff pair)
    };
  }

  function pickUp(state) {
    if (state.status !== 'playing' || state.carrying) return false;
    state.carrying = true;
    return true;
  }

  // A successful delivery moves the game into 'dialogue' (dispatcher check-in),
  // or straight to 'won' on the final drop.
  function deliver(state) {
    if (state.status !== 'playing' || !state.carrying) return false;
    state.carrying = false;
    state.deliveries += 1;
    if (state.deliveries >= state.totalDeliveries) {
      state.status = 'won';
    } else {
      state.status = 'dialogue';
      state.currentJob += 1;
    }
    return true;
  }

  // choiceId: 'rush' | 'care'. Applied after a delivery dialogue.
  function applyChoice(state, choiceId) {
    if (state.status !== 'dialogue') return false;
    if (choiceId === 'rush') {
      state.rushChoices += 1;
      state.reputation -= 1;
      state.timeLeft += 10; // cutting corners buys a little clock
    } else if (choiceId === 'care') {
      state.careChoices += 1;
      state.reputation += 2;
    } else {
      return false;
    }
    state.status = 'playing';
    return true;
  }

  function registerCollision(state) {
    if (state.status !== 'playing') return;
    state.collisions += 1;
    state.reputation -= 1;
  }

  function registerSpeed(state, speed) {
    if (speed > state.topSpeedSeen) state.topSpeedSeen = speed;
    if (speed > 260 && state.status === 'playing') state.reputation -= 0.002;
  }

  // Advance the clock by dt seconds. Returns the resulting status.
  function tick(state, dt) {
    if (state.status !== 'playing' && state.status !== 'dialogue') return state.status;
    if (state.status === 'playing') {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        if (state.deliveries >= state.totalDeliveries) state.status = 'won';
        else state.status = 'lost';
      }
    }
    return state.status;
  }

  function isWon(state) { return state.deliveries >= state.totalDeliveries; }
  function isLost(state) { return state.timeLeft <= 0 && !isWon(state); }

  /* ---------------- dispatcher (in-game "AI") ----------------
   * Deterministic rule system: Mira, the night dispatcher, reacts to
   * collisions, speed, reputation and the player's dialogue choices.
   * Same inputs -> same lines, so it is fully testable.             */

  function moodOf(state) {
    if (state.reputation >= 3) return 'proud';
    if (state.reputation >= 1) return 'pleased';
    if (state.reputation <= -3) return 'furious';
    if (state.reputation <= -1) return 'annoyed';
    return 'neutral';
  }

  var LINES = {
    start: [
      "Mira (dispatch): Night shift, courier. Three parcels, one harbour. Don't scratch the paint."
    ],
    pickup: {
      proud:   ["Mira: Picked up already? You're making the other couriers look bad."],
      pleased: ["Mira: Parcel on board. Smooth work, keep it rolling."],
      neutral: ["Mira: Parcel on board. Dropoff's lit up on your map."],
      annoyed: ["Mira: Got it. Try arriving with the parcel AND the van this time."],
      furious: ["Mira: Parcel loaded. The drones have families too, you know."]
    },
    delivered: {
      proud:   ["Mira: Delivered. The harbour board just pinned your route as the example."],
      pleased: ["Mira: Delivered, nice. The client sent a smiley. A real one."],
      neutral: ["Mira: Delivered. Next job's coming up."],
      annoyed: ["Mira: Delivered... eventually. The parcel filed a complaint about the ride."],
      furious: ["Mira: Delivered. I'm insuring the next parcel against you personally."]
    },
    collision: {
      proud:   ["Mira: Whoa — first scratch of the night. Shake it off."],
      pleased: ["Mira: Contact! Ease off, you're better than that."],
      neutral: ["Mira: You clipped a drone. It's logging the incident, dramatically."],
      annoyed: ["Mira: Another drone down. They're starting a support group."],
      furious: ["Mira: STOP auditioning for a demolition derby. Drive!"]
    },
    speeding: {
      proud:   ["Mira: Fast AND clean. That's the job."],
      pleased: ["Mira: Quick pace — watch the corners."],
      neutral: ["Mira: You're moving. The speed cameras send their regards."],
      annoyed: ["Mira: Speeding again. The fines come out of your tips."],
      furious: ["Mira: That speed in MY harbour? Slow down or walk the route."]
    },
    lowTime: [
      "Mira: Clock's bleeding, courier. Move like you mean it."
    ]
  };

  // event: 'start' | 'pickup' | 'delivered' | 'collision' | 'speeding' | 'lowTime'
  function dispatcherLine(state, event) {
    var mood = moodOf(state);
    var table = LINES[event];
    if (!table) return '';
    if (Array.isArray(table)) return table[0];
    return (table[mood] || table.neutral)[0];
  }

  // Dialogue shown after each non-final delivery: two choices, real trade-offs.
  function dialogueFor(state) {
    return {
      prompt: state.deliveries === 1
        ? "Mira: Two parcels left and the rain's getting loud. How do we run this?"
        : "Mira: Last parcel after this. The whole harbour's watching the clock. Call it:",
      choices: [
        { id: 'rush', text: "Rush it — cut through the drone lanes (+10s clock, Mira trusts you less)" },
        { id: 'care', text: "Run it clean — no risks, parcel arrives perfect (Mira trusts you more)" }
      ]
    };
  }

  /* ---------------- endings ---------------- */

  function endingFor(state) {
    if (!isWon(state)) {
      return {
        id: 'shift-lost',
        title: 'Shift Over',
        text: 'The clock ran out over the harbour. Mira files your route under "beautiful, unfinished" and the parcels ride home on the slow ferry.'
      };
    }
    if (state.reputation >= 3 && state.collisions <= 1) {
      return {
        id: 'harbour-legend',
        title: 'Harbour Legend',
        text: 'Three parcels, barely a scratch, and a dispatcher who now tells your story to every new courier. The neon board over Pier 9 flickers your callsign: ECHO-1, first of the night fleet.'
      };
    }
    if (state.collisions >= 3 || state.rushChoices >= 2) {
      return {
        id: 'chaos-courier',
        title: 'Chaos Courier',
        text: 'Everything arrived — mostly in one piece. The drones unionise, Mira needs a holiday, but the harbour got its parcels. Somehow, that counts as a legend too.'
      };
    }
    return {
      id: 'steady-echo',
      title: 'Steady Echo',
      text: 'All three parcels delivered before the rain let up. No headlines, no wreckage — just a clean route home and Mira\'s quiet nod over the radio.'
    };
  }

  var api = {
    TOTAL_DELIVERIES: TOTAL_DELIVERIES,
    START_TIME: START_TIME,
    rectsOverlap: rectsOverlap,
    circleHitsRect: circleHitsRect,
    clampToWorld: clampToWorld,
    createState: createState,
    pickUp: pickUp,
    deliver: deliver,
    applyChoice: applyChoice,
    registerCollision: registerCollision,
    registerSpeed: registerSpeed,
    tick: tick,
    isWon: isWon,
    isLost: isLost,
    moodOf: moodOf,
    dispatcherLine: dispatcherLine,
    dialogueFor: dialogueFor,
    endingFor: endingFor
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.NeonLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
