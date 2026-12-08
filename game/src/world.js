// Sunset Strikers — the match: players, ball physics, possession, tackles,
// keeper saves, goals and the clock. Pure logic, no DOM: it runs the same in
// the browser and in Node (the balance and diagnostic tools drive it there).
// Deterministic: the only randomness is the seeded generator it is given.

import {
  ACCEL,
  AIR_Z,
  BALL_FRICTION,
  BALL_R,
  CARRIER_SPEED,
  CARRIER_SPRINT_SPEED,
  CHASER_SPEED,
  CROSSBAR_Z,
  GOAL_BOTTOM,
  GOAL_CELEBRATION,
  GOAL_DEPTH,
  GOAL_HALF,
  GOAL_TOP,
  GRAVITY,
  KEEPER_DIVE_SPEED,
  KEEPER_LINE_OFFSET,
  KEEPER_R,
  KEEPER_REACH,
  KEEPER_REACH_HIGH,
  KEEPER_TRACK_SPEED,
  KICKOFF_FREEZE,
  MATCH_SECONDS,
  PASS_LIFT,
  PASS_SPEED,
  PICKUP_RADIUS,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_R,
  SHOOT_AIM_SPREAD,
  SHOOT_RANGE,
  SHOT_SPEED,
  SPRINT_SPEED,
  STAMINA_DRAIN,
  STAMINA_MAX,
  STAMINA_MIN_SPRINT,
  STAMINA_REGEN,
  STEP,
  TACKLE_RADIUS,
  TACKLE_TIME,
  TEAM_SIZE,
  WALK_SPEED,
  WALL_BOUNCE,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_KICK = 2;
export const EVENT_TACKLE = 4;
export const EVENT_SAVE = 8;
export const EVENT_POST = 16;
export const EVENT_WHISTLE = 32;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

// The kick-off formation: keeper, two defenders, a midfielder and a forward.
function formation(team) {
  const left = team === 'home';
  const gx = left ? PITCH.left + 26 : PITCH.right - 26;
  const dx = left ? PITCH.left + 235 : PITCH.right - 235;
  const mx = left ? PITCH_CX - 175 : PITCH_CX + 175;
  const fx = left ? PITCH_CX - 55 : PITCH_CX + 55;
  return [
    { num: 1, role: 'keeper', x: gx, y: PITCH_CY },
    { num: 2, role: 'field', x: dx, y: PITCH_CY - 132 },
    { num: 3, role: 'field', x: dx, y: PITCH_CY + 132 },
    { num: 4, role: 'field', x: mx, y: PITCH_CY - 68 },
    { num: 5, role: 'field', x: fx, y: PITCH_CY + 42 },
  ];
}

function makePlayer(team, slot, id) {
  return {
    id,
    team,
    num: slot.num,
    role: slot.role,
    x: slot.x,
    y: slot.y,
    vx: 0,
    vy: 0,
    stamina: STAMINA_MAX,
    // How long an opponent has been pressing this carrier, for the tackle.
    pressed: 0,
    // Seconds until this player may kick again (keeps passes from machine-gunning).
    kickWait: 0,
    // Seconds until this keeper may save again (stops one ball being "saved" every step).
    saveWait: 0,
    // Seconds the keeper holds the ball before clearing it.
    holdTime: 0,
    // Where the AI wants to go this step.
    tx: slot.x,
    ty: slot.y,
  };
}

export function createWorld(random) {
  const players = [];
  for (const team of ['home', 'away']) {
    formation(team).forEach((slot, i) => {
      players.push(makePlayer(team, slot, players.length));
    });
  }
  // Home kicks off: the forward starts with the ball at the centre spot.
  const kickoffCarrier = players.find((p) => p.team === 'home' && p.num === 5);
  kickoffCarrier.x = PITCH_CX - 14;
  kickoffCarrier.y = PITCH_CY;

  const world = {
    random,
    players,
    ball: { x: PITCH_CX, y: PITCH_CY, z: 0, vx: 0, vy: 0, vz: 0, carrier: kickoffCarrier, lastTouch: 'home' },
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    phase: 'title',
    controlledIndex: kickoffCarrier.id,
    goalScorer: null,
    goalTimer: 0,
    kickoffTimer: 0,
    // The ball's recent ground positions, for the motion trail.
    trail: [],
    // How long the match has actually been played (drives the autopilot's nerve).
    elapsed: 0,
  };

  // -- helpers ---------------------------------------------------------------

  function nearest(team, x, y, exceptId = -1) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team || p.id === exceptId) continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function carrier() {
    return world.ball.carrier;
  }

  function goalX(team) {
    // The goal a team attacks: home attacks the right-hand goal.
    return team === 'home' ? PITCH.right : PITCH.left;
  }

  function ownGoalX(team) {
    return team === 'home' ? PITCH.left : PITCH.right;
  }

  function moveToward(p, tx, ty, dt, maxSpeed) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) {
      p.vx *= Math.max(0, 1 - 8 * dt);
      p.vy *= Math.max(0, 1 - 8 * dt);
      return;
    }
    const want = Math.min(maxSpeed, d * 4);
    p.vx += (dx / d) * ACCEL * dt;
    p.vy += (dy / d) * ACCEL * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > want) {
      p.vx = (p.vx / sp) * want;
      p.vy = (p.vy / sp) * want;
    }
  }

  function clampToPitch(p, margin) {
    p.x = clamp(p.x, PITCH.left + margin, PITCH.right - margin);
    p.y = clamp(p.y, PITCH.top + margin, PITCH.bottom - margin);
  }

  function kickBall(from, tx, ty, speed, lift) {
    const dx = tx - world.ball.x;
    const dy = ty - world.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    world.ball.vx = (dx / d) * speed;
    world.ball.vy = (dy / d) * speed;
    world.ball.vz = lift;
    world.ball.carrier = null;
    world.ball.lastTouch = from.team;
    from.kickWait = 0.35;
  }

  function passBall(from) {
    // The teammate best placed in the direction the carrier is moving (or
    // facing the goal when standing still): furthest forward and most open.
    const dirX = from.vx;
    const dirY = from.vy;
    const moving = Math.hypot(dirX, dirY) > 20;
    const fx = moving ? dirX / Math.hypot(dirX, dirY) : (goalX(from.team) - from.x) / 1000;
    const fy = moving ? dirY / Math.hypot(dirX, dirY) : 0;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== from.team || mate.id === from.id) continue;
      const dx = mate.x - from.x;
      const dy = mate.y - from.y;
      const d = Math.hypot(dx, dy) || 1;
      const forward = (dx * fx + dy * fy) / d;
      // Prefer a forward pass to a mate with space around them.
      let nearestFoe = Infinity;
      for (const foe of players) {
        if (foe.team === from.team) continue;
        nearestFoe = Math.min(nearestFoe, dist(mate.x, mate.y, foe.x, foe.y));
      }
      const score = forward * 2 + Math.min(nearestFoe, 220) / 220 - d / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return false;
    // Lead the receiver: aim where they will be, not where they are.
    const lead = 0.28;
    kickBall(from, best.x + best.vx * lead, best.y + best.vy * lead, PASS_SPEED, PASS_LIFT);
    return true;
  }

  function shootBall(from, aimX, aimY) {
    const gx = goalX(from.team);
    // Aim for a corner, not the middle: the keeper owns the middle. Pick
    // the corner farther from where the ball is, so the shot has an angle.
    const corner = world.ball.y < PITCH_CY ? GOAL_BOTTOM - 20 : GOAL_TOP + 20;
    const tx = aimX === null || aimX === undefined ? gx : aimX;
    const ty = aimY === null || aimY === undefined ? corner + random.range(-8, 8) : aimY;
    kickBall(from, tx, ty, SHOT_SPEED, random.range(60, 105));
    return true;
  }

  function onGoal(team) {
    world.score[team] += 1;
    world.goalScorer = team;
    world.phase = 'goal';
    world.goalTimer = GOAL_CELEBRATION;
    world.ball.carrier = null;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
    return EVENT_GOAL;
  }

  function resetKickoff(conceded) {
    // The side that conceded restarts from the centre spot.
    for (const team of ['home', 'away']) {
      formation(team).forEach((slot, i) => {
        const p = players.find((q) => q.team === team && q.num === slot.num);
        p.x = slot.x;
        p.y = slot.y;
        p.vx = 0;
        p.vy = 0;
        p.pressed = 0;
        p.kickWait = 0;
        p.holdTime = 0;
      });
    }
    const taker = players.find((p) => p.team === conceded && p.num === 5);
    taker.x = PITCH_CX - 14;
    taker.y = PITCH_CY;
    world.ball.x = PITCH_CX;
    world.ball.y = PITCH_CY;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
    world.ball.carrier = taker;
    world.ball.lastTouch = conceded;
    world.controlledIndex = taker.id;
    world.goalScorer = null;
    world.kickoffTimer = KICKOFF_FREEZE;
    world.phase = 'play';
  }

  // -- the away side's brain ---------------------------------------------------

  function awayThink(p, dt) {
    const c = carrier();
    const ball = world.ball;
    const gx = goalX('away');
    if (p.role === 'keeper') return; // keepers are driven separately
    if (c === p) {
      // I have it: drive at their goal, lay it off under pressure, shoot
      // when I can see the goal. Shoot early and often: a shot from range
      // beats a dribble into a tackle.
      const goalD = dist(p.x, p.y, gx, PITCH_CY);
      let foeNear = Infinity;
      for (const foe of players) {
        if (foe.team !== 'away') foeNear = Math.min(foeNear, dist(p.x, p.y, foe.x, foe.y));
      }
      if (goalD < 480 && p.kickWait <= 0) {
        shootBall(p, null, null);
        return;
      }
      if (foeNear < 95 && p.kickWait <= 0 && random.chance(0.65)) {
        passBall(p);
        return;
      }
      p.tx = gx;
      p.ty = PITCH_CY + random.range(-40, 40) * 0.12;
      return;
    }
    if (c && c.team === 'away') {
      // A mate has it: spread out well ahead of the ball and offer a lane.
      // Push high so a pass moves the ball up the pitch, not sideways.
      const lane = p.num % 2 === 0 ? -1 : 1;
      p.tx = clamp(ball.x - 260, PITCH.left + 60, PITCH.right - 60);
      p.ty = clamp(PITCH_CY + lane * 165, PITCH.top + 50, PITCH.bottom - 50);
      return;
    }
    // They have it or it is loose: the nearest presses, the rest hold a shape.
    const d = dist(p.x, p.y, ball.x, ball.y);
    const rank = players
      .filter((q) => q.team === 'away' && q.role !== 'keeper')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))
      .indexOf(p);
    if (rank < 1) {
      p.tx = ball.x;
      p.ty = ball.y;
    } else {
      // Drop between the ball and our goal.
      p.tx = clamp((ball.x + ownGoalX('away')) / 2, PITCH.left + 80, PITCH.right - 80);
      p.ty = clamp(ball.y + (p.num % 2 === 0 ? -90 : 90), PITCH.top + 60, PITCH.bottom - 60);
    }
    void d;
    void dt;
  }

  // -- the home side's shape when the user is not driving a player -------------

  function homeSupportThink(p) {
    const c = carrier();
    const ball = world.ball;
    if (p.role === 'keeper') return;
    if (c === p) return; // the user drives the carrier
    if (c && c.team === 'home') {
      // A mate has it: offer a lane well ahead of the ball, spread across
      // the pitch so a pass moves it up, not sideways.
      const lane = p.num % 2 === 0 ? -1 : 1;
      p.tx = clamp(ball.x + 300, PITCH.left + 60, PITCH.right - 60);
      p.ty = clamp(PITCH_CY + lane * 165, PITCH.top + 50, PITCH.bottom - 50);
      return;
    }
    // Loose or theirs: the nearest home player (other than the controlled
    // one) hunts the ball, the rest drop into shape.
    const controlled = players[world.controlledIndex];
    if (controlled !== p) {
      const rank = players
        .filter((q) => q.team === 'home' && q.role !== 'keeper' && q.id !== world.controlledIndex)
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))
        .indexOf(p);
      if (rank === 0) {
        p.tx = ball.x;
        p.ty = ball.y;
        return;
      }
    }
    p.tx = clamp((ball.x + ownGoalX('home')) / 2, PITCH.left + 80, PITCH.right - 80);
    p.ty = clamp(ball.y + (p.num % 2 === 0 ? 90 : -90), PITCH.top + 60, PITCH.bottom - 60);
  }

  // -- keepers -----------------------------------------------------------------

  function keeperStep(p, dt) {
    const ball = world.ball;
    const lineX = p.team === 'home' ? PITCH.left + KEEPER_LINE_OFFSET : PITCH.right - KEEPER_LINE_OFFSET;
    // The two keepers are not identical: the home keeper is a touch slower
    // off his line. This is a deliberate team-strength difference.
    const homeK = p.team === 'home';
    const trackSpeed = homeK ? KEEPER_TRACK_SPEED - 20 : KEEPER_TRACK_SPEED + 9;
    const diveSpeed = homeK ? KEEPER_DIVE_SPEED - 25 : KEEPER_DIVE_SPEED + 16;
    // Shadow the ball along the line, clamped to the mouth and a little beyond.
    let wantY = clamp(ball.y, GOAL_TOP - 30, GOAL_BOTTOM + 30);
    let speed = trackSpeed;
    // A shot heading for my goal: dive at where it will cross the line.
    // The keeper only reacts once the ball is close, so a well-placed shot
    // from range beats the dive.
    const towardMe = p.team === 'home' ? ball.vx < -260 : ball.vx > 260;
    const nearLine = p.team === 'home' ? ball.x < PITCH.left + 300 : ball.x > PITCH.right - 300;
    if (towardMe && nearLine && ball.z < 60) {
      const t = Math.abs((lineX - ball.x) / (ball.vx || 1));
      wantY = clamp(ball.y + ball.vy * t, GOAL_TOP - 46, GOAL_BOTTOM + 46);
      speed = diveSpeed;
    }
    p.tx = lineX;
    p.ty = wantY;
    moveToward(p, p.tx, p.ty, dt, speed);
    clampToPitch(p, KEEPER_R);
  }

  // -- the step ------------------------------------------------------------------

  function step(dt, input) {
    let events = 0;
    if (world.phase === 'title' || world.phase === 'fulltime') return events;
    if (world.phase === 'goal') {
      world.goalTimer -= dt;
      if (world.goalTimer <= 0) {
        const conceded = world.goalScorer === 'home' ? 'away' : 'home';
        resetKickoff(conceded);
      }
      return events;
    }
    if (world.kickoffTimer > 0) world.kickoffTimer -= dt;

    world.clock -= dt;
    world.elapsed += dt;
    if (world.clock <= 0) {
      world.clock = 0;
      world.phase = 'fulltime';
      return events | EVENT_WHISTLE;
    }

    const controlled = players[world.controlledIndex];
    const c = carrier();

    // --- the user's player ----------------------------------------------------
    if (controlled && input) {
      const dir = input.direction || { x: 0, y: 0 };
      const dl = Math.hypot(dir.x, dir.y);
      const sprinting = !!input.sprint && controlled.stamina > STAMINA_MIN_SPRINT && dl > 0.1;
      if (sprinting) controlled.stamina = Math.max(0, controlled.stamina - STAMINA_DRAIN * dt);
      else controlled.stamina = Math.min(STAMINA_MAX, controlled.stamina + STAMINA_REGEN * dt);
      const max = c === controlled
        ? sprinting ? CARRIER_SPRINT_SPEED : CARRIER_SPEED
        : sprinting ? SPRINT_SPEED : WALK_SPEED;
      if (dl > 0.1) {
        controlled.tx = controlled.x + (dir.x / dl) * 60;
        controlled.ty = controlled.y + (dir.y / dl) * 60;
        moveToward(controlled, controlled.tx, controlled.ty, dt, max);
      } else {
        controlled.vx *= Math.max(0, 1 - 8 * dt);
        controlled.vy *= Math.max(0, 1 - 8 * dt);
      }
      // One-shot actions, only when this player has the ball.
      if (c === controlled && controlled.kickWait <= 0) {
        if (input.pass) {
          if (passBall(controlled)) events |= EVENT_KICK;
        } else if (input.shoot) {
          const aim = input.aim || null;
          shootBall(controlled, aim ? aim.x : null, aim ? aim.y : null);
          events |= EVENT_KICK;
        }
      }
    }

    // --- everyone else ---------------------------------------------------------
    for (const p of players) {
      if (p.kickWait > 0) p.kickWait -= dt;
      if (p.id === world.controlledIndex) continue;
      if (p.role === 'keeper') {
        keeperStep(p, dt);
        continue;
      }
      if (p.team === 'away') awayThink(p, dt);
      else homeSupportThink(p);
      // The carrier sprints when the goal is far; a chaser closes in fast.
      let speed = WALK_SPEED;
      if (c === p) {
        const gx = goalX(p.team);
        speed = dist(p.x, p.y, gx, PITCH_CY) > 320 ? CARRIER_SPRINT_SPEED : CARRIER_SPEED;
      } else if (p.team === 'away' && carrier() && carrier().team === 'home') {
        speed = CHASER_SPEED;
      }
      moveToward(p, p.tx, p.ty, dt, speed);
      clampToPitch(p, PLAYER_R);
    }
    // The controlled keeper is never user-driven; keepers always run their own step.
    const homeKeeper = players.find((p) => p.team === 'home' && p.role === 'keeper');
    if (homeKeeper && homeKeeper.id !== world.controlledIndex) keeperStep(homeKeeper, dt);
    clampToPitch(controlled, PLAYER_R);

    // The keeper with the ball clears it upfield after a short hold.
    for (const p of players) {
      if (p.role !== 'keeper' || carrier() !== p) continue;
      p.holdTime += dt;
      if (p.holdTime > 0.8 && p.kickWait <= 0) {
        // Clear long, to a mate near the halfway line, not to the nearest body.
        const targetX = p.team === 'home' ? PITCH_CX + 140 : PITCH_CX - 140;
        const mate = nearest(p.team, targetX, PITCH_CY, p.id);
        if (mate) kickBall(p, mate.x, mate.y, PASS_SPEED + 120, PASS_LIFT + 14);
        p.holdTime = 0;
        events |= EVENT_KICK;
      }
    }

    // --- integrate player positions -------------------------------------------
    for (const p of players) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      clampToPitch(p, p.role === 'keeper' ? KEEPER_R : PLAYER_R);
    }

    // --- the ball ---------------------------------------------------------------
    const ball = world.ball;
    if (ball.carrier) {
      const cp = ball.carrier;
      // The ball rides just ahead of the carrier.
      const cl = Math.hypot(cp.vx, cp.vy);
      const ox = cl > 20 ? (cp.vx / cl) * 14 : 14;
      const oy = cl > 20 ? (cp.vy / cl) * 14 : 0;
      ball.x = cp.x + ox;
      ball.y = cp.y + oy;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
    } else {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;
      if (ball.z > 0 || ball.vz > 0) ball.vz -= GRAVITY * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        if (ball.vz < 0) ball.vz = 0;
      }
      const sp = Math.hypot(ball.vx, ball.vy);
      if (sp > 0) {
        const ns = Math.max(0, sp - BALL_FRICTION * sp * dt - 14 * dt);
        ball.vx = (ball.vx / sp) * ns;
        ball.vy = (ball.vy / sp) * ns;
      }
      // Walls, with the goal mouths open.
      const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
      if (ball.y < PITCH.top + BALL_R) {
        ball.y = PITCH.top + BALL_R;
        ball.vy = Math.abs(ball.vy) * WALL_BOUNCE;
      }
      if (ball.y > PITCH.bottom - BALL_R) {
        ball.y = PITCH.bottom - BALL_R;
        ball.vy = -Math.abs(ball.vy) * WALL_BOUNCE;
      }
      if (ball.x < PITCH.left + BALL_R && !inMouth) {
        ball.x = PITCH.left + BALL_R;
        ball.vx = Math.abs(ball.vx) * WALL_BOUNCE;
      }
      if (ball.x > PITCH.right - BALL_R && !inMouth) {
        ball.x = PITCH.right - BALL_R;
        ball.vx = -Math.abs(ball.vx) * WALL_BOUNCE;
      }
      // The goal line, inside the mouth.
      if (inMouth && ball.z < 200) {
        if (ball.x <= PITCH.left - GOAL_DEPTH) {
          // It crossed the home goal line.
          if (ball.z < CROSSBAR_Z) return onGoal('away');
          ball.x = PITCH.left - GOAL_DEPTH;
          ball.vx = Math.abs(ball.vx) * 0.5;
          ball.vz = -Math.abs(ball.vz) * 0.4;
          events |= EVENT_POST;
        } else if (ball.x >= PITCH.right + GOAL_DEPTH) {
          if (ball.z < CROSSBAR_Z) return onGoal('home');
          ball.x = PITCH.right + GOAL_DEPTH;
          ball.vx = -Math.abs(ball.vx) * 0.5;
          ball.vz = -Math.abs(ball.vz) * 0.4;
          events |= EVENT_POST;
        }
      }
      // A shot that flies over the bar but stays in the mouth is kept in by
      // the net's back: treat the mouth's back line as a wall when high.
      if (inMouth && ball.z >= CROSSBAR_Z) {
        if (ball.x < PITCH.left - GOAL_DEPTH) {
          ball.x = PITCH.left - GOAL_DEPTH;
          ball.vx = Math.abs(ball.vx) * 0.4;
        }
        if (ball.x > PITCH.right + GOAL_DEPTH) {
          ball.x = PITCH.right + GOAL_DEPTH;
          ball.vx = -Math.abs(ball.vx) * 0.4;
        }
      }
    }

    // --- keeper saves ------------------------------------------------------------
    // Only a shot counts: the ball must be travelling fast toward the goal.
    // A slow ball near the keeper is picked up by the normal pickup rule, not
    // parried, or the keeper would "save" the same ball every step.
    if (!ball.carrier) {
      for (const keeper of players.filter((p) => p.role === 'keeper')) {
        if (keeper.saveWait > 0) keeper.saveWait -= dt;
        const towardGoal = keeper.team === 'home' ? ball.vx < -250 : ball.vx > 250;
        if (!towardGoal || keeper.saveWait > 0) continue;
        const d = dist(keeper.x, keeper.y, ball.x, ball.y);
        const baseReach = ball.z > AIR_Z ? KEEPER_REACH_HIGH : KEEPER_REACH;
        // Home keeper reaches a little less, away keeper a little more
        // (see keeperStep).
        const reach = keeper.team === 'home' ? baseReach - 4 : baseReach + 2;
        if (d < reach + BALL_R && ball.z < 44) {
          // Parry it away from the goal, out toward the wing.
          const away = keeper.team === 'home' ? 1 : -1;
          const side = ball.y < PITCH_CY ? -1 : 1;
          ball.vx = away * random.range(300, 430);
          ball.vy = side * random.range(140, 260);
          ball.vz = random.range(20, 55);
          ball.lastTouch = keeper.team;
          keeper.saveWait = 0.9;
          events |= EVENT_SAVE;
          break;
        }
      }
    }

    // --- tackles: a sustained press wins the ball --------------------------------
    if (ball.carrier) {
      const cp = ball.carrier;
      let won = null;
      for (const foe of players) {
        if (foe.team === cp.team || foe.role === 'keeper') continue;
        if (dist(foe.x, foe.y, cp.x, cp.y) < TACKLE_RADIUS) {
          foe.pressed = (foe.pressed || 0) + dt;
          if (foe.pressed >= TACKLE_TIME) won = foe;
        } else {
          foe.pressed = 0;
        }
      }
      if (won) {
        ball.carrier = won;
        ball.lastTouch = won.team;
        won.pressed = 0;
        events |= EVENT_TACKLE;
        // Control follows the ball when our side wins it back.
        if (won.team === 'home') world.controlledIndex = won.id;
      }
    }

    // --- loose-ball pickups -------------------------------------------------------
    // Only a slow ball can be trapped. A fast shot must be parried by the
    // keeper save above or fly in; letting anyone catch a 700-speed shot
    // would make every shot on target die at the keeper's feet.
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    if (!ball.carrier && ball.z < AIR_Z && ballSpeed < 260) {
      let best = null;
      let bestD = PICKUP_RADIUS;
      for (const p of players) {
        const d = dist(p.x, p.y, ball.x, ball.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) {
        ball.carrier = best;
        ball.lastTouch = best.team;
        if (best.team === 'home') world.controlledIndex = best.id;
      }
    }

    // Control follows the ball: when our side has it, drive the carrier; when
    // it is loose or theirs, drive the home player nearest the ball. The
    // keeper is never user-driven: if the keeper has it, drive the nearest
    // outfield player instead and let the keeper clear it.
    if (ball.carrier && ball.carrier.team === 'home' && ball.carrier.role !== 'keeper') {
      world.controlledIndex = ball.carrier.id;
    } else {
      const near = nearest('home', ball.x, ball.y);
      // nearest() returns any home player; skip the keeper for control.
      let pick = near;
      if (pick && pick.role === 'keeper') {
        pick = null;
        let bestD = Infinity;
        for (const p of players) {
          if (p.team !== 'home' || p.role === 'keeper') continue;
          const d = dist(p.x, p.y, ball.x, ball.y);
          if (d < bestD) {
            bestD = d;
            pick = p;
          }
        }
      }
      if (pick) world.controlledIndex = pick.id;
    }

    // Trail for the motion blur on fast balls.
    world.trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (world.trail.length > 14) world.trail.shift();

    return events;
  }

  function state() {
    return {
      players: players.map((p) => ({
        id: p.id,
        team: p.team,
        num: p.num,
        role: p.role,
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        stamina: p.stamina,
        hasBall: world.ball.carrier === p,
        controlled: p.id === world.controlledIndex,
      })),
      ball: {
        x: world.ball.x,
        y: world.ball.y,
        z: world.ball.z,
        vx: world.ball.vx,
        vy: world.ball.vy,
        carrierId: world.ball.carrier ? world.ball.carrier.id : null,
        lastTouch: world.ball.lastTouch,
      },
      trail: world.trail.map((t) => ({ x: t.x, y: t.y, z: t.z })),
      score: { home: world.score.home, away: world.score.away },
      clock: world.clock,
      phase: world.phase,
      controlledIndex: world.controlledIndex,
      goalScorer: world.goalScorer,
      goalTimer: world.goalTimer,
      elapsed: world.elapsed,
    };
  }

  world.step = step;
  world.state = state;
  world.ballCarrier = () => world.ball.carrier;
  world.resetKickoff = resetKickoff;
  world.kickoff = () => {
    // From the title screen: start the match.
    if (world.phase === 'title' || world.phase === 'fulltime') {
      world.score = { home: 0, away: 0 };
      world.clock = MATCH_SECONDS;
      world.elapsed = 0;
      resetKickoff('home');
    }
  };
  return world;
}
