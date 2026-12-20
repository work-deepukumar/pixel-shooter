import React, { useCallback, useEffect, useRef, useState } from 'react';
import './App.css';

const DEFAULTS = { gravity: 900, jump: 460, enemy: 90, fire: 240 };
const MODES = {
  campaign: { label: 'CAMPAIGN', detail: '8 rounds · boss every 4 rounds', duration: null },
  survival: { label: 'SURVIVAL', detail: 'Endless rounds · heal between waves', duration: null },
  rush: { label: 'TIME ATTACK', detail: '75 seconds · score as high as you can', duration: 75 },
};
const TWEAKS = [
  { key: 'gravity', label: 'Gravity', min: 400, max: 1600, step: 50, low: 'SOFT', high: 'HEAVY' },
  { key: 'jump', label: 'Jump height', min: 280, max: 700, step: 20, low: 'LOW', high: 'HIGH' },
  { key: 'enemy', label: 'Enemy speed', min: 30, max: 190, step: 5, low: 'SLOW', high: 'FAST' },
  { key: 'fire', label: 'Fire rate', min: 90, max: 600, step: 10, low: 'SLOW', high: 'FAST' },
];

export default function App() {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const settingsRef = useRef({ ...DEFAULTS });
  const [settings, setSettings] = useState({ ...DEFAULTS });
  const [health, setHealth] = useState(100);
  const [kills, setKills] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [round, setRound] = useState(1);
  const [mode, setMode] = useState('campaign');
  const [timeLeft, setTimeLeft] = useState(MODES.campaign.duration);
  const [outcome, setOutcome] = useState(null);
  const [waveKills, setWaveKills] = useState(0);
  const [waveTotal, setWaveTotal] = useState(6);
  const modeRef = useRef('campaign');
  const gameRef = useRef(null);

  const changeSetting = (key, value) => {
    const next = { ...settingsRef.current, [key]: Number(value) };
    settingsRef.current = next;
    setSettings(next);
  };

  const waveSize = (gameMode, wave) => {
    if (gameMode === 'survival') return 3 + wave;
    if (gameMode === 'rush') return 4 + Math.floor(wave * 1.5);
    return 4 + wave * 2;
  };

  const restart = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    const { player } = game;
    game.mode = modeRef.current;
    player.x = Math.min(145, game.w - 90);
    player.y = game.h - 82;
    player.vx = player.vy = 0;
    player.hp = 100;
    player.invuln = 0;
    player.facing = 1;
    player.onGround = true;
    game.bullets = [];
    game.enemies = [];
    game.particles = [];
    game.kills = 0;
    game.round = 1;
    game.spawnRemaining = waveSize(game.mode, 1);
    game.spawnTotal = game.spawnRemaining;
    game.roundKills = 0;
    game.spawnClock = 0.45;
    game.intermission = 0;
    game.message = `ROUND 01 — ${MODES[game.mode].label}`;
    game.messageTimer = 1.8;
    game.elapsed = 0;
    game.lastUiSecond = -1;
    game.shotClock = 0;
    game.damageFlash = game.shake = 0;
    game.enemyBullets = [];
    game.gameOver = false;
    setHealth(100);
    setKills(0);
    setRound(1);
    setWaveKills(0);
    setWaveTotal(game.spawnTotal);
    setTimeLeft(MODES[game.mode].duration);
    setOutcome(null);
    setGameOver(false);
  }, []);

  const chooseMode = (nextMode) => {
    modeRef.current = nextMode;
    setMode(nextMode);
    restart();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const ctx = canvas.getContext('2d');
    const game = {
      w: 960, h: 540, dpr: 1, last: 0, spawnClock: 0, shotClock: 0,
      damageFlash: 0, shake: 0, gameOver: false, kills: 0,
      bullets: [], enemyBullets: [], enemies: [], particles: [], keys: new Set(),
      mode: modeRef.current, round: 1, roundKills: 0, spawnRemaining: waveSize(modeRef.current, 1), spawnTotal: waveSize(modeRef.current, 1),
      intermission: 0, elapsed: 0, lastUiSecond: -1, message: 'ROUND 01 — CAMPAIGN', messageTimer: 1.8,
      mouse: { x: 0, y: 0, down: false },
      player: { x: 145, y: 0, vx: 0, vy: 0, width: 26, height: 40, hp: 100, invuln: 0, facing: 1, onGround: false },
    };
    gameRef.current = game;
    const rand = (a, b) => a + Math.random() * (b - a);
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      game.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * game.dpr);
      canvas.height = Math.round(rect.height * game.dpr);
      game.w = rect.width;
      game.h = rect.height;
      ctx.setTransform(game.dpr, 0, 0, game.dpr, 0, 0);
      game.player.y = Math.min(game.player.y || game.h - 82, game.h - 82);
      game.player.x = Math.min(game.player.x, game.w - 300);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(wrap);
    resize();

    const getPoint = (event) => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const onPointerMove = (event) => Object.assign(game.mouse, getPoint(event));
    const onPointerDown = (event) => {
      if (event.button !== 0) return;
      Object.assign(game.mouse, getPoint(event)); game.mouse.down = true; canvas.setPointerCapture(event.pointerId);
    };
    const onPointerUp = () => { game.mouse.down = false; };
    const onKeyDown = (event) => {
      if (event.target instanceof HTMLElement && event.target.closest('input, button, select, textarea, [contenteditable="true"]')) return;
      if (['ArrowLeft', 'ArrowRight', 'Space', 'ArrowUp'].includes(event.code)) event.preventDefault();
      game.keys.add(event.code);
    };
    const onKeyUp = (event) => game.keys.delete(event.code);
    const onBlur = () => { game.keys.clear(); game.mouse.down = false; };
    const onContextMenu = (event) => event.preventDefault();
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const burst = (x, y, color, count = 7) => {
      for (let i = 0; i < count; i++) game.particles.push({ x, y, vx: rand(-140, 140), vy: rand(-170, 90), life: rand(0.2, 0.55), max: 0.55, color, size: rand(2, 4) });
    };
    const fire = () => {
      const p = game.player, px = p.x + p.width / 2, py = p.y + 19;
      const dx = game.mouse.x - px, dy = game.mouse.y - py, len = Math.hypot(dx, dy) || 1;
      p.facing = dx >= 0 ? 1 : -1;
      game.bullets.push({ x: px + dx / len * 17, y: py + dy / len * 17, vx: dx / len * 590, vy: dy / len * 590, life: 1.25 });
      burst(px + dx / len * 19, py + dy / len * 19, '#4de5df', 3);
    };
    const spawn = () => {
      const isBoss = game.round % 4 === 0 && game.spawnRemaining === game.spawnTotal;
      const type = isBoss ? 'boss' : game.round >= 3 && Math.random() < 0.28 ? 'flyer' : game.round >= 2 && Math.random() < 0.25 ? 'runner' : game.round >= 2 && Math.random() < 0.25 ? 'brute' : 'grunt';
      const size = type === 'boss' ? 64 : type === 'brute' ? 42 : type === 'flyer' ? 30 : type === 'runner' ? 24 : 30;
      const floor = game.h - 42, y = type === 'flyer' ? floor - rand(120, 230) : floor;
      const hp = type === 'boss' ? 12 + game.round : type === 'brute' ? 3 + Math.floor(game.round / 5) : type === 'grunt' && game.round >= 5 ? 2 : 1;
      game.enemies.push({ x: game.w + 40, y, size, hp, maxHp: hp, type, phase: rand(0, 6.28), hit: 0, shootClock: rand(1, 2) });
      game.spawnRemaining--;
    };
    const update = (dt) => {
      if (game.gameOver) return;
      const tuning = settingsRef.current, p = game.player, floor = game.h - 42;
      game.elapsed += dt;
      game.messageTimer = Math.max(0, game.messageTimer - dt);
      if (game.mode === 'rush') {
        const remaining = Math.max(0, MODES.rush.duration - game.elapsed), shown = Math.ceil(remaining);
        if (shown !== game.lastUiSecond) { game.lastUiSecond = shown; setTimeLeft(shown); }
        if (remaining <= 0) { game.gameOver = true; game.outcome = 'time'; setOutcome('time'); setGameOver(true); return; }
      }
      const move = (game.keys.has('KeyD') || game.keys.has('ArrowRight') ? 1 : 0) - (game.keys.has('KeyA') || game.keys.has('ArrowLeft') ? 1 : 0);
      p.vx = move * 235; p.x = Math.max(18, Math.min(game.w - 245 - p.width, p.x + p.vx * dt));
      p.facing = game.mouse.x >= p.x + p.width / 2 ? 1 : -1;
      if ((game.keys.has('Space') || game.keys.has('ArrowUp') || game.keys.has('KeyW')) && p.onGround) { p.vy = -tuning.jump; p.onGround = false; }
      p.vy += tuning.gravity * dt; p.y += p.vy * dt;
      if (p.y + p.height >= floor) { p.y = floor - p.height; p.vy = 0; p.onGround = true; }
      p.invuln = Math.max(0, p.invuln - dt);
      if (game.mouse.down) { game.shotClock -= dt; if (game.shotClock <= 0) { fire(); game.shotClock = tuning.fire / 1000; } } else game.shotClock = 0;
      if (game.spawnRemaining > 0) { game.spawnClock -= dt; if (game.spawnClock <= 0) { spawn(); game.spawnClock = rand(0.72, 1.02); } }
      for (let i = game.bullets.length - 1; i >= 0; i--) {
        const b = game.bullets[i]; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (b.life <= 0 || b.x < -10 || b.x > game.w + 10 || b.y < -10 || b.y > game.h + 10) { game.bullets.splice(i, 1); continue; }
        for (let j = game.enemies.length - 1; j >= 0; j--) {
          const e = game.enemies[j];
          if (Math.hypot(b.x - (e.x + e.size / 2), b.y - (e.y - e.size / 2)) < e.size * 0.62) {
            e.hp--; e.hit = 0.12; game.bullets.splice(i, 1); burst(b.x, b.y, '#ff6d91', 5);
            if (e.hp <= 0) { burst(e.x + e.size / 2, e.y - e.size / 2, '#ff4d8d', e.type === 'boss' ? 30 : 12); game.enemies.splice(j, 1); game.kills++; game.roundKills++; setKills(game.kills); setWaveKills(game.roundKills); }
            break;
          }
        }
      }
      for (const e of game.enemies) {
        const speedScale = e.type === 'runner' ? 1.85 : e.type === 'brute' ? 0.62 : e.type === 'boss' ? 0.48 : e.type === 'flyer' ? 0.93 : 1;
        e.x -= (tuning.enemy * speedScale + game.round * 5) * dt; e.phase += dt * (e.type === 'runner' ? 9 : 5); e.hit = Math.max(0, e.hit - dt);
        if (e.type === 'flyer') e.y += Math.sin(e.phase) * 12 * dt;
        if (['flyer', 'brute', 'boss'].includes(e.type)) {
          e.shootClock -= dt;
          if (e.shootClock <= 0 && e.x < game.w - 50) {
            const dx = p.x + p.width / 2 - (e.x + e.size / 2), dy = p.y + p.height / 2 - (e.y - e.size / 2), length = Math.hypot(dx, dy) || 1, speed = 235 + game.round * 9;
            game.enemyBullets.push({ x: e.x + e.size / 2, y: e.y - e.size / 2, vx: dx / length * speed, vy: dy / length * speed, life: 3.2, size: e.type === 'boss' ? 7 : 5 });
            e.shootClock = Math.max(0.85, 2.2 - game.round * 0.07) + rand(0, 0.55);
          }
        }
        if (e.x < p.x + p.width - 4 && e.x + e.size > p.x + 4 && e.y > p.y + 5 && e.y - e.size < p.y + p.height) {
          if (p.invuln <= 0) { p.hp = Math.max(0, p.hp - 13); p.invuln = 0.8; game.damageFlash = 0.24; game.shake = 7; burst(p.x + p.width / 2, p.y + 20, '#ff4d8d', 9); setHealth(p.hp); if (p.hp <= 0) { game.gameOver = true; game.outcome = 'lost'; setOutcome('lost'); setGameOver(true); } }
          e.x += Math.sign(e.x - (p.x + p.width / 2)) * 20;
        }
      }
      for (let i = game.enemyBullets.length - 1; i >= 0; i--) {
        const b = game.enemyBullets[i]; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (b.life <= 0 || b.x < -20 || b.x > game.w + 20 || b.y < -20 || b.y > game.h + 20) { game.enemyBullets.splice(i, 1); continue; }
        if (p.invuln <= 0 && b.x > p.x - 4 && b.x < p.x + p.width + 4 && b.y > p.y && b.y < p.y + p.height) {
          game.enemyBullets.splice(i, 1); p.hp = Math.max(0, p.hp - 9); p.invuln = 0.7; game.damageFlash = 0.2; game.shake = 5; setHealth(p.hp); burst(b.x, b.y, '#ff4d8d', 8);
          if (p.hp <= 0) { game.gameOver = true; game.outcome = 'lost'; setOutcome('lost'); setGameOver(true); }
        }
      }
      for (let i = game.particles.length - 1; i >= 0; i--) { const a = game.particles[i]; a.x += a.vx * dt; a.y += a.vy * dt; a.vy += 300 * dt; a.life -= dt; if (a.life <= 0) game.particles.splice(i, 1); }
      game.damageFlash = Math.max(0, game.damageFlash - dt); game.shake = Math.max(0, game.shake - 30 * dt);
      if (game.spawnRemaining === 0 && game.enemies.length === 0) {
        if (game.intermission <= 0) {
          if (game.mode === 'campaign' && game.round >= 8) { game.gameOver = true; game.outcome = 'win'; setOutcome('win'); setGameOver(true); return; }
          game.intermission = 1.6; game.message = game.mode === 'survival' ? 'WAVE CLEAR — +20 HEALTH' : 'ROUND CLEAR'; game.messageTimer = 1.6;
        } else {
          game.intermission -= dt;
          if (game.intermission <= 0) {
            game.round++; game.roundKills = 0; game.spawnRemaining = waveSize(game.mode, game.round); game.spawnTotal = game.spawnRemaining; game.spawnClock = 0.4;
            if (game.mode === 'survival') { p.hp = Math.min(100, p.hp + 20); setHealth(p.hp); }
            setRound(game.round); setWaveKills(0); setWaveTotal(game.spawnTotal); game.message = `ROUND ${String(game.round).padStart(2, '0')} — ${MODES[game.mode].label}`; game.messageTimer = 1.8;
          }
        }
      } else game.intermission = 0;
    };

    const rect = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const draw = () => {
      const w = game.w, h = game.h, floor = h - 42;
      ctx.save();
      if (game.shake > 0) ctx.translate(rand(-game.shake, game.shake), rand(-game.shake, game.shake));
      const bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#08111b'); bg.addColorStop(0.68, '#101c28'); bg.addColorStop(1, '#19232a'); ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 85; i++) { const x = (i * 137.5 + 23) % w, y = (i * 71.7 + 17) % (floor - 60); rect(x, y, i % 9 === 0 ? 2 : 1, i % 9 === 0 ? 2 : 1, i % 4 === 0 ? '#72a1aa77' : '#c0d4d444'); }
      rect(0, floor - 2, w, 3, '#4de5df'); rect(0, floor + 1, w, h - floor, '#101821');
      for (let x = 0; x < w; x += 48) { rect(x, floor + 12, 32, 2, '#263640'); rect(x + 9, floor + 26, 2, 3, '#33444b'); }
      for (let x = 32; x < w; x += 190) { rect(x, 0, 3, floor - 4, '#172631'); rect(x + 4, floor - 105, 18, 4, '#29434a'); rect(x + 8, floor - 95, 3, 90, '#26333a'); rect(x + 2, floor - 7, 24, 6, '#4de5df44'); }
      for (const b of game.bullets) { ctx.fillStyle = '#a8ffff'; ctx.shadowColor = '#4de5df'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }
      for (const b of game.enemyBullets) { ctx.fillStyle = '#ff6d91'; ctx.shadowColor = '#ff4d8d'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(b.x, b.y, b.size / 2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }
      for (const e of game.enemies) {
        const c = e.hit > 0 ? '#ffffff' : e.type === 'boss' ? '#a33c75' : e.type === 'flyer' ? '#e38f59' : e.type === 'brute' ? '#96725e' : e.type === 'runner' ? '#c94576' : '#a34665';
        rect(e.x + 4, e.y - e.size + 8, e.size - 8, e.size - 8, c); rect(e.x, e.y - e.size / 2, e.size, e.size / 3, c); rect(e.x + e.size * .22, e.y - e.size * .72, e.size * .2, 4, '#ffe8bb'); rect(e.x + e.size * .62, e.y - e.size * .72, e.size * .2, 4, '#ffe8bb');
        if (e.maxHp > 1) { rect(e.x, e.y - e.size - 8, e.size, 3, '#26313e'); rect(e.x, e.y - e.size - 8, e.size * e.hp / e.maxHp, 3, '#ff4d8d'); }
      }
      const p = game.player; const flicker = p.invuln > 0 && Math.floor(game.elapsed * 18) % 2 === 0;
      if (!flicker) {
        rect(p.x + 7, p.y + 8, 13, 15, '#4de5df'); rect(p.x + 5, p.y + 22, 17, 15, '#247e86'); rect(p.x + 9, p.y + 3, 10, 8, '#d4d5bb'); rect(p.x + (p.facing > 0 ? 19 : 1), p.y + 15, p.facing > 0 ? 12 : 4, 4, '#d7e4c1'); rect(p.x + 7, p.y + 36, 5, 5, '#93a6a0'); rect(p.x + 17, p.y + 36, 5, 5, '#93a6a0');
      }
      for (const a of game.particles) { ctx.globalAlpha = Math.max(0, a.life / a.max); rect(a.x, a.y, a.size, a.size, a.color); } ctx.globalAlpha = 1;
      if (game.messageTimer > 0) { ctx.globalAlpha = Math.min(1, game.messageTimer * 2); ctx.textAlign = 'center'; ctx.font = '500 12px "DM Mono", monospace'; ctx.fillStyle = '#bdfcf2'; ctx.fillText(game.message, w / 2, h * 0.42); ctx.globalAlpha = 1; }
      if (game.damageFlash > 0) { ctx.fillStyle = `rgba(255,48,103,${game.damageFlash * .45})`; ctx.fillRect(0, 0, w, h); }
      ctx.restore();
    };
    let frame;
    const loop = (now) => { const dt = Math.min((now - (game.last || now)) / 1000, 0.04); game.last = now; update(dt); draw(); frame = requestAnimationFrame(loop); };
    frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); resizeObserver.disconnect(); canvas.removeEventListener('pointermove', onPointerMove); canvas.removeEventListener('pointerdown', onPointerDown); canvas.removeEventListener('contextmenu', onContextMenu); window.removeEventListener('pointerup', onPointerUp); window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur); };
  }, []);

  const wavePct = waveTotal ? Math.min(100, waveKills / waveTotal * 100) : 0;
  return <main className="arcade">
    <header className="topbar"><div className="brand"><div className="brand-mark"><span>✦</span></div><div><div className="brand-name">NEON <b>RUN</b></div><div className="edition">PIXEL ASSAULT · ARCADE EDITION</div></div></div><div className="top-right"><div className="mode-picker"><span>MODE</span><select aria-label="Game mode" value={mode} onChange={(e) => chooseMode(e.target.value)}>{Object.entries(MODES).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}</select></div><div className="status"><i /> SYSTEM ONLINE</div><div className="run-label">RUN 01</div></div></header>
    <section className="game-wrap" ref={wrapRef}><canvas ref={canvasRef} aria-label="Neon Run game arena"/><div className="vignette"/><div className="scanlines"/>
      <div className="hud"><div className="hud-card"><div className="hud-label">PILOT INTEGRITY</div><div className="health-line"><span className="heart">♥</span><span>{health}<small> / 100</small></span></div><div className="health-track"><div className="health-fill" style={{width:`${health}%`}}/></div></div><div className="hud-card counter"><div className="hud-label">SCORE</div><div className="counter-number">{String(kills * 125).padStart(5,'0')}</div></div>{mode === 'rush' && <div className="hud-card timer-card"><div className="hud-label">TIME LEFT</div><div className="counter-number">{timeLeft ?? 75}<small>SEC</small></div></div>}<div className="hud-card round-card"><div className="hud-label">WAVE <small>{String(round).padStart(2,'0')}</small></div><div className="health-line round-progress-label"><span>{waveKills}<small> / {waveTotal}</small></span></div><div className="round-progress"><div style={{width:`${wavePct}%`}}/></div></div></div>
      <div className="wave-tag">{MODES[mode].detail}</div><div className="aim-tag">AIM <span>✳</span> FIRE <span>▸</span></div>
      <aside className="panel"><div className="panel-head"><div className="panel-title">GAME TUNING</div><div className="live">● LIVE</div></div><div className="panel-body">{TWEAKS.map((item) => {const pct=(settings[item.key]-item.min)/(item.max-item.min)*100;return <div className="control" key={item.key}><div className="control-top"><label className="control-label" htmlFor={item.key}>{item.label}</label><span className="control-value">{settings[item.key]}{item.key==='fire'?'ms':item.key==='enemy'?'px/s':''}</span></div><div className="range-row"><span className="range-end">{item.low}</span><input id={item.key} aria-label={item.label} className="range" type="range" min={item.min} max={item.max} step={item.step} value={settings[item.key]} style={{'--fill':`${pct}%`}} onChange={(e)=>changeSetting(item.key,e.target.value)}/><span className="range-end">{item.high}</span></div></div>;})}</div><div className="panel-foot"><span>CHANGES APPLY IN REAL TIME</span><button className="reset-tweaks" onClick={()=>{settingsRef.current={...DEFAULTS};setSettings({...DEFAULTS});}}>RESET</button></div></aside>
      <div className={`gameover ${gameOver?'show':''}`}><div className="gameover-box"><h2>{outcome==='win'?'CAMPAIGN CLEAR':outcome==='time'?'TIME UP':'RUN ENDED'}</h2><p>{outcome==='win'?'All 8 rounds cleared. The sector is secure.':outcome==='time'?`Time attack complete · ${kills} targets eliminated.`:`${kills} targets eliminated · Round ${round}`}</p><button className="restart" onClick={restart}><span>↻</span> PLAY AGAIN</button></div></div>
    </section>
    <footer className="bottom-bar"><div className="controls-hint"><div className="hint-group"><label>MOVE</label><span className="key">A</span><span className="key">D</span><span className="hide-mobile">OR</span><span className="key">←</span><span className="key">→</span></div><div className="hint-separator"/><div className="hint-group"><label>JUMP</label><span className="key space">SPACE</span><span className="hide-mobile">OR</span><span className="key">↑</span></div><div className="hint-separator"/><div className="hint-group hide-mobile"><label>AIM + FIRE</label><span className="key">MOUSE</span></div></div><button className="restart" onClick={restart}><span>↻</span> RESTART RUN</button></footer>
  </main>;
}
