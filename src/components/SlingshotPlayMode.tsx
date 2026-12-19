import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { GAME_BACKGROUNDS } from '../data/backgrounds';
import { BIRD_CHARACTERS } from '../data/characters';
import { sound } from '../utils/audio';
import { Star, RotateCcw, ArrowLeft, BookOpen, Sparkles, Lock, Target, Flame } from 'lucide-react';

export interface PlayRoundResult {
  score: number;
  pigsCleared: number;
  totalPigs: number;
  stars: number;
  coinsEarned: number;
  gemsEarned: number;
  leavesEarned: number;
}

interface SlingshotPlayModeProps {
  birdId: string;
  hatId: string;
  backgroundId: string;
  remainingPasses: number;
  onFinishRound: (result: PlayRoundResult) => void;
  onPlayAgain: () => void;
  onExit: () => void;
  onGoToExercises: () => void;
}

type Material = 'wood' | 'ice' | 'stone';
type PigKind = 'normal' | 'helmet' | 'king';

interface Block {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  material: Material;
  hp: number;
  maxHp: number;
  vy: number;
  destroyed: boolean;
}

interface Pig {
  id: number;
  x: number;
  y: number;
  r: number;
  kind: PigKind;
  hp: number;
  maxHp: number;
  vy: number;
  vx: number;
  alive: boolean;
  wobble: number;
}

interface FlyingBird {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  active: boolean;
  trail: Array<{ x: number; y: number }>;
  life: number;
  abilityUsed: boolean;
  rotation: number;
  isSubBird?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'circle' | 'rect';
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

const W = 960;
const H = 440;
const GROUND_Y = 382;
const SLING_X = 165;
const SLING_Y = 285;
const MAX_PULL = 105;
const GRAVITY = 0.36;
const LAUNCH_POWER = 0.195;
const TOTAL_BIRDS = 5;

const getBirdColors = (birdId: string): { main: string; belly: string; crest: string; abilityLabel: string; kind: 'dash' | 'bomb' | 'split' | 'boost' } => {
  if (birdId.includes('yellow') || birdId.includes('gold') || birdId.includes('lemon')) {
    return { main: '#facc15', belly: '#fefce8', crest: '#1c1917', abilityLabel: '閃電衝刺', kind: 'dash' };
  }
  if (birdId.includes('black') || birdId.includes('dark') || birdId.includes('shadow')) {
    return { main: '#1f2937', belly: '#9ca3af', crest: '#ef4444', abilityLabel: '爆裂衝擊', kind: 'bomb' };
  }
  if (birdId.includes('blue') || birdId.includes('cyan') || birdId.includes('ice')) {
    return { main: '#38bdf8', belly: '#e0f2fe', crest: '#0369a1', abilityLabel: '三重分身', kind: 'split' };
  }
  if (birdId.includes('pink') || birdId.includes('rose') || birdId.includes('melody')) {
    return { main: '#f472b6', belly: '#fce7f3', crest: '#be185d', abilityLabel: '疾風加速', kind: 'boost' };
  }
  if (birdId.includes('green') || birdId.includes('emerald')) {
    return { main: '#22c55e', belly: '#dcfce7', crest: '#14532d', abilityLabel: '爆裂衝擊', kind: 'bomb' };
  }
  if (birdId.includes('white')) {
    return { main: '#f8fafc', belly: '#e2e8f0', crest: '#f59e0b', abilityLabel: '三重分身', kind: 'split' };
  }
  if (birdId.includes('purple') || birdId.includes('violet')) {
    return { main: '#a855f7', belly: '#f3e8ff', crest: '#581c87', abilityLabel: '閃電衝刺', kind: 'dash' };
  }
  if (birdId.includes('orange')) {
    return { main: '#fb923c', belly: '#ffedd5', crest: '#9a3412', abilityLabel: '爆裂衝擊', kind: 'bomb' };
  }
  return { main: '#e3000f', belly: '#f4e0c4', crest: '#b91c1c', abilityLabel: '疾風加速', kind: 'boost' };
};

const getThemePalette = (theme: string) => {
  switch (theme) {
    case 'forest':
      return { skyTop: '#34d399', skyBottom: '#065f46', hill1: '#047857', hill2: '#064e3b', groundTop: '#16a34a', groundBody: '#713f12', accent: '#a7f3d0' };
    case 'snow':
      return { skyTop: '#7dd3fc', skyBottom: '#3730a3', hill1: '#cbd5e1', hill2: '#94a3b8', groundTop: '#f1f5f9', groundBody: '#334155', accent: '#e0f2fe' };
    case 'volcano':
      return { skyTop: '#f59e0b', skyBottom: '#450a0a', hill1: '#7f1d1d', hill2: '#292524', groundTop: '#dc2626', groundBody: '#1c1917', accent: '#fdba74' };
    case 'space':
      return { skyTop: '#1e1b4b', skyBottom: '#09090b', hill1: '#312e81', hill2: '#1e1b4b', groundTop: '#6366f1', groundBody: '#1e1b4b', accent: '#c4b5fd' };
    case 'beach':
      return { skyTop: '#fbbf24', skyBottom: '#9333ea', hill1: '#f59e0b', hill2: '#d97706', groundTop: '#fde68a', groundBody: '#b45309', accent: '#fef3c7' };
    default:
      return { skyTop: '#7dd3fc', skyBottom: '#2563eb', hill1: '#4ade80', hill2: '#16a34a', groundTop: '#22c55e', groundBody: '#78350f', accent: '#ffffff' };
  }
};

const createFort = (fortIndex: number): { blocks: Block[]; pigs: Pig[]; name: string } => {
  let bId = 1;
  let pId = 1;
  const block = (x: number, y: number, w: number, h: number, material: Material): Block => {
    const hpMap: Record<Material, number> = { wood: 2, ice: 1, stone: 3 };
    const hp = hpMap[material];
    return { id: bId++, x, y, w, h, material, hp, maxHp: hp, vy: 0, destroyed: false };
  };
  const pig = (x: number, y: number, kind: PigKind): Pig => {
    const r = kind === 'king' ? 24 : 19;
    const hp = kind === 'king' ? 3 : kind === 'helmet' ? 2 : 1;
    return { id: pId++, x, y: y - r, r, kind, hp, maxHp: hp, vy: 0, vx: 0, alive: true, wobble: Math.random() * Math.PI * 2 };
  };

  if (fortIndex % 3 === 0) {
    // Fort 1: Classic Wood Tower
    return {
      name: '木頭哨塔',
      blocks: [
        block(580, GROUND_Y - 70, 22, 70, 'wood'),
        block(688, GROUND_Y - 70, 22, 70, 'wood'),
        block(565, GROUND_Y - 90, 160, 20, 'wood'),

        block(595, GROUND_Y - 155, 20, 65, 'ice'),
        block(675, GROUND_Y - 155, 20, 65, 'ice'),
        block(585, GROUND_Y - 175, 120, 20, 'wood'),

        block(755, GROUND_Y - 70, 22, 70, 'wood'),
        block(845, GROUND_Y - 70, 22, 70, 'wood'),
        block(745, GROUND_Y - 90, 132, 20, 'ice')
      ],
      pigs: [
        pig(645, GROUND_Y, 'normal'),
        pig(645, GROUND_Y - 90, 'helmet'),
        pig(811, GROUND_Y, 'normal')
      ]
    };
  }

  if (fortIndex % 3 === 1) {
    // Fort 2: Twin Ice & Wood Fortress
    return {
      name: '冰晶雙堡',
      blocks: [
        block(540, GROUND_Y - 70, 20, 70, 'ice'),
        block(630, GROUND_Y - 70, 20, 70, 'ice'),
        block(530, GROUND_Y - 90, 130, 20, 'wood'),
        block(555, GROUND_Y - 150, 18, 60, 'wood'),
        block(617, GROUND_Y - 150, 18, 60, 'wood'),
        block(545, GROUND_Y - 170, 100, 20, 'ice'),

        block(710, GROUND_Y - 80, 22, 80, 'stone'),
        block(830, GROUND_Y - 80, 22, 80, 'stone'),
        block(700, GROUND_Y - 100, 162, 20, 'wood'),
        block(735, GROUND_Y - 165, 20, 65, 'ice'),
        block(805, GROUND_Y - 165, 20, 65, 'ice'),
        block(725, GROUND_Y - 185, 110, 20, 'wood')
      ],
      pigs: [
        pig(595, GROUND_Y, 'normal'),
        pig(595, GROUND_Y - 90, 'normal'),
        pig(780, GROUND_Y, 'helmet'),
        pig(780, GROUND_Y - 100, 'king')
      ]
    };
  }

  // Fort 3: Grand King Castle
  return {
    name: '豬王大城堡',
    blocks: [
      block(535, GROUND_Y - 75, 22, 75, 'stone'),
      block(635, GROUND_Y - 75, 22, 75, 'wood'),
      block(745, GROUND_Y - 75, 22, 75, 'wood'),
      block(845, GROUND_Y - 75, 22, 75, 'stone'),

      block(525, GROUND_Y - 95, 145, 20, 'wood'),
      block(735, GROUND_Y - 95, 145, 20, 'wood'),

      block(585, GROUND_Y - 160, 20, 65, 'ice'),
      block(695, GROUND_Y - 160, 20, 65, 'ice'),
      block(795, GROUND_Y - 160, 20, 65, 'ice'),
      block(575, GROUND_Y - 180, 250, 20, 'wood'),

      block(640, GROUND_Y - 245, 20, 65, 'wood'),
      block(740, GROUND_Y - 245, 20, 65, 'wood'),
      block(630, GROUND_Y - 265, 140, 20, 'ice')
    ],
    pigs: [
      pig(595, GROUND_Y, 'normal'),
      pig(700, GROUND_Y, 'helmet'),
      pig(805, GROUND_Y, 'normal'),
      pig(645, GROUND_Y - 95, 'normal'),
      pig(700, GROUND_Y - 180, 'king')
    ]
  };
};

export const SlingshotPlayMode: React.FC<SlingshotPlayModeProps> = ({
  birdId,
  hatId,
  backgroundId,
  remainingPasses,
  onFinishRound,
  onPlayAgain,
  onExit,
  onGoToExercises
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const currentBg = GAME_BACKGROUNDS.find(b => b.id === backgroundId) || GAME_BACKGROUNDS[0];
  const birdMeta = BIRD_CHARACTERS.find(b => b.id === birdId) || BIRD_CHARACTERS[0];
  const birdStyle = useMemo(() => getBirdColors(birdId), [birdId]);
  const palette = useMemo(() => getThemePalette(currentBg.theme), [currentBg.theme]);

  const onFinishRoundRef = useRef(onFinishRound);
  useEffect(() => {
    onFinishRoundRef.current = onFinishRound;
  }, [onFinishRound]);

  const [roundKey, setRoundKey] = useState(0);
  const [fortIndex, setFortIndex] = useState(() => Math.floor(Math.random() * 3));
  const [fortName, setFortName] = useState('');
  const [hudScore, setHudScore] = useState(0);
  const [birdsLeft, setBirdsLeft] = useState(TOTAL_BIRDS);
  const [pigsLeft, setPigsLeft] = useState(3);
  const [totalPigs, setTotalPigs] = useState(3);
  const [phase, setPhase] = useState<'aiming' | 'flying' | 'settling' | 'finished'>('aiming');
  const [roundResult, setRoundResult] = useState<PlayRoundResult | null>(null);
  const [canTriggerAbility, setCanTriggerAbility] = useState(false);

  const reportedRef = useRef(false);

  // Mutable simulation state stored in ref for smooth 60fps loop
  const simRef = useRef<{
    blocks: Block[];
    pigs: Pig[];
    birds: FlyingBird[];
    particles: Particle[];
    texts: FloatingText[];
    dragging: boolean;
    dragX: number;
    dragY: number;
    score: number;
    birdsRemaining: number;
    phase: 'aiming' | 'flying' | 'settling' | 'finished';
    settleTimer: number;
    shake: number;
  }>({
    blocks: [],
    pigs: [],
    birds: [],
    particles: [],
    texts: [],
    dragging: false,
    dragX: SLING_X,
    dragY: SLING_Y,
    score: 0,
    birdsRemaining: TOTAL_BIRDS,
    phase: 'aiming',
    settleTimer: 0,
    shake: 0
  });

  const spawnParticles = useCallback((x: number, y: number, color: string, count = 12, shape: 'circle' | 'rect' = 'rect') => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 5;
      simRef.current.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        size: 4 + Math.random() * 6,
        color,
        life: 0,
        maxLife: 28 + Math.random() * 20,
        shape
      });
    }
  }, []);

  const spawnText = useCallback((x: number, y: number, text: string, color = '#fde047') => {
    simRef.current.texts.push({
      x,
      y,
      text,
      color,
      life: 0,
      maxLife: 50
    });
  }, []);

  // Initialize fort when round starts
  useEffect(() => {
    const fort = createFort(fortIndex);
    reportedRef.current = false;
    simRef.current = {
      blocks: fort.blocks,
      pigs: fort.pigs,
      birds: [],
      particles: [],
      texts: [],
      dragging: false,
      dragX: SLING_X,
      dragY: SLING_Y,
      score: 0,
      birdsRemaining: TOTAL_BIRDS,
      phase: 'aiming',
      settleTimer: 0,
      shake: 0
    };
    setFortName(fort.name);
    setHudScore(0);
    setBirdsLeft(TOTAL_BIRDS);
    setPigsLeft(fort.pigs.length);
    setTotalPigs(fort.pigs.length);
    setPhase('aiming');
    setRoundResult(null);
    setCanTriggerAbility(false);
  }, [roundKey, fortIndex]);

  const finishCurrentRound = useCallback(() => {
    if (reportedRef.current) return;
    reportedRef.current = true;
    const s = simRef.current;
    s.phase = 'finished';
    setPhase('finished');
    setCanTriggerAbility(false);

    const aliveCount = s.pigs.filter(p => p.alive).length;
    const cleared = s.pigs.length - aliveCount;
    const bonusBirds = aliveCount === 0 ? s.birdsRemaining * 500 : 0;
    const finalScore = s.score + bonusBirds;

    let stars = 1;
    if (aliveCount === 0) stars = 3;
    else if (cleared >= Math.ceil(s.pigs.length * 0.6)) stars = 2;

    const coinsEarned = Math.round(finalScore / 25) + stars * 15;
    const gemsEarned = stars === 3 ? 3 : stars === 2 ? 1 : 0;
    const leavesEarned = stars * 3;

    const res: PlayRoundResult = {
      score: finalScore,
      pigsCleared: cleared,
      totalPigs: s.pigs.length,
      stars,
      coinsEarned,
      gemsEarned,
      leavesEarned
    };

    setHudScore(finalScore);
    setRoundResult(res);
    onFinishRoundRef.current(res);

    sound.playFanfare();
    if (aliveCount === 0) {
      confetti({ particleCount: 110, spread: 80, origin: { y: 0.55 } });
    }
  }, []);

  const triggerMidAirAbility = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'flying') return;
    const mainBird = s.birds.find(b => b.active && !b.isSubBird && !b.abilityUsed);
    if (!mainBird) return;
    mainBird.abilityUsed = true;
    setCanTriggerAbility(false);

    if (birdStyle.kind === 'dash') {
      sound.playPowerUp();
      mainBird.vx = Math.max(mainBird.vx * 1.9, 19);
      mainBird.vy *= 0.25;
      spawnParticles(mainBird.x, mainBird.y, '#fde047', 16, 'circle');
      spawnText(mainBird.x, mainBird.y - 25, '⚡ 衝刺！', '#fde047');
    } else if (birdStyle.kind === 'bomb') {
      sound.playPigHit();
      s.shake = 14;
      const blastR = 135;
      spawnParticles(mainBird.x, mainBird.y, '#f97316', 28, 'circle');
      spawnParticles(mainBird.x, mainBird.y, '#1f2937', 16, 'rect');
      spawnText(mainBird.x, mainBird.y - 30, '💥 轟炸！', '#fb923c');

      s.blocks.forEach(b => {
        if (b.destroyed) return;
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        if (Math.hypot(cx - mainBird.x, cy - mainBird.y) < blastR) {
          b.hp = 0;
          b.destroyed = true;
          s.score += 150;
          spawnParticles(cx, cy, b.material === 'ice' ? '#7dd3fc' : '#d97706', 8);
        }
      });
      s.pigs.forEach(p => {
        if (!p.alive) return;
        if (Math.hypot(p.x - mainBird.x, p.y - mainBird.y) < blastR) {
          p.hp = 0;
          p.alive = false;
          s.score += p.kind === 'king' ? 1000 : p.kind === 'helmet' ? 700 : 500;
          spawnParticles(p.x, p.y, '#84cc16', 16, 'circle');
          spawnText(p.x, p.y - 20, p.kind === 'king' ? '+1000' : '+500', '#bef264');
        }
      });
      mainBird.active = false;
      s.phase = 'settling';
      s.settleTimer = 55;
      setPhase('settling');
    } else if (birdStyle.kind === 'split') {
      sound.playPowerUp();
      spawnText(mainBird.x, mainBird.y - 25, '✦ 分身！', '#7dd3fc');
      spawnParticles(mainBird.x, mainBird.y, '#7dd3fc', 12, 'circle');
      [-3.2, 3.2].forEach(dv => {
        s.birds.push({
          x: mainBird.x,
          y: mainBird.y,
          vx: mainBird.vx * 1.05,
          vy: mainBird.vy + dv,
          r: 15,
          active: true,
          trail: [],
          life: 0,
          abilityUsed: true,
          rotation: mainBird.rotation,
          isSubBird: true
        });
      });
    } else {
      sound.playPowerUp();
      mainBird.vx *= 1.45;
      mainBird.vy += 1.5;
      spawnParticles(mainBird.x, mainBird.y, '#fb7185', 14, 'circle');
      spawnText(mainBird.x, mainBird.y - 25, '🚀 加速！', '#fda4af');
    }
  }, [birdStyle.kind, spawnParticles, spawnText]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (s.phase === 'flying') {
      triggerMidAirAbility();
      return;
    }
    if (s.phase !== 'aiming') return;

    const pt = toCanvasCoords(e.clientX, e.clientY);
    if (Math.hypot(pt.x - SLING_X, pt.y - SLING_Y) <= 80) {
      s.dragging = true;
      sound.playSlingStretch();
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (!s.dragging || s.phase !== 'aiming') return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    const dx = pt.x - SLING_X;
    const dy = pt.y - SLING_Y;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_PULL) {
      s.dragX = SLING_X + (dx / dist) * MAX_PULL;
      s.dragY = SLING_Y + (dy / dist) * MAX_PULL;
    } else {
      s.dragX = pt.x;
      s.dragY = pt.y;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (!s.dragging) return;
    s.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const pullX = SLING_X - s.dragX;
    const pullY = SLING_Y - s.dragY;
    const pullDist = Math.hypot(pullX, pullY);

    if (pullDist < 16) {
      s.dragX = SLING_X;
      s.dragY = SLING_Y;
      return;
    }

    // Launch!
    sound.playLaunch();
    s.birds = [
      {
        x: s.dragX,
        y: s.dragY,
        vx: pullX * LAUNCH_POWER,
        vy: pullY * LAUNCH_POWER,
        r: 20,
        active: true,
        trail: [],
        life: 0,
        abilityUsed: false,
        rotation: 0
      }
    ];
    s.dragX = SLING_X;
    s.dragY = SLING_Y;
    s.birdsRemaining = Math.max(0, s.birdsRemaining - 1);
    setBirdsLeft(s.birdsRemaining);
    s.phase = 'flying';
    setPhase('flying');
    setCanTriggerAbility(true);
  };

  const handleSkipWait = () => {
    const s = simRef.current;
    if (s.phase !== 'flying' && s.phase !== 'settling') return;
    s.birds = [];
    const alive = s.pigs.filter(p => p.alive).length;
    if (alive === 0 || s.birdsRemaining <= 0) {
      finishCurrentRound();
    } else {
      s.phase = 'aiming';
      setPhase('aiming');
      setCanTriggerAbility(false);
    }
  };

  // Main game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;

    const drawBirdShape = (x: number, y: number, r: number, rotation: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);

      // Body
      ctx.fillStyle = birdStyle.main;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#1c1917';
      ctx.stroke();

      // Belly
      ctx.fillStyle = birdStyle.belly;
      ctx.beginPath();
      ctx.ellipse(2, r * 0.45, r * 0.65, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();

      // Eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.25, -r * 0.12, r * 0.28, 0, Math.PI * 2);
      ctx.arc(r * 0.65, -r * 0.12, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Pupils
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(r * 0.32, -r * 0.1, r * 0.11, 0, Math.PI * 2);
      ctx.arc(r * 0.7, -r * 0.1, r * 0.1, 0, Math.PI * 2);
      ctx.fill();

      // Angry Eyebrows
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(r * 0.5, -r * 0.28);
      ctx.lineTo(r * 0.85, -r * 0.45);
      ctx.stroke();

      // Beak
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(r * 0.48, r * 0.08);
      ctx.lineTo(r * 1.15, r * 0.22);
      ctx.lineTo(r * 0.52, r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Hat overlay
      if (hatId === 'cat') {
        ctx.fillStyle = '#1f2937';
        ctx.beginPath();
        ctx.moveTo(-r * 0.6, -r * 0.7);
        ctx.lineTo(-r * 0.3, -r * 1.35);
        ctx.lineTo(0, -r * 0.85);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(r * 0.05, -r * 0.85);
        ctx.lineTo(r * 0.35, -r * 1.35);
        ctx.lineTo(r * 0.65, -r * 0.7);
        ctx.fill();
      } else if (hatId === 'dog') {
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.ellipse(-r * 0.75, -r * 0.35, r * 0.28, r * 0.5, 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else if (hatId === 'transformer') {
        ctx.fillStyle = '#3b82f6';
        ctx.fillRect(-r * 0.6, -r * 1.1, r * 1.2, r * 0.32);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-r * 0.15, -r * 1.3, r * 0.3, r * 0.3);
      } else if (hatId === 'shades') {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(r * 0.02, -r * 0.25, r * 0.46, r * 0.24);
        ctx.fillRect(r * 0.5, -r * 0.25, r * 0.38, r * 0.24);
        ctx.fillRect(r * 0.45, -r * 0.17, r * 0.1, r * 0.06);
      }

      ctx.restore();
    };

    const drawPig = (p: Pig) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      const bob = Math.sin(p.wobble) * 1.5;
      ctx.translate(0, bob);

      // Ears
      ctx.fillStyle = '#65a30d';
      ctx.beginPath();
      ctx.arc(-p.r * 0.62, -p.r * 0.7, p.r * 0.26, 0, Math.PI * 2);
      ctx.arc(p.r * 0.62, -p.r * 0.7, p.r * 0.26, 0, Math.PI * 2);
      ctx.fill();

      // Body
      ctx.fillStyle = '#84cc16';
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#365314';
      ctx.stroke();

      // Eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-p.r * 0.46, -p.r * 0.15, p.r * 0.24, 0, Math.PI * 2);
      ctx.arc(p.r * 0.46, -p.r * 0.15, p.r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(-p.r * 0.46, -p.r * 0.15, p.r * 0.1, 0, Math.PI * 2);
      ctx.arc(p.r * 0.46, -p.r * 0.15, p.r * 0.1, 0, Math.PI * 2);
      ctx.fill();

      // Snout
      ctx.fillStyle = '#a3e635';
      ctx.strokeStyle = '#365314';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, p.r * 0.12, p.r * 0.36, p.r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1a2e05';
      ctx.beginPath();
      ctx.arc(-p.r * 0.13, p.r * 0.12, p.r * 0.08, 0, Math.PI * 2);
      ctx.arc(p.r * 0.13, p.r * 0.12, p.r * 0.08, 0, Math.PI * 2);
      ctx.fill();

      // Helmet / Crown
      if (p.kind === 'helmet') {
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(0, -p.r * 0.35, p.r * 0.85, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (p.kind === 'king') {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-p.r * 0.65, -p.r * 0.65);
        ctx.lineTo(-p.r * 0.5, -p.r * 1.3);
        ctx.lineTo(-p.r * 0.15, -p.r * 0.9);
        ctx.lineTo(0, -p.r * 1.45);
        ctx.lineTo(p.r * 0.15, -p.r * 0.9);
        ctx.lineTo(p.r * 0.5, -p.r * 1.3);
        ctx.lineTo(p.r * 0.65, -p.r * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Damage cracks if hp < maxHp
      if (p.hp < p.maxHp) {
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-6, -p.r * 0.5);
        ctx.lineTo(2, -p.r * 0.25);
        ctx.stroke();
      }

      ctx.restore();
    };

    const drawSlingshot = (backOnly: boolean) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#5c2e0b';
      ctx.lineWidth = 14;
      if (backOnly) {
        // Stem + Right fork
        ctx.beginPath();
        ctx.moveTo(SLING_X, GROUND_Y);
        ctx.lineTo(SLING_X, SLING_Y + 34);
        ctx.lineTo(SLING_X + 18, SLING_Y - 12);
        ctx.stroke();
      } else {
        // Left fork
        ctx.strokeStyle = '#7c3f12';
        ctx.lineWidth = 13;
        ctx.beginPath();
        ctx.moveTo(SLING_X, SLING_Y + 34);
        ctx.lineTo(SLING_X - 18, SLING_Y - 12);
        ctx.stroke();
      }
      ctx.restore();
    };

    const updatePhysics = () => {
      const s = simRef.current;

      // Update screen shake
      if (s.shake > 0) s.shake *= 0.85;
      if (s.shake < 0.3) s.shake = 0;

      // Animate pigs wobble + gravity settling
      s.pigs.forEach(p => {
        if (!p.alive) return;
        p.wobble += 0.08;
        p.x += p.vx;
        p.vx *= 0.92;
        p.vy += GRAVITY;
        p.y += p.vy;

        // Ground collision
        if (p.y + p.r > GROUND_Y) {
          if (p.vy > 7.5) {
            p.hp -= 1;
            sound.playPigHit();
            if (p.hp <= 0) {
              p.alive = false;
              s.score += p.kind === 'king' ? 1000 : p.kind === 'helmet' ? 700 : 500;
              spawnParticles(p.x, p.y, '#84cc16', 14, 'circle');
              spawnText(p.x, p.y - 18, p.kind === 'king' ? '+1000' : '+500', '#bef264');
            }
          }
          p.y = GROUND_Y - p.r;
          p.vy = 0;
        }

        // Rest on blocks
        s.blocks.forEach(b => {
          if (b.destroyed) return;
          if (p.x > b.x - p.r * 0.5 && p.x < b.x + b.w + p.r * 0.5) {
            if (p.vy >= 0 && p.y + p.r >= b.y && p.y + p.r - p.vy <= b.y + 12) {
              if (p.vy > 7) {
                p.hp -= 1;
                if (p.hp <= 0) {
                  p.alive = false;
                  s.score += p.kind === 'king' ? 1000 : 500;
                  sound.playPigHit();
                  spawnParticles(p.x, p.y, '#84cc16', 14, 'circle');
                  spawnText(p.x, p.y - 18, '+500', '#bef264');
                }
              }
              p.y = b.y - p.r;
              p.vy = 0;
            }
          }
        });
      });

      // Simple block gravity settling
      s.blocks.forEach(b => {
        if (b.destroyed) return;
        let supported = b.y + b.h >= GROUND_Y - 1;
        if (!supported) {
          for (const other of s.blocks) {
            if (other.destroyed || other.id === b.id) continue;
            const overlapX = b.x < other.x + other.w - 4 && b.x + b.w > other.x + 4;
            if (overlapX && Math.abs(b.y + b.h - other.y) <= 8) {
              supported = true;
              break;
            }
          }
        }
        if (!supported) {
          b.vy += GRAVITY * 0.8;
          b.y += b.vy;
          if (b.y + b.h > GROUND_Y) {
            b.y = GROUND_Y - b.h;
            b.vy = 0;
          }
        } else {
          b.vy = 0;
        }
      });

      // Update flying birds
      if (s.phase === 'flying') {
        let anyActive = false;
        s.birds.forEach(bird => {
          if (!bird.active) return;
          anyActive = true;
          bird.life += 1;
          bird.vy += GRAVITY;
          bird.x += bird.vx;
          bird.y += bird.vy;
          bird.rotation = Math.atan2(bird.vy, bird.vx);

          if (bird.life % 3 === 0) {
            bird.trail.push({ x: bird.x, y: bird.y });
            if (bird.trail.length > 26) bird.trail.shift();
          }

          // Ground bounce
          if (bird.y + bird.r > GROUND_Y) {
            bird.y = GROUND_Y - bird.r;
            bird.vy = -bird.vy * 0.38;
            bird.vx *= 0.72;
            if (Math.abs(bird.vy) < 1.2) bird.vy = 0;
          }

          // Out of bounds or stopped
          if (bird.x > W + 80 || bird.x < -80 || (bird.life > 45 && Math.hypot(bird.vx, bird.vy) < 1.3)) {
            bird.active = false;
          }

          // Collision with blocks
          s.blocks.forEach(b => {
            if (b.destroyed) return;
            const closestX = Math.max(b.x, Math.min(bird.x, b.x + b.w));
            const closestY = Math.max(b.y, Math.min(bird.y, b.y + b.h));
            const dx = bird.x - closestX;
            const dy = bird.y - closestY;
            const dist = Math.hypot(dx, dy);

            if (dist < bird.r) {
              const speed = Math.hypot(bird.vx, bird.vy);
              const dmg = speed > 13 ? 3 : speed > 7 ? 2 : 1;
              b.hp -= dmg;
              s.shake = Math.max(s.shake, 5);
              if (b.hp <= 0) {
                b.destroyed = true;
                s.score += b.material === 'stone' ? 200 : 120;
                sound.playCoin();
                spawnParticles(
                  b.x + b.w / 2,
                  b.y + b.h / 2,
                  b.material === 'ice' ? '#7dd3fc' : b.material === 'stone' ? '#94a3b8' : '#b45309',
                  10
                );
                spawnText(b.x + b.w / 2, b.y, b.material === 'stone' ? '+200' : '+120', '#fef08a');
                bird.vx *= b.material === 'stone' ? 0.55 : b.material === 'wood' ? 0.78 : 0.92;
                bird.vy *= 0.85;
              } else {
                bird.vx *= -0.35;
                bird.vy *= 0.7;
                bird.x += (dx / (dist || 1)) * (bird.r - dist);
                bird.y += (dy / (dist || 1)) * (bird.r - dist);
              }
            }
          });

          // Collision with pigs
          s.pigs.forEach(p => {
            if (!p.alive) return;
            const dist = Math.hypot(bird.x - p.x, bird.y - p.y);
            if (dist < bird.r + p.r) {
              const speed = Math.hypot(bird.vx, bird.vy);
              p.hp -= speed > 9 ? 3 : 2;
              p.vx += bird.vx * 0.4;
              p.vy -= 2.5;
              s.shake = Math.max(s.shake, 8);
              sound.playPigHit();
              if (p.hp <= 0) {
                p.alive = false;
                const pts = p.kind === 'king' ? 1000 : p.kind === 'helmet' ? 700 : 500;
                s.score += pts;
                spawnParticles(p.x, p.y, '#84cc16', 18, 'circle');
                spawnText(p.x, p.y - 22, `+${pts}`, '#bef264');
              } else {
                spawnParticles(p.x, p.y, '#fde047', 6, 'circle');
              }
              bird.vx *= 0.65;
            }
          });
        });

        const aliveCount = s.pigs.filter(p => p.alive).length;
        setPigsLeft(aliveCount);
        setHudScore(s.score);

        if (aliveCount === 0) {
          s.phase = 'settling';
          s.settleTimer = 50;
          setPhase('settling');
          setCanTriggerAbility(false);
        } else if (!anyActive) {
          s.phase = 'settling';
          s.settleTimer = 45;
          setPhase('settling');
          setCanTriggerAbility(false);
        }
      } else if (s.phase === 'settling') {
        s.settleTimer -= 1;
        const aliveCount = s.pigs.filter(p => p.alive).length;
        setPigsLeft(aliveCount);
        setHudScore(s.score);
        if (s.settleTimer <= 0) {
          if (aliveCount === 0 || s.birdsRemaining <= 0) {
            finishCurrentRound();
          } else {
            s.birds = [];
            s.phase = 'aiming';
            setPhase('aiming');
          }
        }
      }

      // Particles
      s.particles = s.particles.filter(pt => {
        pt.life += 1;
        pt.vy += 0.22;
        pt.x += pt.vx;
        pt.y += pt.vy;
        return pt.life < pt.maxLife;
      });

      // Floating texts
      s.texts = s.texts.filter(ft => {
        ft.life += 1;
        ft.y -= 1.2;
        return ft.life < ft.maxLife;
      });
    };

    const drawScene = () => {
      const s = simRef.current;
      ctx.save();
      if (s.shake > 0) {
        ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
      }

      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      sky.addColorStop(0, palette.skyTop);
      sky.addColorStop(1, palette.skyBottom);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Decorative clouds / stars
      if (currentBg.theme === 'space') {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        for (let i = 0; i < 28; i++) {
          ctx.beginPath();
          ctx.arc((i * 137) % W, (i * 53) % (GROUND_Y - 60), (i % 3) + 1, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.ellipse(210, 72, 65, 22, 0, 0, Math.PI * 2);
        ctx.ellipse(250, 62, 40, 20, 0, 0, Math.PI * 2);
        ctx.ellipse(660, 82, 75, 24, 0, 0, Math.PI * 2);
        ctx.ellipse(710, 70, 44, 22, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rolling hills
      ctx.fillStyle = palette.hill1;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.quadraticCurveTo(220, GROUND_Y - 95, 480, GROUND_Y - 25);
      ctx.quadraticCurveTo(760, GROUND_Y - 120, W, GROUND_Y - 30);
      ctx.lineTo(W, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = palette.hill2;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.quadraticCurveTo(320, GROUND_Y - 55, 620, GROUND_Y - 15);
      ctx.quadraticCurveTo(820, GROUND_Y - 70, W, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      // Ground
      ctx.fillStyle = palette.groundBody;
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.fillStyle = palette.groundTop;
      ctx.fillRect(0, GROUND_Y, W, 16);

      // Waiting birds queue on the left
      for (let i = 0; i < Math.min(s.birdsRemaining - (s.phase === 'aiming' ? 1 : 0), 4); i++) {
        drawBirdShape(102 - i * 30, GROUND_Y - 14, 13, 0);
      }

      // Slingshot back arm
      drawSlingshot(true);

      // Trajectory preview while dragging
      if (s.dragging && s.phase === 'aiming') {
        const pullX = SLING_X - s.dragX;
        const pullY = SLING_Y - s.dragY;
        const vx = pullX * LAUNCH_POWER;
        const vy = pullY * LAUNCH_POWER;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        for (let t = 4; t <= 40; t += 4) {
          const px = s.dragX + vx * t;
          const py = s.dragY + vy * t + 0.5 * GRAVITY * t * t;
          if (py > GROUND_Y) break;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(2.5, 6 - t * 0.08), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Elastic band (back)
      const anchorX = s.phase === 'aiming' ? s.dragX : SLING_X;
      const anchorY = s.phase === 'aiming' ? s.dragY : SLING_Y;
      if (s.phase === 'aiming') {
        ctx.strokeStyle = '#3b1d08';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(SLING_X + 16, SLING_Y - 8);
        ctx.lineTo(anchorX, anchorY);
        ctx.stroke();
      }

      // Aiming bird sitting in slingshot
      if (s.phase === 'aiming' && s.birdsRemaining > 0) {
        drawBirdShape(anchorX, anchorY, 20, 0);
      }

      // Elastic band (front)
      if (s.phase === 'aiming') {
        ctx.strokeStyle = '#4e270b';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(SLING_X - 16, SLING_Y - 8);
        ctx.lineTo(anchorX, anchorY);
        ctx.stroke();
      }

      // Slingshot front arm
      drawSlingshot(false);

      // Draw fort blocks
      s.blocks.forEach(b => {
        if (b.destroyed) return;
        const dmgRatio = b.hp / b.maxHp;
        if (b.material === 'wood') {
          ctx.fillStyle = dmgRatio > 0.5 ? '#c27834' : '#9a5b20';
          ctx.strokeStyle = '#5c2e0b';
        } else if (b.material === 'ice') {
          ctx.fillStyle = 'rgba(125, 211, 252, 0.85)';
          ctx.strokeStyle = '#0284c7';
        } else {
          ctx.fillStyle = dmgRatio > 0.5 ? '#64748b' : '#475569';
          ctx.strokeStyle = '#1e293b';
        }
        ctx.lineWidth = 2.5;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeRect(b.x, b.y, b.w, b.h);

        // Crack lines when damaged
        if (dmgRatio < 1) {
          ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(b.x + b.w * 0.25, b.y + 4);
          ctx.lineTo(b.x + b.w * 0.55, b.y + b.h * 0.5);
          ctx.lineTo(b.x + b.w * 0.4, b.y + b.h - 4);
          ctx.stroke();
        }
      });

      // Draw pigs
      s.pigs.forEach(p => {
        if (p.alive) drawPig(p);
      });

      // Draw flying birds & trails
      s.birds.forEach(bird => {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        bird.trail.forEach((pt, idx) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 2 + idx * 0.14, 0, Math.PI * 2);
          ctx.fill();
        });
        if (bird.active) {
          drawBirdShape(bird.x, bird.y, bird.r, bird.rotation);
        }
      });

      // Particles
      s.particles.forEach(pt => {
        const alpha = 1 - pt.life / pt.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        if (pt.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
        }
      });
      ctx.globalAlpha = 1;

      // Floating score text
      ctx.font = '900 22px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      s.texts.forEach(ft => {
        const alpha = 1 - ft.life / ft.maxLife;
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 4;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      });
      ctx.globalAlpha = 1;

      // Subtle pull cue
      if (s.phase === 'aiming' && !s.dragging) {
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.beginPath();
        ctx.roundRect(SLING_X - 72, SLING_Y - 70, 144, 28, 14);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 13px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('← 拖曳小鳥拉彈弓', SLING_X, SLING_Y - 51);
      }

      ctx.restore();
    };

    const tick = () => {
      updatePhysics();
      drawScene();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [birdStyle, currentBg.theme, finishCurrentRound, hatId, palette, roundKey]);

  return (
    <div className="w-full max-w-5xl flex flex-col items-center animate-in fade-in duration-300">
      {/* Top Bar */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2 mb-3">
        <button
          onClick={onExit}
          className="px-4 py-2 rounded-xl bg-stone-900/85 hover:bg-stone-800 text-white font-black text-sm flex items-center gap-1.5 border-2 border-stone-600 cursor-pointer active:scale-95"
        >
          <ArrowLeft className="w-4 h-4" /> 返回主選單
        </button>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">
          <div className="px-3 py-1.5 rounded-xl bg-amber-950/90 border-2 border-amber-500 text-yellow-300 font-black text-xs sm:text-sm flex items-center gap-1.5">
            <Target className="w-4 h-4 text-yellow-400" />
            <span>要塞：{fortName}</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-stone-900/90 border-2 border-red-500 text-white font-black text-xs sm:text-sm">
            🐦 剩餘小鳥: <span className="text-yellow-300 font-mono">{birdsLeft}</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-stone-900/90 border-2 border-green-500 text-white font-black text-xs sm:text-sm">
            🐷 綠豬: <span className="text-lime-400 font-mono">{pigsLeft}/{totalPigs}</span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-amber-950/90 border-2 border-yellow-400 text-yellow-300 font-black text-xs sm:text-sm font-mono">
            分數: {hudScore}
          </div>
        </div>
      </div>

      {/* Canvas Game Area */}
      <div className="relative w-full rounded-3xl overflow-hidden border-4 border-amber-900 shadow-2xl bg-sky-500">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="w-full h-auto block touch-none cursor-grab active:cursor-grabbing"
          style={{ aspectRatio: `${W} / ${H}` }}
        />

        {/* Mid-air ability / skip controls overlay */}
        {(phase === 'flying' || phase === 'settling') && (
          <div className="absolute bottom-3 right-3 flex items-center gap-2">
            {canTriggerAbility && phase === 'flying' && (
              <button
                onClick={triggerMidAirAbility}
                className="btn-game px-4 py-2 rounded-full text-white font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-xl cursor-pointer animate-pulse"
                style={{ background: 'linear-gradient(to bottom, #f59e0b, #d97706)', borderColor: '#78350f' }}
              >
                <Flame className="w-4 h-4" />
                點擊發動：{birdStyle.abilityLabel}
              </button>
            )}
            <button
              onClick={handleSkipWait}
              className="px-3 py-2 rounded-full bg-stone-900/80 hover:bg-stone-800 text-stone-100 font-bold text-xs border border-stone-500 cursor-pointer"
            >
              下一隻 →
            </button>
          </div>
        )}

        {/* Finished Round Overlay */}
        {phase === 'finished' && roundResult && (
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="wood-panel rounded-3xl p-6 sm:p-8 max-w-md w-full text-center border-4 border-amber-900 shadow-2xl">
              <h3 className="angry-font text-3xl sm:text-4xl text-white drop-shadow mb-2">
                {roundResult.pigsCleared === roundResult.totalPigs ? '🎉 大獲全勝！' : '🎮 遊戲結算！'}
              </h3>

              <div className="flex justify-center gap-2 my-3">
                {[1, 2, 3].map(st => (
                  <Star
                    key={st}
                    className={`w-12 h-12 ${
                      st <= roundResult.stars ? 'fill-yellow-400 text-yellow-600 drop-shadow-lg' : 'text-stone-500/40'
                    }`}
                  />
                ))}
              </div>

              <p className="text-lg font-black text-amber-950">
                擊敗綠豬：{roundResult.pigsCleared} / {roundResult.totalPigs} 隻
              </p>
              <p className="text-base font-bold text-stone-800 font-mono mb-3">
                本局總分：{roundResult.score} 分
              </p>

              {/* Earned Rewards */}
              <div className="flex justify-center gap-4 bg-amber-950/75 p-3 rounded-2xl border border-amber-700 text-white mb-5">
                <div className="flex items-center gap-1.5">
                  <svg viewBox="0 0 100 100" className="w-6 h-6"><use href="#icon-coin" /></svg>
                  <span className="font-black text-yellow-300 font-mono">+{roundResult.coinsEarned}</span>
                </div>
                {roundResult.gemsEarned > 0 && (
                  <div className="flex items-center gap-1.5">
                    <svg viewBox="0 0 100 100" className="w-6 h-6"><use href="#icon-gem" /></svg>
                    <span className="font-black text-cyan-300 font-mono">+{roundResult.gemsEarned}</span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <svg viewBox="0 0 100 100" className="w-6 h-6"><use href="#icon-leaf" /></svg>
                  <span className="font-black text-emerald-300 font-mono">+{roundResult.leavesEarned}</span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                {remainingPasses > 0 ? (
                  <button
                    onClick={() => {
                      onPlayAgain();
                      setFortIndex(prev => prev + 1);
                      setRoundKey(prev => prev + 1);
                    }}
                    className="btn-game w-full py-3 rounded-2xl text-white angry-font text-lg flex items-center justify-center gap-2 cursor-pointer"
                    style={{ background: 'linear-gradient(to bottom, #10b981, #059669)', borderColor: '#065f46' }}
                  >
                    <RotateCcw className="w-5 h-5" />
                    再玩一局（剩餘 {remainingPasses} 張遊玩券）
                  </button>
                ) : (
                  <button
                    onClick={onGoToExercises}
                    className="btn-game w-full py-3 rounded-2xl text-white angry-font text-base sm:text-lg flex items-center justify-center gap-2 cursor-pointer"
                    style={{ background: 'linear-gradient(to bottom, #0284c7, #0369a1)', borderColor: '#075985' }}
                  >
                    <Lock className="w-4 h-4 text-yellow-300" />
                    <span>遊玩券已用完 — 完成 1 份練習再解鎖</span>
                  </button>
                )}

                <button
                  onClick={onExit}
                  className="w-full py-2.5 rounded-2xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-black text-sm border border-stone-600 cursor-pointer"
                >
                  返回主選單
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Tips Banner */}
      <div className="w-full mt-3 wood-panel rounded-2xl px-4 py-3 text-center text-xs sm:text-sm font-black text-amber-950 flex flex-wrap items-center justify-center gap-3 border-4 border-amber-900">
        <span className="flex items-center gap-1">
          <Sparkles className="w-4 h-4 text-amber-700" />
          目前出戰：{birdMeta.name}
        </span>
        <span>•</span>
        <span>向後拖曳彈弓瞄準，放手發射！飛行中點擊畫面可發動「{birdStyle.abilityLabel}」！</span>
        <span>•</span>
        <span className="flex items-center gap-1 text-emerald-800">
          <BookOpen className="w-4 h-4" />
          剩餘遊玩券：{remainingPasses} 張
        </span>
      </div>
    </div>
  );
};
