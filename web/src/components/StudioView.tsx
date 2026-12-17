import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Eraser,
  FlipHorizontal,
  Gamepad2,
  Image as ImageIcon,
  PaintBucket,
  Pause,
  Pencil,
  Pipette,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { EspClient } from '../api';
import { createFrame, H, hsvToRgb, RGBFrame, setPx, W } from '../ledSim';
import { DisplayMode, FullState } from '../types';
import { MatrixCanvas } from './MatrixCanvas';

interface StudioViewProps {
  client: EspClient;
  state: FullState;
  onToast: (msg: string) => void;
}

type StudioTab = 'games' | 'pixel' | 'media';
type GameId = 'snake' | 'tetris' | 'breakout' | 'shooter' | 'flappy';
type ToolId = 'brush' | 'eraser' | 'fill' | 'picker';

const PALETTE = [
  '#ff2e93', '#ff5500', '#ffd000', '#00ff66',
  '#00e5ff', '#3b82f6', '#a855f7', '#ffffff',
  '#fb7185', '#fb923c', '#2dd4bf', '#111827',
];

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function makeStarterAnimation(kind: 'heart' | 'wave' | 'rocket'): RGBFrame[] {
  if (kind === 'heart') {
    const small = [
      '000000000',
      '000000000',
      '001101100',
      '011111110',
      '011111110',
      '001111100',
      '000111000',
      '000010000',
      '000000000',
      '000000000',
      '000000000',
    ];
    const big = [
      '000000000',
      '011000110',
      '111101111',
      '111111111',
      '111111111',
      '111111111',
      '011111110',
      '001111100',
      '000111000',
      '000010000',
      '000000000',
    ];
    return [small, big, small].map((pat, fi) => {
      const f = createFrame();
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (pat[y][x] === '1') setPx(f, x, y, 255, fi === 1 ? 30 : 15, fi === 1 ? 110 : 65);
        }
      }
      return f;
    });
  }
  if (kind === 'wave') {
    return Array.from({ length: 6 }, (_, fi) => {
      const f = createFrame();
      for (let x = 0; x < W; x++) {
        const y = Math.round(5 + 3.5 * Math.sin((x + fi * 1.5) * 0.7));
        const [r, g, b] = hsvToRgb(x * 22 + fi * 35, 240, 255);
        setPx(f, x, y, r, g, b);
        setPx(f, x, Math.min(H - 1, y + 1), Math.round(r * 0.4), Math.round(g * 0.4), Math.round(b * 0.4));
      }
      return f;
    });
  }
  // rocket
  return Array.from({ length: 6 }, (_, fi) => {
    const f = createFrame();
    const ry = 7 - fi;
    setPx(f, 4, ry - 2, 255, 255, 255);
    setPx(f, 3, ry - 1, 0, 220, 255); setPx(f, 4, ry - 1, 255, 255, 255); setPx(f, 5, ry - 1, 0, 220, 255);
    setPx(f, 3, ry, 255, 60, 120); setPx(f, 4, ry, 200, 220, 255); setPx(f, 5, ry, 255, 60, 120);
    setPx(f, 4, ry + 1, 255, 160, 0);
    if (fi % 2 === 0) setPx(f, 4, ry + 2, 255, 60, 0);
    return f;
  });
}

export const StudioView: React.FC<StudioViewProps> = ({ client, state, onToast }) => {
  const [tab, setTab] = useState<StudioTab>('games');

  // Ensure Custom Mode helper
  const ensureCustomMode = useCallback(() => {
    if (state.config.mode !== DisplayMode.CUSTOM) {
      client.updateConfig({ mode: DisplayMode.CUSTOM, style: 0 });
      onToast('Switched ESP32 to Custom Stream Mode');
    }
  }, [client, state.config.mode, onToast]);

  // ==================== 1. ARCADE GAMES ====================
  const [gameId, setGameId] = useState<GameId>('snake');
  const [gameRunning, setGameRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);
  const [highScores, setHighScores] = useState<Record<GameId, number>>({
    snake: 0, tetris: 0, breakout: 0, shooter: 0, flappy: 0,
  });
  const [streamGame, setStreamGame] = useState(true);
  const [gameFrame, setGameFrame] = useState<RGBFrame>(() => createFrame());

  // Mutable game engine ref
  const gRef = useRef<any>({});

  const pushFrame = useCallback((buf: RGBFrame) => {
    setGameFrame(buf);
    if (streamGame && state.config.mode === DisplayMode.CUSTOM) {
      client.sendCustomFrame(buf);
    }
  }, [client, streamGame, state.config.mode]);

  const endGame = useCallback((finalScore: number) => {
    setGameRunning(false);
    setGameOver(true);
    client.sendBuzzer(220, 220);
    setHighScores((prev) => ({
      ...prev,
      [gameId]: Math.max(prev[gameId], finalScore),
    }));
  }, [client, gameId]);

  const initGame = useCallback((id: GameId, autoStart = true) => {
    setGameId(id);
    setScore(0);
    setGameOver(false);
    setGameRunning(autoStart);

    if (autoStart && streamGame && state.config.mode !== DisplayMode.CUSTOM) {
      client.updateConfig({ mode: DisplayMode.CUSTOM, style: 0 });
    }

    if (id === 'snake') {
      gRef.current = {
        body: [{ x: 4, y: 6 }, { x: 4, y: 7 }, { x: 4, y: 8 }],
        dir: { x: 0, y: -1 },
        nextDir: { x: 0, y: -1 },
        food: { x: 4, y: 2 },
        score: 0,
      };
    } else if (id === 'tetris') {
      const shapes = [
        [[1, 1, 1, 1]],
        [[1, 1], [1, 1]],
        [[0, 1, 0], [1, 1, 1]],
        [[1, 0, 0], [1, 1, 1]],
        [[0, 0, 1], [1, 1, 1]],
        [[1, 1, 0], [0, 1, 1]],
        [[0, 1, 1], [1, 1, 0]],
      ];
      const colors: [number, number, number][] = [
        [0, 235, 255], [255, 210, 0], [190, 60, 255],
        [255, 130, 0], [40, 120, 255], [255, 45, 95], [40, 240, 100],
      ];
      const pIdx = Math.floor(Math.random() * shapes.length);
      gRef.current = {
        grid: Array.from({ length: H }, () => Array(W).fill(null)),
        shapes,
        colors,
        piece: { shape: shapes[pIdx], col: colors[pIdx], x: 3, y: 0 },
        score: 0,
        tickCount: 0,
      };
    } else if (id === 'breakout') {
      const bricks: { x: number; y: number; col: [number, number, number] }[] = [];
      for (let y = 0; y < 3; y++) {
        for (let x = 0; x < W; x++) {
          bricks.push({ x, y, col: hsvToRgb(y * 55 + x * 12, 235, 255) });
        }
      }
      gRef.current = {
        paddleX: 3,
        ball: { x: 4, y: 8, vx: 1, vy: -1 },
        bricks,
        score: 0,
      };
    } else if (id === 'shooter') {
      gRef.current = {
        shipX: 4,
        bullets: [] as { x: number; y: number }[],
        enemies: [{ x: 2, y: 0 }, { x: 6, y: 1 }] as { x: number; y: number }[],
        tick: 0,
        score: 0,
      };
    } else if (id === 'flappy') {
      gRef.current = {
        birdY: 5,
        vel: 0,
        pipes: [{ x: 8, gapY: 4 }] as { x: number; gapY: number }[],
        tick: 0,
        score: 0,
      };
    }
  }, [client, streamGame, state.config.mode]);

  useEffect(() => {
    initGame('snake', false);
  }, []);

  // Game tick loop
  useEffect(() => {
    const stepMs = gameId === 'snake' ? 190 : gameId === 'tetris' ? 140 : gameId === 'breakout' ? 160 : gameId === 'shooter' ? 145 : 170;
    const timer = window.setInterval(() => {
      const g = gRef.current;
      const buf = createFrame();

      if (gameId === 'snake') {
        if (gameRunning && !gameOver) {
          g.dir = g.nextDir;
          const head = { x: (g.body[0].x + g.dir.x + W) % W, y: (g.body[0].y + g.dir.y + H) % H };
          if (g.body.some((s: any) => s.x === head.x && s.y === head.y)) {
            endGame(g.score);
            return;
          }
          g.body.unshift(head);
          if (head.x === g.food.x && head.y === g.food.y) {
            g.score += 10;
            setScore(g.score);
            client.sendBuzzer(988, 45);
            do {
              g.food = { x: Math.floor(Math.random() * W), y: Math.floor(Math.random() * H) };
            } while (g.body.some((s: any) => s.x === g.food.x && s.y === g.food.y));
          } else {
            g.body.pop();
          }
        }
        setPx(buf, g.food.x, g.food.y, 255, 45, 130);
        g.body.forEach((s: any, idx: number) => {
          const [r, gr, b] = idx === 0 ? [180, 255, 220] : hsvToRgb(120 + idx * 8, 230, 240);
          setPx(buf, s.x, s.y, r, gr, b);
        });
      } else if (gameId === 'tetris') {
        const collides = (shape: number[][], ox: number, oy: number) => {
          for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
              if (!shape[r][c]) continue;
              const nx = ox + c, ny = oy + r;
              if (nx < 0 || nx >= W || ny >= H) return true;
              if (ny >= 0 && g.grid[ny][nx]) return true;
            }
          }
          return false;
        };
        if (gameRunning && !gameOver) {
          g.tickCount++;
          if (g.tickCount % 3 === 0) {
            if (!collides(g.piece.shape, g.piece.x, g.piece.y + 1)) {
              g.piece.y += 1;
            } else {
              for (let r = 0; r < g.piece.shape.length; r++) {
                for (let c = 0; c < g.piece.shape[r].length; c++) {
                  if (g.piece.shape[r][c] && g.piece.y + r >= 0) {
                    g.grid[g.piece.y + r][g.piece.x + c] = g.piece.col;
                  }
                }
              }
              let cleared = 0;
              for (let y = H - 1; y >= 0; y--) {
                if (g.grid[y].every((cell: any) => cell !== null)) {
                  g.grid.splice(y, 1);
                  g.grid.unshift(Array(W).fill(null));
                  cleared++;
                  y++;
                }
              }
              if (cleared > 0) {
                g.score += cleared * 100;
                setScore(g.score);
                client.sendBuzzer(1175, 80);
              }
              const idx = Math.floor(Math.random() * g.shapes.length);
              g.piece = { shape: g.shapes[idx], col: g.colors[idx], x: 3, y: 0 };
              if (collides(g.piece.shape, g.piece.x, g.piece.y)) {
                endGame(g.score);
                return;
              }
            }
          }
        }
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            if (g.grid[y][x]) setPx(buf, x, y, g.grid[y][x][0], g.grid[y][x][1], g.grid[y][x][2]);
          }
        }
        for (let r = 0; r < g.piece.shape.length; r++) {
          for (let c = 0; c < g.piece.shape[r].length; c++) {
            if (g.piece.shape[r][c]) setPx(buf, g.piece.x + c, g.piece.y + r, g.piece.col[0], g.piece.col[1], g.piece.col[2]);
          }
        }
      } else if (gameId === 'breakout') {
        if (gameRunning && !gameOver) {
          let nx = g.ball.x + g.ball.vx;
          let ny = g.ball.y + g.ball.vy;
          if (nx < 0 || nx >= W) { g.ball.vx *= -1; nx = g.ball.x + g.ball.vx; client.sendBuzzer(520, 20); }
          if (ny < 0) { g.ball.vy *= -1; ny = 0; client.sendBuzzer(520, 20); }
          const hitIdx = g.bricks.findIndex((b: any) => b.x === nx && b.y === ny);
          if (hitIdx >= 0) {
            g.bricks.splice(hitIdx, 1);
            g.ball.vy *= -1;
            g.score += 15;
            setScore(g.score);
            client.sendBuzzer(880, 35);
            if (g.bricks.length === 0) {
              // Refill wave!
              for (let y = 0; y < 3; y++) for (let x = 0; x < W; x++) g.bricks.push({ x, y, col: hsvToRgb(y * 55 + x * 12, 235, 255) });
            }
          } else if (ny === H - 1) {
            if (nx >= g.paddleX && nx <= g.paddleX + 2) {
              g.ball.vy = -1;
              if (nx === g.paddleX) g.ball.vx = -1;
              else if (nx === g.paddleX + 2) g.ball.vx = 1;
              ny = H - 2;
              client.sendBuzzer(660, 25);
            } else {
              endGame(g.score);
              return;
            }
          }
          g.ball.x = Math.max(0, Math.min(W - 1, nx));
          g.ball.y = Math.max(0, Math.min(H - 1, ny));
        }
        g.bricks.forEach((b: any) => setPx(buf, b.x, b.y, b.col[0], b.col[1], b.col[2]));
        for (let i = 0; i < 3; i++) setPx(buf, g.paddleX + i, H - 1, 0, 225, 255);
        setPx(buf, g.ball.x, g.ball.y, 255, 255, 255);
      } else if (gameId === 'shooter') {
        if (gameRunning && !gameOver) {
          g.tick++;
          g.bullets = g.bullets.map((b: any) => ({ x: b.x, y: b.y - 1 })).filter((b: any) => b.y >= 0);
          if (g.tick % 4 === 0) {
            g.enemies = g.enemies.map((e: any) => ({ x: e.x, y: e.y + 1 }));
            if (Math.random() < 0.72) g.enemies.push({ x: Math.floor(Math.random() * W), y: 0 });
          }
          // Collisions
          g.bullets = g.bullets.filter((b: any) => {
            const ei = g.enemies.findIndex((e: any) => e.x === b.x && (e.y === b.y || e.y === b.y + 1));
            if (ei >= 0) {
              g.enemies.splice(ei, 1);
              g.score += 20;
              setScore(g.score);
              client.sendBuzzer(1046, 30);
              return false;
            }
            return true;
          });
          if (g.enemies.some((e: any) => e.y >= H - 1 || (e.y === H - 2 && e.x === g.shipX))) {
            endGame(g.score);
            return;
          }
        }
        g.enemies.forEach((e: any) => setPx(buf, e.x, e.y, 255, 45, 95));
        g.bullets.forEach((b: any) => setPx(buf, b.x, b.y, 255, 230, 50));
        setPx(buf, g.shipX, H - 1, 0, 235, 255);
        if (g.shipX > 0) setPx(buf, g.shipX - 1, H - 1, 0, 120, 200);
        if (g.shipX < W - 1) setPx(buf, g.shipX + 1, H - 1, 0, 120, 200);
        setPx(buf, g.shipX, H - 2, 180, 255, 255);
      } else if (gameId === 'flappy') {
        if (gameRunning && !gameOver) {
          g.tick++;
          g.vel = Math.min(1, g.vel + 0.35);
          g.birdY = Math.max(0, Math.min(H - 1, Math.round(g.birdY + g.vel)));
          if (g.tick % 2 === 0) {
            g.pipes.forEach((p: any) => { p.x -= 1; });
            if (g.pipes[0] && g.pipes[0].x < 0) {
              g.pipes.shift();
              g.score += 10;
              setScore(g.score);
              client.sendBuzzer(1318, 35);
            }
            if (!g.pipes.length || g.pipes[g.pipes.length - 1].x <= 4) {
              g.pipes.push({ x: W - 1, gapY: 2 + Math.floor(Math.random() * 6) });
            }
          }
          const hitPipe = g.pipes.some((p: any) => p.x === 2 && Math.abs(g.birdY - p.gapY) > 1);
          if (hitPipe || g.birdY >= H - 1) {
            endGame(g.score);
            return;
          }
        }
        g.pipes.forEach((p: any) => {
          for (let y = 0; y < H; y++) {
            if (Math.abs(y - p.gapY) > 1) setPx(buf, p.x, y, 0, 210, 95);
          }
        });
        setPx(buf, 2, g.birdY, 255, 220, 0);
      }

      pushFrame(buf);
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [gameId, gameRunning, gameOver, pushFrame, endGame, client]);

  const sendGameInput = useCallback((inp: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'ACTION') => {
    const g = gRef.current;
    if (!gameRunning && !gameOver) setGameRunning(true);
    if (gameOver) return;

    if (gameId === 'snake') {
      if (inp === 'UP' && g.dir.y !== 1) g.nextDir = { x: 0, y: -1 };
      if (inp === 'DOWN' && g.dir.y !== -1) g.nextDir = { x: 0, y: 1 };
      if (inp === 'LEFT' && g.dir.x !== 1) g.nextDir = { x: -1, y: 0 };
      if (inp === 'RIGHT' && g.dir.x !== -1) g.nextDir = { x: 1, y: 0 };
    } else if (gameId === 'tetris') {
      const collides = (shape: number[][], ox: number, oy: number) => {
        for (let r = 0; r < shape.length; r++) {
          for (let c = 0; c < shape[r].length; c++) {
            if (!shape[r][c]) continue;
            const nx = ox + c, ny = oy + r;
            if (nx < 0 || nx >= W || ny >= H) return true;
            if (ny >= 0 && g.grid[ny][nx]) return true;
          }
        }
        return false;
      };
      if (inp === 'LEFT' && !collides(g.piece.shape, g.piece.x - 1, g.piece.y)) g.piece.x--;
      if (inp === 'RIGHT' && !collides(g.piece.shape, g.piece.x + 1, g.piece.y)) g.piece.x++;
      if (inp === 'DOWN' && !collides(g.piece.shape, g.piece.x, g.piece.y + 1)) g.piece.y++;
      if (inp === 'UP' || inp === 'ACTION') {
        const rot = g.piece.shape[0].map((_: any, c: number) => g.piece.shape.map((row: any) => row[c]).reverse());
        if (!collides(rot, g.piece.x, g.piece.y)) {
          g.piece.shape = rot;
          client.sendBuzzer(660, 15);
        }
      }
    } else if (gameId === 'breakout') {
      if (inp === 'LEFT') g.paddleX = Math.max(0, g.paddleX - 1);
      if (inp === 'RIGHT') g.paddleX = Math.min(W - 3, g.paddleX + 1);
    } else if (gameId === 'shooter') {
      if (inp === 'LEFT') g.shipX = Math.max(0, g.shipX - 1);
      if (inp === 'RIGHT') g.shipX = Math.min(W - 1, g.shipX + 1);
      if (inp === 'UP' || inp === 'ACTION') {
        g.bullets.push({ x: g.shipX, y: H - 2 });
        client.sendBuzzer(1480, 18);
      }
    } else if (gameId === 'flappy') {
      if (inp === 'UP' || inp === 'ACTION') {
        g.vel = -1.35;
        client.sendBuzzer(740, 22);
      }
    }
  }, [gameId, gameRunning, gameOver, client]);

  useEffect(() => {
    if (tab !== 'games') return;
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (e.key === 'ArrowUp' || e.key === 'w') sendGameInput('UP');
      else if (e.key === 'ArrowDown' || e.key === 's') sendGameInput('DOWN');
      else if (e.key === 'ArrowLeft' || e.key === 'a') sendGameInput('LEFT');
      else if (e.key === 'ArrowRight' || e.key === 'd') sendGameInput('RIGHT');
      else if (e.key === ' ') sendGameInput('ACTION');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, sendGameInput]);

  // ==================== 2. PIXEL ART & ANIMATOR ====================
  const [frames, setFrames] = useState<RGBFrame[]>(() => makeStarterAnimation('heart'));
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [tool, setTool] = useState<ToolId>('brush');
  const [color, setColor] = useState('#00e5ff');
  const [mirrorX, setMirrorX] = useState(false);
  const [animPlaying, setAnimPlaying] = useState(false);
  const [animFps, setAnimFps] = useState(5);
  const [streamPixel, setStreamPixel] = useState(true);

  const curFrame = frames[activeFrameIdx] || frames[0];

  useEffect(() => {
    if (tab !== 'pixel' || !streamPixel || state.config.mode !== DisplayMode.CUSTOM) return;
    client.sendCustomFrame(curFrame);
  }, [tab, curFrame, streamPixel, client, state.config.mode]);

  useEffect(() => {
    if (!animPlaying) return;
    const t = window.setInterval(() => {
      setActiveFrameIdx((i) => (i + 1) % frames.length);
    }, Math.round(1000 / animFps));
    return () => window.clearInterval(t);
  }, [animPlaying, animFps, frames.length]);

  const handlePixelAction = (x: number, y: number) => {
    if (tool === 'picker') {
      const i = (y * W + x) * 3;
      const hex = '#' + [curFrame[i], curFrame[i + 1], curFrame[i + 2]]
        .map((v) => v.toString(16).padStart(2, '0')).join('');
      setColor(hex);
      setTool('brush');
      return;
    }

    const next = new Uint8Array(curFrame);
    const [r, g, b] = tool === 'eraser' ? [0, 0, 0] : hexToRgbTuple(color);

    if (tool === 'fill') {
      const i0 = (y * W + x) * 3;
      const tr = next[i0], tg = next[i0 + 1], tb = next[i0 + 2];
      if (tr === r && tg === g && tb === b) return;
      const q: [number, number][] = [[x, y]];
      const seen = new Set<string>();
      while (q.length) {
        const [cx, cy] = q.shift()!;
        const k = `${cx},${cy}`;
        if (seen.has(k) || cx < 0 || cx >= W || cy < 0 || cy >= H) continue;
        seen.add(k);
        const ci = (cy * W + cx) * 3;
        if (next[ci] === tr && next[ci + 1] === tg && next[ci + 2] === tb) {
          setPx(next, cx, cy, r, g, b);
          q.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
        }
      }
    } else {
      setPx(next, x, y, r, g, b);
      if (mirrorX) setPx(next, W - 1 - x, y, r, g, b);
    }

    setFrames((prev) => prev.map((f, idx) => (idx === activeFrameIdx ? next : f)));
  };

  // ==================== 3. IMAGE / WEBCAM STREAMER ====================
  const [mediaActive, setMediaActive] = useState(false);
  const [mediaFrame, setMediaFrame] = useState<RGBFrame>(() => createFrame());
  const [webcamOn, setWebcamOn] = useState(false);
  const [mediaGain, setMediaGain] = useState(1.2);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const sampleCanvasToMatrix = useCallback((source: CanvasImageSource) => {
    let c = sampleCanvasRef.current;
    if (!c) {
      c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      sampleCanvasRef.current = c;
    }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(source, 0, 0, W, H);
    const img = ctx.getImageData(0, 0, W, H).data;
    const out = createFrame();
    for (let i = 0; i < W * H; i++) {
      out[i * 3] = Math.min(255, Math.round(img[i * 4] * mediaGain));
      out[i * 3 + 1] = Math.min(255, Math.round(img[i * 4 + 1] * mediaGain));
      out[i * 3 + 2] = Math.min(255, Math.round(img[i * 4 + 2] * mediaGain));
    }
    setMediaFrame(out);
    setMediaActive(true);
    if (state.config.mode === DisplayMode.CUSTOM) client.sendCustomFrame(out);
  }, [client, mediaGain, state.config.mode]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      ensureCustomMode();
      sampleCanvasToMatrix(img);
      onToast(`Loaded ${file.name} onto 9×11 matrix`);
    };
    img.src = URL.createObjectURL(file);
  };

  const toggleWebcam = async () => {
    if (webcamOn) {
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
      setWebcamOn(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 160, height: 160 } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        ensureCustomMode();
        setWebcamOn(true);
      }
    } catch {
      onToast('Camera permission denied or unavailable');
    }
  };

  useEffect(() => {
    if (!webcamOn) return;
    const timer = window.setInterval(() => {
      if (videoRef.current && videoRef.current.readyState >= 2) {
        sampleCanvasToMatrix(videoRef.current);
      }
    }, 66);
    return () => window.clearInterval(timer);
  }, [webcamOn, sampleCanvasToMatrix]);

  const gameMeta: Record<GameId, { name: string; hint: string }> = {
    snake: { name: 'Neon Snake', hint: 'Swipe matrix, use D-pad, or Arrow/WASD keys.' },
    tetris: { name: 'Tetris 9×11', hint: 'Left/Right move, Up/Action rotates, Down drops.' },
    breakout: { name: 'Brick Breaker', hint: 'Slide paddle Left/Right to bounce the ball.' },
    shooter: { name: 'Space Shooter', hint: 'Move starfighter & press Fire/Up/Space.' },
    flappy: { name: 'Flappy Pixel', hint: 'Tap matrix, Up, or Spacebar to flap!' },
  };

  return (
    <div className="stack-lg">
      {/* Studio header & Custom Mode status banner */}
      <div className="card row-between wrap">
        <div>
          <h2 className="section-title">LED Matrix Studio & Arcade</h2>
          <p className="muted text-sm">
            Streams real-time 9×11 RGB frames over WiFi WebSocket directly to your ESP32.
          </p>
        </div>
        <div className="row gap-sm">
          {state.config.mode !== DisplayMode.CUSTOM ? (
            <button className="btn btn-primary" onClick={ensureCustomMode}>
              <Radio size={16} /> Activate Custom Stream Mode
            </button>
          ) : (
            <span className="pill pill-success">
              <span className="dot-live" /> Custom Mode Active
            </span>
          )}
        </div>
      </div>

      {/* Studio Sub-tabs */}
      <div className="seg-tabs">
        <button className={`seg-tab ${tab === 'games' ? 'active' : ''}`} onClick={() => setTab('games')}>
          <Gamepad2 size={16} /> Arcade Games
        </button>
        <button className={`seg-tab ${tab === 'pixel' ? 'active' : ''}`} onClick={() => setTab('pixel')}>
          <Pencil size={16} /> Pixel Animator
        </button>
        <button className={`seg-tab ${tab === 'media' ? 'active' : ''}`} onClick={() => setTab('media')}>
          <ImageIcon size={16} /> Image & Cam
        </button>
      </div>

      {tab === 'games' && (
        <div className="studio-grid">
          <div className="card center-col gap-md">
            <div className="row-between full-w">
              <div>
                <div className="badge-row">
                  <span className="pill">Score: {score}</span>
                  <span className="pill pill-muted">Best: {highScores[gameId]}</span>
                </div>
              </div>
              <label className="toggle-chip">
                <input type="checkbox" checked={streamGame} onChange={(e) => setStreamGame(e.target.checked)} />
                <span>Stream to ESP32</span>
              </label>
            </div>

            <div className="matrix-stage">
              <MatrixCanvas
                frame={gameFrame}
                brightness={state.config.brightness}
                size="lg"
                onSwipe={(dir) => sendGameInput(dir === 'TAP' ? 'ACTION' : dir)}
              />
              {gameOver && (
                <div className="stage-overlay">
                  <div className="overlay-title">Game Over</div>
                  <div className="muted text-sm">Score {score}</div>
                  <button className="btn btn-primary" onClick={() => initGame(gameId, true)}>
                    <RotateCcw size={15} /> Play Again
                  </button>
                </div>
              )}
            </div>

            <p className="muted text-xs text-center">{gameMeta[gameId].hint}</p>
          </div>

          <div className="stack-md">
            <div className="card">
              <div className="card-label">Select Game</div>
              <div className="chip-grid">
                {(Object.keys(gameMeta) as GameId[]).map((id) => (
                  <button
                    key={id}
                    className={`game-select-btn ${gameId === id ? 'active' : ''}`}
                    onClick={() => initGame(id, true)}
                  >
                    <Gamepad2 size={16} />
                    <span>{gameMeta[id].name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="row-between mb-sm">
                <div className="card-label">Touch Controller</div>
                <div className="row gap-xs">
                  <button className="btn btn-sm" onClick={() => setGameRunning((r) => !r)}>
                    {gameRunning ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Start</>}
                  </button>
                  <button className="btn btn-sm" onClick={() => initGame(gameId, true)}>
                    <RotateCcw size={14} /> Restart
                  </button>
                </div>
              </div>

              <div className="controller-pad">
                <div className="dpad">
                  <div />
                  <button className="dpad-btn" onClick={() => sendGameInput('UP')} aria-label="Up"><ChevronUp size={22} /></button>
                  <div />
                  <button className="dpad-btn" onClick={() => sendGameInput('LEFT')} aria-label="Left"><ChevronLeft size={22} /></button>
                  <button className="dpad-btn dpad-center" onClick={() => sendGameInput('ACTION')} aria-label="Action">●</button>
                  <button className="dpad-btn" onClick={() => sendGameInput('RIGHT')} aria-label="Right"><ChevronRight size={22} /></button>
                  <div />
                  <button className="dpad-btn" onClick={() => sendGameInput('DOWN')} aria-label="Down"><ChevronDown size={22} /></button>
                  <div />
                </div>
                <button className="action-btn-big" onClick={() => sendGameInput('ACTION')}>
                  {gameId === 'tetris' ? 'ROTATE' : gameId === 'shooter' ? 'FIRE' : gameId === 'flappy' ? 'FLAP' : 'ACTION'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'pixel' && (
        <div className="studio-grid">
          <div className="card center-col gap-md">
            <div className="row-between full-w">
              <span className="pill">Frame {activeFrameIdx + 1} / {frames.length}</span>
              <label className="toggle-chip">
                <input type="checkbox" checked={streamPixel} onChange={(e) => setStreamPixel(e.target.checked)} />
                <span>Live ESP32 Sync</span>
              </label>
            </div>
            <MatrixCanvas
              frame={curFrame}
              brightness={Math.max(140, state.config.brightness)}
              size="lg"
              interactive
              onPixelAction={(x, y) => handlePixelAction(x, y)}
            />
            <p className="muted text-xs">Tap or drag on pixels to paint 9×11 art directly.</p>
          </div>

          <div className="stack-md">
            <div className="card">
              <div className="card-label">Drawing Tools</div>
              <div className="tool-row">
                <button className={`tool-btn ${tool === 'brush' ? 'active' : ''}`} onClick={() => setTool('brush')}><Pencil size={16} /> Brush</button>
                <button className={`tool-btn ${tool === 'eraser' ? 'active' : ''}`} onClick={() => setTool('eraser')}><Eraser size={16} /> Eraser</button>
                <button className={`tool-btn ${tool === 'fill' ? 'active' : ''}`} onClick={() => setTool('fill')}><PaintBucket size={16} /> Fill</button>
                <button className={`tool-btn ${tool === 'picker' ? 'active' : ''}`} onClick={() => setTool('picker')}><Pipette size={16} /> Pick</button>
                <button className={`tool-btn ${mirrorX ? 'active' : ''}`} onClick={() => setMirrorX((m) => !m)}><FlipHorizontal size={16} /> Mirror</button>
              </div>

              <div className="palette-grid">
                {PALETTE.map((sw) => (
                  <button
                    key={sw}
                    className={`swatch ${color.toLowerCase() === sw.toLowerCase() && tool !== 'eraser' ? 'active' : ''}`}
                    style={{ background: sw }}
                    onClick={() => { setColor(sw); if (tool === 'eraser') setTool('brush'); }}
                    aria-label={sw}
                  />
                ))}
                <label className="swatch-picker" title="Custom color">
                  <input type="color" value={color} onChange={(e) => { setColor(e.target.value); setTool('brush'); }} />
                </label>
              </div>
            </div>

            <div className="card">
              <div className="row-between mb-sm">
                <div className="card-label">Animation Timeline</div>
                <div className="row gap-xs">
                  <button className="btn btn-sm btn-primary" onClick={() => { ensureCustomMode(); setAnimPlaying((p) => !p); }}>
                    {animPlaying ? <><Pause size={14} /> Stop</> : <><Play size={14} /> Play</>}
                  </button>
                </div>
              </div>

              <div className="frame-strip">
                {frames.map((f, idx) => (
                  <button
                    key={idx}
                    className={`frame-thumb ${idx === activeFrameIdx ? 'active' : ''}`}
                    onClick={() => { setAnimPlaying(false); setActiveFrameIdx(idx); }}
                  >
                    <MatrixCanvas frame={f} size="sm" brightness={220} />
                    <span>#{idx + 1}</span>
                  </button>
                ))}
              </div>

              <div className="tool-row mt-sm">
                <button className="btn btn-sm" onClick={() => { setFrames((p) => [...p, createFrame()]); setActiveFrameIdx(frames.length); }}>
                  <Plus size={14} /> Add
                </button>
                <button className="btn btn-sm" onClick={() => { setFrames((p) => [...p, new Uint8Array(curFrame)]); setActiveFrameIdx(frames.length); }}>
                  <Copy size={14} /> Duplicate
                </button>
                <button
                  className="btn btn-sm"
                  disabled={frames.length <= 1}
                  onClick={() => {
                    setFrames((p) => p.filter((_, i) => i !== activeFrameIdx));
                    setActiveFrameIdx((i) => Math.max(0, i - 1));
                  }}
                >
                  <Trash2 size={14} /> Delete
                </button>
                <button className="btn btn-sm" onClick={() => setFrames((p) => p.map((f, i) => (i === activeFrameIdx ? createFrame() : f)))}>
                  Clear
                </button>
              </div>

              <div className="slider-row mt-sm">
                <span className="text-xs muted">FPS: {animFps}</span>
                <input type="range" min={1} max={15} value={animFps} onChange={(e) => setAnimFps(Number(e.target.value))} />
              </div>

              <div className="tool-row mt-sm">
                <span className="text-xs muted row gap-xs"><Sparkles size={13} /> Presets:</span>
                <button className="btn btn-xs" onClick={() => { setFrames(makeStarterAnimation('heart')); setActiveFrameIdx(0); }}>Heart</button>
                <button className="btn btn-xs" onClick={() => { setFrames(makeStarterAnimation('wave')); setActiveFrameIdx(0); }}>Wave</button>
                <button className="btn btn-xs" onClick={() => { setFrames(makeStarterAnimation('rocket')); setActiveFrameIdx(0); }}>Rocket</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'media' && (
        <div className="studio-grid">
          <div className="card center-col gap-md">
            <div className="card-label">9×11 Resampled Stream Preview</div>
            <MatrixCanvas frame={mediaActive ? mediaFrame : createFrame()} brightness={state.config.brightness} size="lg" />
            <video ref={videoRef} playsInline muted style={{ display: 'none' }} />
          </div>
          <div className="card stack-md">
            <div className="card-label">Image & Webcam Streamer</div>
            <p className="muted text-sm">
              Upload any photo/sprite or turn on your webcam to stream live downsampled colors to the 9×11 matrix.
            </p>
            <label className="btn btn-primary full-w">
              <Upload size={16} /> Upload Image
              <input type="file" accept="image/*" onChange={handleImageUpload} hidden />
            </label>
            <button className={`btn full-w ${webcamOn ? 'btn-danger' : ''}`} onClick={toggleWebcam}>
              <Camera size={16} /> {webcamOn ? 'Stop Live Webcam' : 'Start Live Webcam Stream'}
            </button>
            <div className="slider-row">
              <span className="text-xs muted">Boost: {mediaGain.toFixed(1)}×</span>
              <input type="range" min={0.6} max={2.0} step={0.1} value={mediaGain} onChange={(e) => setMediaGain(Number(e.target.value))} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
