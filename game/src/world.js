// Sunset Strikers — the match itself. Owns the players, the ball, the score and
// the clock, and advances them one fixed step at a time. Rendering never touches
// this state except to read it; input arrives as a direction plus action flags.
import {
  BALL_RADIUS,
  CENTRE,
  FORMATION,
  GOAL,
  GOAL_MOUTH,
  MATCH_SECONDS,
  PITCH,
  PLAYER_RADIUS,
  SPEED,
  STAMINA,
  STEP,
  TEAMS,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

const GOAL_CELEBRATION = 2.6;
const KICKOFF_PAUSE = 1.0;
const TACKLE_TIME = 0.6;
const CONTROL_RADIUS = 26;
const DRIBBLE_RADIUS = 30;
const SAVE_RADIUS = 30;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A player: team, role, spot on the pitch, pace and the stamina that fuels a sprint. */
function makePlayer(team, index, spot) {
  return {
    team,
    index,
    role: spot.role,
    number: index + 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    stamina: STAMINA.max,
    canSprint: true,
    tackleClock: 0,
    targetX: 0,
    targetY: 0,
  };
}

export function createWorld(random) {
  const players = [];
  for (let index = 0; index < FORMATION.length; index += 1) {
    players.push(makePlayer('home', index, FORMATION[index]));
    players.push(makePlayer('away', index, FORMATION[index]));
  }

  const world = {
    random,
    players,
    ball: { x: CENTRE.x, y: CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, lastTouch: 'home' },
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    phase: PHASE_KICKOFF,
    phaseTime: 0,
    kickoffTeam: 'home',
    controlledIndex: 4,
    goalScorer: null,
    crowd: 0,
    steps: 0,
  };

  /** Put both teams on their formation spots for a kick-off by `team`. */
  function placeKickoff(team) {
    const direction = team === 'home' ? 1 : -1;
    for (const player of players) {
      const spot = FORMATION[player.index];
      const homeX = PITCH.left + spot.x * (PITCH.right - PITCH.left);
      const x = player.team === 'home' ? homeX : PITCH.right - (homeX - PITCH.left);
      const y = PITCH.top + spot.y * (PITCH.bottom - PITCH.top);
      player.x = x;
      player.y = y;
      player.vx = 0;
      player.vy = 0;
      player.tackleClock = 0;
      player.targetX = x;
      player.targetY = y;
    }
    // The kicking forward stands on the ball; the other forward waits outside the circle.
    const kicker = players.find((p) => p.team === team && p.role === 'FW');
    kicker.x = CENTRE.x - direction * 16;
    kicker.y = CENTRE.y;
    const other = players.find((p) => p.team !== team && p.role === 'FW');
    other.x = CENTRE.x + direction * 110;
    other.y = CENTRE.y - 40;
    world.ball.x = CENTRE.x;
    world.ball.y = CENTRE.y;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
    world.ball.lastTouch = team;
    world.controlledIndex = players.indexOf(kicker);
    world.phase = PHASE_KICKOFF;
    world.phaseTime = 0;
    world.kickoffTeam = team;
  }

  function homePlayers() {
    return players.filter((p) => p.team === 'home');
  }

  function awayPlayers() {
    return players.filter((p) => p.team === 'away');
  }

  function opponentGoal(team) {
    return team === 'home' ? { x: PITCH.right, y: CENTRE.y } : { x: PITCH.left, y: CENTRE.y };
  }

  function ownGoal(team) {
    return team === 'home' ? { x: PITCH.left, y: CENTRE.y } : { x: PITCH.right, y: CENTRE.y };
  }

  /** The player of `team` nearest the ball. */
  function nearestToBall(team) {
    let best = null;
    let bestDistance = Infinity;
    for (const player of players) {
      if (player.team !== team) continue;
      const d = distance(player.x, player.y, world.ball.x, world.ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = player;
      }
    }
    return best;
  }

  /** Who, if anyone, has the ball under control right now. */
  function ballCarrier() {
    if (world.ball.z > 2) return null;
    let best = null;
    let bestDistance = Infinity;
    for (const player of players) {
      const d = distance(player.x, player.y, world.ball.x, world.ball.y);
      if (d < CONTROL_RADIUS && d < bestDistance) {
        bestDistance = d;
        best = player;
      }
    }
    return best;
  }

  /** Steer `player` toward (tx, ty) at `speed`, easing into the spot. */
  function moveToward(player, tx, ty, speed, dt) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      player.vx = 0;
      player.vy = 0;
      return;
    }
    const want = Math.min(speed, (d / dt) * 0.25);
    player.vx = (dx / d) * want;
    player.vy = (dy / d) * want;
  }

  /** Where a player without the ball should stand: formation shifted toward the ball. */
  function supportSpot(player) {
    const spot = FORMATION[player.index];
    const baseX = player.team === 'home'
      ? PITCH.left + spot.x * (PITCH.right - PITCH.left)
      : PITCH.right - spot.x * (PITCH.right - PITCH.left);
    const baseY = PITCH.top + spot.y * (PITCH.bottom - PITCH.top);
    const ball = world.ball;
    const pull = player.role === 'GK' ? 0.08 : 0.3;
    const tx = clamp(baseX + (ball.x - baseX) * pull, PITCH.left + 20, PITCH.right - 20);
    const ty = clamp(baseY + (ball.y - baseY) * pull, PITCH.top + 20, PITCH.bottom - 20);
    return { x: tx, y: ty };
  }

  /** The goalkeeper's spot: on the line, shadowing the ball's height. Staying on
   * the line keeps the keeper inside the save's reach; coming off it would put
   * the ball past the keeper before the line is reached. */
  function keeperSpot(player) {
    const goal = ownGoal(player.team);
    const lineX = goal.x + (player.team === 'home' ? 18 : -18);
    const ball = world.ball;
    const ty = clamp(CENTRE.y + (ball.y - CENTRE.y) * 0.42, GOAL.mouthTop + 10, GOAL.mouthBottom - 10);
    return { x: lineX, y: ty };
  }

  function kickBall(fromX, fromY, toX, toY, speed, lift) {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const d = Math.hypot(dx, dy) || 1;
    world.ball.vx = (dx / d) * speed;
    world.ball.vy = (dy / d) * speed;
    world.ball.vz = lift;
    world.ball.z = Math.max(world.ball.z, 0.1);
  }

  /** Pick the teammate best placed to receive a pass from `player` toward (dx, dy). */
  function passTarget(player, dx, dy) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== player.team || mate === player) continue;
      const mx = mate.x - player.x;
      const my = mate.y - player.y;
      const d = Math.hypot(mx, my);
      if (d < 30) continue;
      const forward = (mx * dx + my * dy) / (d || 1);
      const openness = 1 - nearestOpponentDistance(mate) / 200;
      const score = forward * 2 + (1 - d / 900) + openness;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function nearestOpponentDistance(player) {
    let best = Infinity;
    for (const other of players) {
      if (other.team === player.team) continue;
      best = Math.min(best, distance(player.x, player.y, other.x, other.y));
    }
    return best;
  }

  function shootAtGoal(player) {
    const goal = opponentGoal(player.team);
    const aimY = clamp(
      CENTRE.y + (random() - 0.5) * (GOAL_MOUTH - 60),
      GOAL.mouthTop + 25,
      GOAL.mouthBottom - 25,
    );
    const d = distance(player.x, player.y, goal.x, goal.y);
    const power = clamp(SPEED.shoot + (1 - d / 900) * 90, SPEED.shoot, SPEED.shootMax);
    kickBall(player.x, player.y, goal.x, aimY, power, 260 + random() * 120);
  }

  function passBall(player, dx, dy) {
    const target = passTarget(player, dx, dy);
    if (!target) return false;
    const lead = 0.25;
    kickBall(
      player.x,
      player.y,
      target.x + target.vx * lead,
      target.y + target.vy * lead,
      SPEED.pass,
      0,
    );
    world.ball.lastTouch = player.team;
    return true;
  }

  /** One AI brain for a player without the ball, and for the away side with it. */
  function aiStep(player, dt, carrier) {
    const ball = world.ball;
    if (player.role === 'GK') {
      const spot = keeperSpot(player);
      moveToward(player, spot.x, spot.y, SPEED.goalkeeper, dt);
      return;
    }
    if (carrier && carrier.team === player.team) {
      // A teammate has it: spread out, and one runner goes beyond the ball.
      const spot = supportSpot(player);
      const isRunner = player.role === 'MF' && ball.x > CENTRE.x - 100 && player.team === 'home'
        || player.role === 'MF' && ball.x < CENTRE.x + 100 && player.team === 'away';
      if (isRunner) {
        const goal = opponentGoal(player.team);
        moveToward(player, goal.x + (player.team === 'home' ? -160 : 160), clamp(ball.y, 180, 570), SPEED.ai, dt);
      } else {
        moveToward(player, spot.x, spot.y, SPEED.ai, dt);
      }
      return;
    }
    if (carrier) {
      // The other team has it: the two nearest press, the rest cover.
      const pressers = players
        .filter((p) => p.team === player.team && p.role !== 'GK')
        .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y))
        .slice(0, 2);
      if (pressers.includes(player)) {
        moveToward(player, ball.x, ball.y, SPEED.ai + 12, dt);
      } else {
        const spot = supportSpot(player);
        moveToward(player, spot.x, spot.y, SPEED.ai, dt);
      }
      return;
    }
    // Loose ball: the nearest of each team chases it.
    const chaser = nearestToBall(player.team);
    if (chaser === player) moveToward(player, ball.x, ball.y, SPEED.ai + 14, dt);
    else {
      const spot = supportSpot(player);
      moveToward(player, spot.x, spot.y, SPEED.ai, dt);
    }
  }

  /** The away side's decisions with the ball: dribble, pass under pressure, shoot in range. */
  function aiWithBall(player, dt) {
    const goal = opponentGoal(player.team);
    const goalDistance = distance(player.x, player.y, goal.x, goal.y);
    const pressure = nearestOpponentDistance(player);
    const dirX = goal.x > player.x ? 1 : -1;
    if (player.role === 'GK') {
      // Claim it and clear it: up the pitch to a teammate, never a dribble.
      passBall(player, dirX, player.y > CENTRE.y ? -1 : 1);
      return EVENT_KICK;
    }
    if (goalDistance < 300 && (pressure > 55 || random() < 0.008)) {
      shootAtGoal(player);
      return EVENT_KICK;
    }
    // Pressed? Lay it off quickly — a pass beats the press, a dribble into it does not.
    if (pressure < 80 && random() < 0.05) {
      passBall(player, dirX, random() < 0.5 ? -1 : 1);
      return EVENT_KICK;
    }
    // Dribbling with the ball is slower than running without it, so a pressing
    // defender can close the carrier down.
    moveToward(player, goal.x, clamp(player.y + (random() - 0.5) * 60, 140, 610), SPEED.dribble, dt);
    return EVENT_NONE;
  }

  function applyBall(dt) {
    const ball = world.ball;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.z > 0 || ball.vz > 0) {
      ball.z += ball.vz * dt;
      ball.vz -= 1500 * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = 0;
      }
    }
    const damp = Math.exp(-1.1 * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < 6) {
      ball.vx = 0;
      ball.vy = 0;
    }
    // Top and bottom walls keep the ball in play.
    if (ball.y < PITCH.top + BALL_RADIUS) {
      ball.y = PITCH.top + BALL_RADIUS;
      ball.vy = Math.abs(ball.vy) * 0.7;
    }
    if (ball.y > PITCH.bottom - BALL_RADIUS) {
      ball.y = PITCH.bottom - BALL_RADIUS;
      ball.vy = -Math.abs(ball.vy) * 0.7;
    }
    // Goal lines outside the mouth are walls too; inside the mouth a low ball scores.
    const inMouth = ball.y > GOAL.mouthTop && ball.y < GOAL.mouthBottom;
    if (ball.x < PITCH.left + BALL_RADIUS) {
      if (inMouth && ball.z < GOAL.barHeight) return 'away-goal';
      if (inMouth && ball.z >= GOAL.barHeight) {
        ball.vx = Math.abs(ball.vx) * 0.55;
        ball.x = PITCH.left + BALL_RADIUS;
      } else {
        ball.x = PITCH.left + BALL_RADIUS;
        ball.vx = Math.abs(ball.vx) * 0.7;
      }
    }
    if (ball.x > PITCH.right - BALL_RADIUS) {
      if (inMouth && ball.z < GOAL.barHeight) return 'home-goal';
      if (inMouth && ball.z >= GOAL.barHeight) {
        ball.vx = -Math.abs(ball.vx) * 0.55;
        ball.x = PITCH.right - BALL_RADIUS;
      } else {
        ball.x = PITCH.right - BALL_RADIUS;
        ball.vx = -Math.abs(ball.vx) * 0.7;
      }
    }
    return null;
  }

  function applyKeeperSave() {
    const ball = world.ball;
    // A ball over the bar cannot be saved; a rising ball is harder to reach —
    // the keeper's reach shrinks as the ball climbs.
    if (ball.z > GOAL.barHeight) return false;
    const reach = SAVE_RADIUS - ball.z * 0.4;
    for (const player of players) {
      if (player.role !== 'GK') continue;
      const goal = ownGoal(player.team);
      const nearLine = Math.abs(ball.x - goal.x) < 46;
      if (!nearLine) continue;
      // Only a ball actually travelling at the goal can be saved; a slow ball
      // rolling near the line is claimed by the keeper's positioning instead,
      // so the keeper never ends up juggling it on the spot.
      const towardGoal = player.team === 'home' ? ball.vx < -150 : ball.vx > 150;
      if (!towardGoal) continue;
      if (distance(player.x, player.y, ball.x, ball.y) < reach) {
        // A proper parry: most of the pace comes back off the gloves, upfield.
        ball.vx = -ball.vx * 0.75;
        ball.vy = (random() - 0.5) * 400;
        ball.vz = 80;
        ball.x = clamp(ball.x, PITCH.left + 30, PITCH.right - 30);
        ball.lastTouch = player.team;
        return true;
      }
    }
    return false;
  }

  function movePlayers(dt) {
    for (const player of players) {
      player.x = clamp(player.x + player.vx * dt, PITCH.left - 10, PITCH.right + 10);
      player.y = clamp(player.y + player.vy * dt, PITCH.top - 10, PITCH.bottom + 10);
      // Players stay out of the goal mouths.
      if (player.role !== 'GK') {
        if (player.x < PITCH.left + PLAYER_RADIUS && player.y > GOAL.mouthTop && player.y < GOAL.mouthBottom) {
          player.x = PITCH.left + PLAYER_RADIUS;
        }
        if (player.x > PITCH.right - PLAYER_RADIUS && player.y > GOAL.mouthTop && player.y < GOAL.mouthBottom) {
          player.x = PITCH.right - PLAYER_RADIUS;
        }
      }
    }
  }

  function dribbleCarrier(carrier, dt) {
    const ball = world.ball;
    const dx = ball.x - carrier.x;
    const dy = ball.y - carrier.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = Math.hypot(carrier.vx, carrier.vy);
    if (speed > 20) {
      // The ball travels with the carrier, a step ahead of their feet.
      ball.vx = carrier.vx;
      ball.vy = carrier.vy;
    } else {
      ball.x = carrier.x + (dx / d) * 18;
      ball.y = carrier.y + (dy / d) * 18;
      ball.vx *= 0.8;
      ball.vy *= 0.8;
    }
    ball.lastTouch = carrier.team;
  }

  function tackleCheck(carrier, dt) {
    for (const other of players) {
      if (other.team === carrier.team) continue;
      if (distance(other.x, other.y, world.ball.x, world.ball.y) < 24) {
        other.tackleClock += dt;
        if (other.tackleClock > TACKLE_TIME) {
          other.tackleClock = 0;
          world.ball.vx = (random() - 0.5) * 260;
          world.ball.vy = (random() - 0.5) * 260;
          world.ball.lastTouch = other.team;
          return other;
        }
      } else {
        other.tackleClock = 0;
      }
    }
    return null;
  }

  function switchControlToNearestHome() {
    const nearest = nearestToBall('home');
    if (nearest) world.controlledIndex = players.indexOf(nearest);
  }

  function step(dt, input) {
    let events = EVENT_NONE;
    world.steps += 1;
    world.phaseTime += dt;
    world.crowd = Math.max(0, world.crowd - dt * 0.25);

    if (world.phase === PHASE_FULLTIME) return events;

    if (world.phase === PHASE_GOAL) {
      if (world.phaseTime >= GOAL_CELEBRATION) {
        placeKickoff(world.goalScorer === 'home' ? 'away' : 'home');
      }
      return events;
    }

    if (world.phase === PHASE_KICKOFF) {
      if (world.phaseTime >= KICKOFF_PAUSE) {
        world.phase = PHASE_PLAY;
        world.phaseTime = 0;
      }
      return events;
    }

    // PHASE_PLAY
    world.clock -= dt;
    if (world.clock <= 0) {
      world.clock = 0;
      world.phase = PHASE_FULLTIME;
      world.phaseTime = 0;
      return EVENT_FULLTIME;
    }

    const carrier = ballCarrier();
    const controlled = players[world.controlledIndex];

    // The human player: move, sprint, pass, shoot.
    if (controlled) {
      const dir = input.direction;
      const dirLength = Math.hypot(dir.x, dir.y);
      let speed = SPEED.walk;
      if (input.sprint && dirLength > 0.1) {
        if (controlled.canSprint && controlled.stamina > 0) {
          // Sprinting with the ball is slower than sprinting without it.
          speed = carrier === controlled ? SPEED.sprintWithBall : SPEED.sprint;
          controlled.stamina = Math.max(0, controlled.stamina - STAMINA.sprintDrain * dt);
          if (controlled.stamina <= 0) controlled.canSprint = false;
        }
      } else {
        controlled.stamina = Math.min(STAMINA.max, controlled.stamina + STAMINA.regen * dt);
        if (controlled.stamina > STAMINA.sprintFloor) controlled.canSprint = true;
      }
      if (dirLength > 0.1) {
        controlled.vx = (dir.x / dirLength) * speed;
        controlled.vy = (dir.y / dirLength) * speed;
      } else {
        controlled.vx = 0;
        controlled.vy = 0;
      }
      if (carrier === controlled) {
        if (input.pass) {
          const px = dirLength > 0.1 ? dir.x / dirLength : 1;
          const py = dirLength > 0.1 ? dir.y / dirLength : 0;
          if (passBall(controlled, px, py)) events |= EVENT_KICK;
        } else if (input.shoot) {
          if (input.aim) shootAtPoint(controlled, input.aim.x, input.aim.y);
          else shootAtGoal(controlled);
          events |= EVENT_KICK;
        }
      }
    }

    // Everyone else thinks: a player with the ball dribbles, passes under
    // pressure and shoots in range; the rest press, cover or chase.
    for (const player of players) {
      if (player === controlled) continue;
      if (carrier && carrier === player) {
        events |= aiWithBall(player, dt);
      } else {
        aiStep(player, dt, carrier);
      }
    }

    // The carrier dribbles; a close opponent can win it back.
    const carrierNow = ballCarrier();
    if (carrierNow) {
      dribbleCarrier(carrierNow, dt);
      const tackler = tackleCheck(carrierNow, dt);
      if (tackler && tackler.team === 'home') switchControlToNearestHome();
    }

    const goalLine = applyBall(dt);
    if (goalLine === 'home-goal' || goalLine === 'away-goal') {
      if (!applyKeeperSave()) {
        const scoring = goalLine === 'home-goal' ? 'home' : 'away';
        world.score[scoring] += 1;
        world.goalScorer = scoring;
        world.phase = PHASE_GOAL;
        world.phaseTime = 0;
        world.crowd = 1;
        return EVENT_GOAL;
      }
      events |= EVENT_SAVE;
    } else if (applyKeeperSave()) {
      events |= EVENT_SAVE;
    }

    movePlayers(dt);

    // Control follows the ball when the home side wins it.
    const newCarrier = ballCarrier();
    if (newCarrier && newCarrier.team === 'home' && players[world.controlledIndex] !== newCarrier) {
      const nearest = nearestToBall('home');
      if (nearest && distance(nearest.x, nearest.y, world.ball.x, world.ball.y) < DRIBBLE_RADIUS) {
        world.controlledIndex = players.indexOf(nearest);
      }
    }
    return events;
  }

  function shootAtPoint(player, x, y) {
    const d = distance(player.x, player.y, x, y);
    const power = clamp(SPEED.shoot + (1 - d / 900) * 90, SPEED.shoot, SPEED.shootMax);
    kickBall(player.x, player.y, x, y, power, 240 + random() * 120);
  }

  function reset() {
    world.score = { home: 0, away: 0 };
    world.clock = MATCH_SECONDS;
    world.goalScorer = null;
    world.crowd = 0;
    world.steps = 0;
    for (const player of players) player.stamina = STAMINA.max;
    placeKickoff('home');
  }

  function state() {
    return world;
  }

  reset();
  return { state, step, reset, placeKickoff, ballCarrier, nearestToBall, shootAtGoal, passBall, switchControlToNearestHome };
}
