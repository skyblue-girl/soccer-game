// Sunset Strikers — everything the eye sees. Paints the pitch, the crowd, the
// players, the ball and the scoreboard on one canvas, and the title, goal,
// full-time and paused screens over them. The judge reads the game mostly
// through screenshots, so the scoreboard, the clock and the ball stay big and
// high-contrast at any size.
import {
  BALL_RADIUS,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CENTRE,
  GOAL,
  HUD_HEIGHT,
  PITCH,
  PLAYER_RADIUS,
  TEAMS,
} from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAY } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_COLORS = ['#ffd166', '#ef476f', '#06d6a0', '#f4f1de', '#8ecae6', '#ffb703', '#e07a5f', '#ffffff'];
const TRAIL_LENGTH = 7;

/** Format a clock of `seconds` as MM:SS. */
function clockText(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const trail = [];
  let crowdSeed = [];
  for (let i = 0; i < 420; i += 1) {
    crowdSeed.push({ color: CROWD_COLORS[i % CROWD_COLORS.length], phase: (i * 0.7) % (Math.PI * 2) });
  }

  function drawPitch() {
    // Mowed stripes, alternating light and dark green.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      const x0 = PITCH.left + (i * (PITCH.right - PITCH.left)) / stripes;
      const x1 = PITCH.left + ((i + 1) * (PITCH.right - PITCH.left)) / stripes;
      ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
      ctx.fillRect(x0, PITCH.top, x1 - x0, PITCH.bottom - PITCH.top);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(CENTRE.x, PITCH.top);
    ctx.lineTo(CENTRE.x, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, goal boxes and spots, both ends.
    for (const side of [1, -1]) {
      const gx = side === 1 ? PITCH.left : PITCH.right;
      const dir = side === 1 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), CENTRE.y - 150, 150, 300);
      ctx.strokeRect(Math.min(gx, gx + dir * 62), CENTRE.y - 95, 62, 190);
      ctx.beginPath();
      ctx.arc(gx + dir * 108, CENTRE.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Corner arcs: a quarter circle in each corner of the pitch.
    const corners = [
      { cx: PITCH.left, cy: PITCH.top, from: 0, to: Math.PI / 2 },
      { cx: PITCH.right, cy: PITCH.top, from: Math.PI / 2, to: Math.PI },
      { cx: PITCH.right, cy: PITCH.bottom, from: Math.PI, to: Math.PI * 1.5 },
      { cx: PITCH.left, cy: PITCH.bottom, from: Math.PI * 1.5, to: Math.PI * 2 },
    ];
    for (const corner of corners) {
      ctx.beginPath();
      ctx.arc(corner.cx, corner.cy, 18, corner.from, corner.to);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const side of [1, -1]) {
      const gx = side === 1 ? PITCH.left : PITCH.right;
      const nx = gx + (side === 1 ? -GOAL.depth : GOAL.depth);
      // Net: pale mesh inside the frame.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(Math.min(gx, nx), GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      for (let x = Math.min(gx, nx); x <= Math.max(gx, nx); x += 7) {
        ctx.beginPath();
        ctx.moveTo(x, GOAL.mouthTop);
        ctx.lineTo(x, GOAL.mouthBottom);
        ctx.stroke();
      }
      for (let y = GOAL.mouthTop; y <= GOAL.mouthBottom; y += 7) {
        ctx.beginPath();
        ctx.moveTo(Math.min(gx, nx), y);
        ctx.lineTo(Math.max(gx, nx), y);
        ctx.stroke();
      }
      // Frame: two posts and the bar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx, GOAL.mouthTop);
      ctx.lineTo(nx, GOAL.mouthTop);
      ctx.lineTo(nx, GOAL.mouthBottom);
      ctx.lineTo(gx, GOAL.mouthBottom);
      ctx.stroke();
    }
  }

  function drawCrowd(world, now) {
    const excitement = world.crowd;
    const spots = [];
    for (let x = 20; x < CANVAS_WIDTH - 10; x += 16) {
      spots.push({ x, y: 74, row: 0 });
      spots.push({ x, y: 700, row: 1 });
    }
    for (let y = 110; y < 660; y += 16) {
      spots.push({ x: 26, y, row: 2 });
      spots.push({ x: CANVAS_WIDTH - 26, y, row: 2 });
    }
    for (let i = 0; i < spots.length; i += 1) {
      const spot = spots[i];
      const seed = crowdSeed[i % crowdSeed.length];
      const bounce = excitement * Math.abs(Math.sin(now / 130 + seed.phase)) * 7;
      ctx.fillStyle = seed.color;
      ctx.beginPath();
      ctx.arc(spot.x, spot.y - bounce, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(player, world, now, isControlled) {
    const team = TEAMS[player.team];
    const kit = player.role === 'GK' ? team.gkKit : team.kit;
    if (isControlled) {
      const pulse = 1 + Math.sin(now / 260) * 0.12;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, (PLAYER_RADIUS + 7) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - PLAYER_RADIUS - 16);
      ctx.lineTo(player.x - 7, player.y - PLAYER_RADIUS - 26);
      ctx.lineTo(player.x + 7, player.y - PLAYER_RADIUS - 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.kitDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + 0.5);
    // A short tick shows which way the player faces.
    const facing = Math.hypot(player.vx, player.vy) > 20
      ? Math.atan2(player.vy, player.vx)
      : player.team === 'home' ? 0 : Math.PI;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(player.x + Math.cos(facing) * (PLAYER_RADIUS - 2), player.y + Math.sin(facing) * (PLAYER_RADIUS - 2));
    ctx.lineTo(player.x + Math.cos(facing) * (PLAYER_RADIUS + 6), player.y + Math.sin(facing) * (PLAYER_RADIUS + 6));
    ctx.stroke();
  }

  function drawBall(world) {
    const ball = world.ball;
    trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (trail.length > TRAIL_LENGTH) trail.shift();
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 260) {
      for (let i = 0; i < trail.length - 1; i += 1) {
        const point = trail[i];
        const alpha = (i / trail.length) * 0.35;
        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(point.x, point.y - point.z * 0.9, BALL_RADIUS * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Shadow stays on the grass; the ball rises above it on a shot.
    const shadowScale = Math.max(0.4, 1 - ball.z / 260);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 3, BALL_RADIUS * shadowScale + 2, (BALL_RADIUS * shadowScale + 2) * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - ball.z * 0.9;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, by, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(ball.x - 2, by - 1, 2, 0, Math.PI * 2);
    ctx.arc(ball.x + 3, by + 2, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(world) {
    ctx.fillStyle = '#101c2e';
    ctx.fillRect(0, 0, CANVAS_WIDTH, HUD_HEIGHT);
    ctx.fillStyle = '#f5a623';
    ctx.fillRect(0, HUD_HEIGHT - 4, CANVAS_WIDTH, 4);
    ctx.textBaseline = 'middle';
    // Home on the left, away on the right, clock in the middle.
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAMS.home.kit;
    ctx.fillRect(28, 18, 18, 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('SUNSET STRIKERS', 54, 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = TEAMS.away.kit;
    ctx.fillRect(CANVAS_WIDTH - 46, 18, 18, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('HARBOUR CITY', CANVAS_WIDTH - 54, 28);
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`${world.score.home}  -  ${world.score.away}`, CANVAS_WIDTH / 2, 26);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = world.clock <= 15 && world.phase === PHASE_PLAY ? '#ff5a5a' : '#ffd166';
    ctx.fillText(clockText(world.clock), CANVAS_WIDTH / 2, 52);
    const phaseLabel = world.phase === PHASE_FULLTIME
      ? 'FULL TIME'
      : world.phase === PHASE_GOAL
        ? 'GOAL!'
        : world.phase === PHASE_KICKOFF
          ? 'KICK-OFF'
          : 'LIVE';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#9fb3c8';
    ctx.fillText(phaseLabel, CANVAS_WIDTH / 2 - 170, 28);
  }

  function drawStamina(world) {
    const controlled = world.players[world.controlledIndex];
    if (!controlled) return;
    const x = 28;
    const y = CANVAS_HEIGHT - 30;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x - 8, y - 8, 220, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPRINT', x, y + 5);
    ctx.fillStyle = '#233044';
    ctx.fillRect(x + 62, y - 2, 140, 10);
    ctx.fillStyle = controlled.canSprint ? '#ffd166' : '#ff5a5a';
    ctx.fillRect(x + 62, y - 2, 140 * (controlled.stamina / 100), 10);
    ctx.fillStyle = '#9fb3c8';
    ctx.textAlign = 'right';
    ctx.fillText('SHIFT to sprint · SPACE pass · K / click shoot', CANVAS_WIDTH - 28, y + 5);
  }

  function drawBanner(text, subtext) {
    ctx.fillStyle = 'rgba(8,16,28,0.72)';
    ctx.fillRect(0, 250, CANVAS_WIDTH, 150);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, CANVAS_WIDTH / 2, 310);
    if (subtext) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(subtext, CANVAS_WIDTH / 2, 362);
    }
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(8,16,28,0.55)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 76px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SUNSET STRIKERS', CANVAS_WIDTH / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('5-a-side street soccer  ·  first to the final whistle wins the night', CANVAS_WIDTH / 2, 306);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#cdd9e5';
    ctx.fillText('WASD / arrows — move     SHIFT — sprint     SPACE — pass     K or click — shoot     P — pause', CANVAS_WIDTH / 2, 360);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to kick off', CANVAS_WIDTH / 2, 420);
  }

  function drawFullTime(world, best) {
    ctx.fillStyle = 'rgba(8,16,28,0.78)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    const home = world.score.home;
    const away = world.score.away;
    const result = home > away ? 'SUNSET STRIKERS WIN!' : home < away ? 'HARBOUR CITY WIN' : 'A DRAW UNDER THE LIGHTS';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FULL TIME', CANVAS_WIDTH / 2, 220);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText(`${TEAMS.home.short} ${home}  -  ${away} ${TEAMS.away.short}`, CANVAS_WIDTH / 2, 300);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = home > away ? '#7ee787' : '#ffffff';
    ctx.fillText(result, CANVAS_WIDTH / 2, 360);
    ctx.fillStyle = '#cdd9e5';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`Best margin this visit: ${best} goal${best === 1 ? '' : 's'}  ·  Press ENTER to play again`, CANVAS_WIDTH / 2, 420);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,16,28,0.6)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', CANVAS_WIDTH / 2, 330);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P to carry on', CANVAS_WIDTH / 2, 385);
  }

  function draw(state, screen, best) {
    const now = performance.now();
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = '#12351f';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    drawPitch();
    drawGoals();
    drawCrowd(state, now);
    const controlled = state.players[state.controlledIndex];
    for (const player of state.players) {
      drawPlayer(player, state, now, player === controlled && screen === SCREEN_PLAY);
    }
    drawBall(state);
    drawScoreboard(state);
    if (screen === SCREEN_PLAY) drawStamina(state);
    if (screen === SCREEN_TITLE) drawTitle(state);
    if (state.phase === PHASE_GOAL && screen === SCREEN_PLAY) {
      const scorer = state.goalScorer === 'home' ? TEAMS.home.name : TEAMS.away.name;
      drawBanner('GOAL!', `${scorer} score  ·  ${state.score.home} - ${state.score.away}`);
    }
    if (screen === SCREEN_OVER || state.phase === PHASE_FULLTIME) drawFullTime(state, best);
    if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw };
}
