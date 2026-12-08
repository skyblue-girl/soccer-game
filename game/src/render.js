// Sunset Strikers — everything seen: the striped pitch, goals with nets, the
// crowd, the players, the ball with its shadow and trail, the scoreboard and
// the title / goal / full-time screens. All drawing is canvas 2D, no images.

import {
  BALL_R,
  CANVAS_H,
  CANVAS_W,
  COLOURS,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_TOP,
  KEEPER_R,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_R,
  SCOREBAR_H,
} from './config.js';
import { createRandom } from './random.js';

// The crowd: dots ringing the pitch, placed once from a fixed seed so they
// never jump between frames.
const crowdRandom = createRandom(20261207);
const CROWD = [];
for (let i = 0; i < 260; i++) {
  const side = i % 4;
  let x;
  let y;
  if (side === 0) {
    x = crowdRandom.range(8, CANVAS_W - 8);
    y = crowdRandom.range(SCOREBAR_H + 6, PITCH.top - 8);
  } else if (side === 1) {
    x = crowdRandom.range(8, CANVAS_W - 8);
    y = crowdRandom.range(PITCH.bottom + 8, CANVAS_H - 8);
  } else if (side === 2) {
    x = crowdRandom.range(6, PITCH.left - 8);
    y = crowdRandom.range(PITCH.top, PITCH.bottom);
  } else {
    x = crowdRandom.range(PITCH.right + 8, CANVAS_W - 6);
    y = crowdRandom.range(PITCH.top, PITCH.bottom);
  }
  const palette = ['#f5a623', '#2fb3a3', '#e5484d', '#f2f5f9', '#8b5cf6', '#f7d774'];
  CROWD.push({ x, y, r: crowdRandom.range(1.6, 3.4), color: crowdRandom.pick(palette), hop: crowdRandom.range(0, Math.PI * 2) });
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds - 0.001));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function phaseLabel(phase, paused) {
  if (paused) return 'PAUSED';
  if (phase === 'title') return 'KICK-OFF';
  if (phase === 'play') return 'LIVE';
  if (phase === 'goal') return 'GOAL!';
  if (phase === 'fulltime') return 'FULL TIME';
  return '';
}

function drawCrowd(ctx, excited, time) {
  for (const dot of CROWD) {
    const jump = excited ? Math.abs(Math.sin(time * 6 + dot.hop)) * 3 : 0;
    ctx.fillStyle = dot.color;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPitch(ctx) {
  // Mow stripes.
  const stripes = 10;
  const w = (PITCH.right - PITCH.left) / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLOURS.pitchA : COLOURS.pitchB;
    ctx.fillRect(PITCH.left + i * w, PITCH.top, w + 1, PITCH.bottom - PITCH.top);
  }
  // White markings.
  ctx.strokeStyle = COLOURS.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CX, PITCH.top);
  ctx.lineTo(PITCH_CX, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLOURS.line;
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty areas and six-yard boxes, both ends.
  for (const side of [1, -1]) {
    const x0 = side === 1 ? PITCH.left : PITCH.right;
    const dir = side;
    const boxW = 132;
    const boxH = 250;
    const sixW = 56;
    const sixH = 150;
    ctx.strokeRect(
      dir === 1 ? x0 : x0 - boxW,
      PITCH_CY - boxH / 2,
      boxW,
      boxH,
    );
    ctx.strokeRect(
      dir === 1 ? x0 : x0 - sixW,
      PITCH_CY - sixH / 2,
      sixW,
      sixH,
    );
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(x0 + dir * 92, PITCH_CY, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  const corners = [
    [PITCH.left, PITCH.top, 0],
    [PITCH.right, PITCH.top, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI],
    [PITCH.left, PITCH.bottom, -Math.PI / 2],
  ];
  for (const [x, y, a0] of corners) {
    ctx.beginPath();
    ctx.arc(x, y, 16, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  // side: -1 for the home (left) goal, +1 for the away (right) goal.
  const x0 = side === -1 ? PITCH.left - GOAL_DEPTH : PITCH.right;
  const x1 = side === -1 ? PITCH.left : PITCH.right + GOAL_DEPTH;
  // Net: a pale grid.
  ctx.save();
  ctx.fillStyle = 'rgba(226,232,240,0.16)';
  ctx.fillRect(Math.min(x0, x1), GOAL_TOP, Math.abs(x1 - x0), GOAL_BOTTOM - GOAL_TOP);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let x = Math.min(x0, x1) + 6; x < Math.max(x0, x1); x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, GOAL_TOP);
    ctx.lineTo(x, GOAL_BOTTOM);
    ctx.stroke();
  }
  for (let y = GOAL_TOP + 8; y < GOAL_BOTTOM; y += 8) {
    ctx.beginPath();
    ctx.moveTo(Math.min(x0, x1), y);
    ctx.lineTo(Math.max(x0, x1), y);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(side === -1 ? PITCH.left : PITCH.right, GOAL_TOP);
  ctx.lineTo(side === -1 ? PITCH.left : PITCH.right, GOAL_BOTTOM);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(Math.min(x0, x1), GOAL_TOP);
  ctx.lineTo(Math.max(x0, x1), GOAL_TOP);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(Math.min(x0, x1), GOAL_BOTTOM);
  ctx.lineTo(Math.max(x0, x1), GOAL_BOTTOM);
  ctx.stroke();
  ctx.restore();
}

function drawPlayer(ctx, p, time) {
  const r = p.role === 'keeper' ? KEEPER_R : PLAYER_R;
  const base = p.role === 'keeper' ? COLOURS.keeper : p.team === 'home' ? COLOURS.home : COLOURS.away;
  const dark = p.role === 'keeper' ? '#6d28d9' : p.team === 'home' ? COLOURS.homeDark : COLOURS.awayDark;
  // Controlled player's ring.
  if (p.controlled) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + r * 0.75, r * 0.95, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick: the direction the player is running.
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > 30) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + (p.vx / sp) * (r + 6), p.y + (p.vy / sp) * (r + 6));
    ctx.stroke();
  }
  // Number.
  ctx.fillStyle = '#101828';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  void time;
}

function drawBall(ctx, ball, trail) {
  // Trail: fading dots where the ball has been.
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i];
    const a = (i / Math.max(1, trail.length)) * 0.3;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_R * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ground shadow: shrinks and fades as the ball rises.
  const h = Math.max(0, ball.z);
  const shadowScale = Math.max(0.45, 1 - h / 160);
  ctx.fillStyle = `rgba(0,0,0,${(0.35 * shadowScale).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 3, BALL_R * 1.15 * shadowScale, BALL_R * 0.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself, lifted by its height.
  const by = ball.y - h;
  ctx.fillStyle = COLOURS.ball;
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(ball.x - 2, by - 1, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x + 3, by + 2.5, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, s, paused) {
  ctx.fillStyle = COLOURS.board;
  ctx.fillRect(0, 0, CANVAS_W, SCOREBAR_H);
  ctx.fillStyle = COLOURS.boardLine;
  ctx.fillRect(0, SCOREBAR_H - 3, CANVAS_W, 3);
  // Team names.
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillStyle = COLOURS.home;
  ctx.fillRect(24, 24, 16, 16);
  ctx.fillStyle = COLOURS.text;
  ctx.textAlign = 'left';
  ctx.fillText('SUNSET STRIKERS', 48, 32);
  ctx.fillStyle = COLOURS.away;
  ctx.fillRect(CANVAS_W - 40, 24, 16, 16);
  ctx.fillStyle = COLOURS.text;
  ctx.textAlign = 'right';
  ctx.fillText('HARBOUR CITY', CANVAS_W - 48, 32);
  // Phase label.
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(phaseLabel(s.phase, paused), CANVAS_W / 2 - 130, 32);
  // Score and clock.
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`${s.score.home} - ${s.score.away}`, CANVAS_W / 2, 26);
  ctx.fillStyle = COLOURS.home;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(formatClock(s.clock), CANVAS_W / 2, 50);
}

function drawSprint(ctx, stamina) {
  const x = 24;
  const y = CANVAS_H - 30;
  const w = 190;
  const h = 12;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x - 8, y - 18, w + 70, 26);
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPRINT', x, y - 11);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x + 52, y - 6, w, h);
  const frac = Math.max(0, Math.min(1, stamina / 100));
  ctx.fillStyle = frac > 0.25 ? COLOURS.home : '#e5484d';
  ctx.fillRect(x + 52, y - 6, Math.round(w * frac), h);
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('SHIFT to sprint · SPACE pass · K / click shoot', CANVAS_W - 24, y - 5);
}

function overlayTitle(ctx, time) {
  ctx.fillStyle = 'rgba(10,16,28,0.62)';
  ctx.fillRect(0, SCOREBAR_H, CANVAS_W, CANVAS_H - SCOREBAR_H);
  const pulse = 0.75 + 0.25 * Math.sin(time * 2.4);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.home;
  ctx.font = '900 62px system-ui, sans-serif';
  ctx.fillText('SUNSET STRIKERS', CANVAS_W / 2, 250);
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('5-a-side street soccer  ·  first to the final whistle wins the night', CANVAS_W / 2, 296);
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — move    SHIFT — sprint    SPACE — pass    K or click — shoot    P — pause', CANVAS_W / 2, 336);
  ctx.fillStyle = `rgba(245,166,35,${pulse.toFixed(3)})`;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to kick off', CANVAS_W / 2, 384);
}

function overlayGoal(ctx, s) {
  ctx.fillStyle = 'rgba(8,12,22,0.55)';
  ctx.fillRect(0, 210, CANVAS_W, 150);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.home;
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('GOAL!', CANVAS_W / 2, 268);
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 24px system-ui, sans-serif';
  const who = s.goalScorer === 'home' ? 'Sunset Strikers' : 'Harbour City';
  ctx.fillText(`${who} score  ·  ${s.score.home} - ${s.score.away}`, CANVAS_W / 2, 314);
}

function overlayFullTime(ctx, s) {
  ctx.fillStyle = 'rgba(8,12,22,0.68)';
  ctx.fillRect(0, SCOREBAR_H, CANVAS_W, CANVAS_H - SCOREBAR_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.home;
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText('FULL TIME', CANVAS_W / 2, 240);
  ctx.fillStyle = COLOURS.text;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(`SUN ${s.score.home}  -  ${s.score.away} HAR`, CANVAS_W / 2, 306);
  const winner = s.score.home > s.score.away ? 'SUNSET STRIKERS WIN' : s.score.away > s.score.home ? 'HARBOUR CITY WIN' : 'ALL SQUARE — A DRAW';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(winner, CANVAS_W / 2, 352);
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Best margin this visit: 0 goals  ·  Press ENTER to play again', CANVAS_W / 2, 392);
}

function overlayPaused(ctx) {
  ctx.fillStyle = 'rgba(8,12,22,0.55)';
  ctx.fillRect(0, SCOREBAR_H, CANVAS_W, CANVAS_H - SCOREBAR_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.text;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', CANVAS_W / 2, 330);
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Press P to resume', CANVAS_W / 2, 372);
}

// Draw one frame. `s` is world.state(); `opts` carries the clock time for
// animation and whether the match is paused.
export function render(ctx, s, opts = {}) {
  const time = opts.time || 0;
  const paused = !!opts.paused;
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  drawCrowd(ctx, s.phase === 'goal', time);
  drawPitch(ctx);
  drawGoal(ctx, -1);
  drawGoal(ctx, 1);
  // Players, sorted so the lower ones draw on top.
  const sorted = [...s.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, time);
  drawBall(ctx, s.ball, s.trail || []);
  drawScoreboard(ctx, s, paused);
  const controlled = s.players.find((p) => p.controlled);
  drawSprint(ctx, controlled ? controlled.stamina : 100);
  if (paused) overlayPaused(ctx);
  else if (s.phase === 'title') overlayTitle(ctx, time);
  else if (s.phase === 'goal') overlayGoal(ctx, s);
  else if (s.phase === 'fulltime') overlayFullTime(ctx, s);
}
