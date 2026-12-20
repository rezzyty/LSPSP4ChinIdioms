import React, { useState, useMemo, useRef, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { IdiomDefinition } from '../types';
import { BirdAvatar } from './BirdSvg';
import { sound } from '../utils/audio';
import {
  Star,
  RotateCcw,
  ArrowRight,
  ChevronLeft,
  CheckCircle2,
  XCircle,
  Volume2,
  Puzzle,
  Sparkles,
  Gamepad2,
  Play
} from 'lucide-react';

export type MatchingMode = 'meaning' | 'example';

export interface MatchingResultPayload {
  stageId: number;
  mode: MatchingMode;
  score: number;
  correctMatches: number;
  totalPairs: number;
  mistakes: number;
  highestStreak: number;
  stars: number;
  coinsEarned: number;
  gemsEarned: number;
  pearlsEarned: number;
  leavesEarned: number;
}

interface MatchingGameProps {
  stageId: number;
  stageTitle: string;
  stageRange: string;
  idioms: IdiomDefinition[];
  mode: MatchingMode;
  equippedBird: string;
  equippedHat: string;
  playPassesAfterComplete: number;
  onComplete: (result: MatchingResultPayload) => void;
  onPlayNow: () => void;
  onBackToMenu: () => void;
}

const PAIRS_PER_ROUND = 5;

const shuffleArray = <T,>(arr: T[]): T[] => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

// Keep meaning prompts concise and free of hint tags that clutter quick reading on iPad
const getPromptText = (item: IdiomDefinition, mode: MatchingMode): string => {
  if (mode === 'example') {
    return item.example.split(item.idiom).join('＿＿＿＿');
  }
  return item.meaning;
};

export const MatchingGame: React.FC<MatchingGameProps> = ({
  stageId,
  stageTitle,
  stageRange,
  idioms,
  mode,
  equippedBird,
  equippedHat,
  playPassesAfterComplete,
  onComplete,
  onPlayNow,
  onBackToMenu
}) => {
  const [sessionSeed, setSessionSeed] = useState(0);

  // Build rounds of up to 5 pairs each
  const rounds = useMemo(() => {
    const shuffledAll = shuffleArray(idioms);
    const chunks: IdiomDefinition[][] = [];
    for (let i = 0; i < shuffledAll.length; i += PAIRS_PER_ROUND) {
      chunks.push(shuffledAll.slice(i, i + PAIRS_PER_ROUND));
    }
    return chunks.length > 0 ? chunks : [[]];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idioms, sessionSeed]);

  const [roundIndex, setRoundIndex] = useState(0);
  const currentRoundItems = rounds[roundIndex] || [];

  const leftItems = useMemo(
    () => shuffleArray(currentRoundItems),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roundIndex, sessionSeed, rounds]
  );

  const rightItems = useMemo(
    () => shuffleArray(currentRoundItems),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roundIndex, sessionSeed, rounds]
  );

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [matchedIdioms, setMatchedIdioms] = useState<string[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [highestStreak, setHighestStreak] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'correct' | 'wrong'; text: string } | null>(null);
  const [wrongPair, setWrongPair] = useState<{ left: string; right: string } | null>(null);
  const [isRoundCleared, setIsRoundCleared] = useState(false);
  const [finalResult, setFinalResult] = useState<MatchingResultPayload | null>(null);
  const [birdLaunchAnim, setBirdLaunchAnim] = useState(false);

  const completedRef = useRef(false);
  const wrongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
    };
  }, []);

  const totalPairs = idioms.length;

  const speakIdiom = (e: React.MouseEvent, text: string) => {
    e.stopPropagation();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-HK';
      u.rate = 0.9;
      window.speechSynthesis.speak(u);
    } else {
      sound.playCoin();
    }
  };

  const finishMatchingSession = (
    finalScore: number,
    finalMistakes: number,
    finalHighestStreak: number
  ) => {
    if (completedRef.current) return;
    completedRef.current = true;

    const totalAttempts = totalPairs + finalMistakes;
    const accuracy = totalAttempts > 0 ? totalPairs / totalAttempts : 1;

    let stars = 1;
    if (finalMistakes === 0) stars = 3;
    else if (accuracy >= 0.7) stars = 2;

    const coinsEarned = totalPairs * 8 + (stars === 3 ? 35 : stars === 2 ? 18 : 10);
    const gemsEarned = stars === 3 ? 3 : stars === 2 ? 2 : 1;
    const pearlsEarned = stars === 3 ? 1 : 0;
    const leavesEarned = stars * 4;

    const payload: MatchingResultPayload = {
      stageId,
      mode,
      score: finalScore,
      correctMatches: totalPairs,
      totalPairs,
      mistakes: finalMistakes,
      highestStreak: finalHighestStreak,
      stars,
      coinsEarned,
      gemsEarned,
      pearlsEarned,
      leavesEarned
    };

    setFinalResult(payload);
    onComplete(payload);
    sound.playFanfare();
    if (stars >= 2) {
      confetti({
        particleCount: stars === 3 ? 110 : 65,
        spread: 75,
        origin: { y: 0.6 }
      });
    }
  };

  const evaluatePair = (leftIdiom: string, rightIdiom: string) => {
    if (leftIdiom === rightIdiom) {
      // Match!
      sound.playCorrect();
      sound.playPigHit();
      setBirdLaunchAnim(true);
      setTimeout(() => setBirdLaunchAnim(false), 450);

      const newStreak = streak + 1;
      const nextHighest = Math.max(highestStreak, newStreak);
      const pts = 10 + (newStreak >= 2 ? 5 : 0);
      const nextScore = score + pts;
      const nextMatched = [...matchedIdioms, leftIdiom];
      const nextTotalMatched = totalMatched + 1;

      setStreak(newStreak);
      setHighestStreak(nextHighest);
      setScore(nextScore);
      setMatchedIdioms(nextMatched);
      setTotalMatched(nextTotalMatched);
      setSelectedLeft(null);
      setSelectedRight(null);
      setWrongPair(null);
      setFeedback({
        type: 'correct',
        text: `配對成功！+${pts} 分${newStreak >= 2 ? `（連對 x${newStreak}）` : ''}`
      });

      if (nextMatched.length >= currentRoundItems.length) {
        if (roundIndex + 1 < rounds.length) {
          setIsRoundCleared(true);
        } else {
          setTimeout(() => {
            finishMatchingSession(nextScore, mistakes, nextHighest);
          }, 550);
        }
      }
    } else {
      // Mismatch
      sound.playWrong();
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      setStreak(0);
      setWrongPair({ left: leftIdiom, right: rightIdiom });
      setFeedback({
        type: 'wrong',
        text: '配對錯誤，再想一想喔！'
      });

      if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = setTimeout(() => {
        setSelectedLeft(null);
        setSelectedRight(null);
        setWrongPair(null);
      }, 550);
    }
  };

  const handleSelectLeft = (idiom: string) => {
    if (matchedIdioms.includes(idiom) || wrongPair || isRoundCleared) return;
    sound.playCoin();
    if (selectedLeft === idiom) {
      setSelectedLeft(null);
      return;
    }
    setSelectedLeft(idiom);
    if (selectedRight) {
      evaluatePair(idiom, selectedRight);
    }
  };

  const handleSelectRight = (idiom: string) => {
    if (matchedIdioms.includes(idiom) || wrongPair || isRoundCleared) return;
    sound.playCoin();
    if (selectedRight === idiom) {
      setSelectedRight(null);
      return;
    }
    setSelectedRight(idiom);
    if (selectedLeft) {
      evaluatePair(selectedLeft, idiom);
    }
  };

  const handleNextRound = () => {
    sound.playPowerUp();
    setMatchedIdioms([]);
    setSelectedLeft(null);
    setSelectedRight(null);
    setWrongPair(null);
    setFeedback(null);
    setIsRoundCleared(false);
    setRoundIndex(prev => prev + 1);
  };

  const handleRestart = () => {
    sound.playPowerUp();
    completedRef.current = false;
    setSessionSeed(prev => prev + 1);
    setRoundIndex(0);
    setSelectedLeft(null);
    setSelectedRight(null);
    setMatchedIdioms([]);
    setTotalMatched(0);
    setMistakes(0);
    setScore(0);
    setStreak(0);
    setHighestStreak(0);
    setFeedback(null);
    setWrongPair(null);
    setIsRoundCleared(false);
    setFinalResult(null);
  };

  // ================= RESULT SCREEN =================
  if (finalResult) {
    const accuracyPct = Math.round(
      (finalResult.totalPairs / Math.max(1, finalResult.totalPairs + finalResult.mistakes)) * 100
    );

    return (
      <div className="w-full max-w-3xl flex flex-col items-center py-4 animate-in fade-in duration-300">
        <div className="wood-panel w-full rounded-3xl p-6 sm:p-8 bg-opacity-95 border-4 border-amber-900 shadow-2xl text-center flex flex-col items-center">
          <div className="px-4 py-1 rounded-full bg-cyan-900/90 border border-cyan-400 text-cyan-200 font-black text-xs sm:text-sm mb-2">
            {mode === 'meaning' ? '成語 × 解釋配對' : '成語 × 例句配對'} • {stageTitle}
          </div>
          <h2 className="angry-font text-3xl sm:text-5xl text-white drop-shadow mb-3">
            配對挑戰完成！
          </h2>

          <div className="flex justify-center gap-3 my-3">
            {[1, 2, 3].map(s => (
              <div
                key={s}
                className={`pop-in ${s <= finalResult.stars ? '' : 'opacity-30 grayscale'}`}
                style={{ animationDelay: `${s * 0.12}s` }}
              >
                <Star className="w-14 h-14 sm:w-16 sm:h-16 fill-yellow-400 text-yellow-600 drop-shadow-lg" />
              </div>
            ))}
          </div>

          <p className="text-2xl sm:text-3xl font-black text-amber-950 mt-1">
            完成配對：{finalResult.totalPairs} 組（錯誤 {finalResult.mistakes} 次）
          </p>
          <p className="text-base font-bold text-stone-800 mt-1 font-mono">
            總獲得積分：{finalResult.score} 分 • 配對準確率：{accuracyPct}%
          </p>

          {/* Rewards */}
          <div className="flex flex-wrap justify-center gap-4 sm:gap-6 mt-4 p-3 bg-amber-950/75 rounded-2xl border border-amber-800 text-white">
            <div className="flex items-center gap-2">
              <svg viewBox="0 0 100 100" className="w-7 h-7"><use href="#icon-coin" /></svg>
              <span className="font-black text-yellow-300 font-mono text-lg">+{finalResult.coinsEarned}</span>
            </div>
            {finalResult.gemsEarned > 0 && (
              <div className="flex items-center gap-2">
                <svg viewBox="0 0 100 100" className="w-7 h-7"><use href="#icon-gem" /></svg>
                <span className="font-black text-cyan-300 font-mono text-lg">+{finalResult.gemsEarned}</span>
              </div>
            )}
            {finalResult.pearlsEarned > 0 && (
              <div className="flex items-center gap-2">
                <svg viewBox="0 0 100 100" className="w-7 h-7"><use href="#icon-pearl" /></svg>
                <span className="font-black text-pink-300 font-mono text-lg">+{finalResult.pearlsEarned}</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <svg viewBox="0 0 100 100" className="w-7 h-7"><use href="#icon-leaf" /></svg>
              <span className="font-black text-emerald-300 font-mono text-lg">+{finalResult.leavesEarned}</span>
            </div>
          </div>

          {/* Unlocked Play Pass Banner */}
          <div className="w-full mt-5 p-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-green-600 to-teal-600 border-2 border-yellow-300 text-white shadow-xl flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-left">
              <div className="w-11 h-11 rounded-xl bg-yellow-300 flex items-center justify-center shrink-0">
                <Gamepad2 className="w-6 h-6 text-stone-950" />
              </div>
              <div>
                <div className="font-black text-base sm:text-lg text-yellow-200">
                  🎉 已獲得 +1 張彈弓遊玩券！
                </div>
                <div className="text-xs sm:text-sm text-emerald-50 font-bold">
                  目前擁有 {playPassesAfterComplete} 次遊玩機會，可以開始玩憤怒鳥啦！
                </div>
              </div>
            </div>
            <button
              onClick={onPlayNow}
              className="btn-game px-5 py-2.5 rounded-full text-stone-950 font-black text-sm sm:text-base flex items-center gap-1.5 cursor-pointer shadow-lg shrink-0"
              style={{ background: 'linear-gradient(to bottom, #fde047, #f59e0b)', borderColor: '#78350f' }}
            >
              <Play className="w-4 h-4 fill-stone-950" />
              <span>立即開始遊玩</span>
            </button>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap justify-center gap-3 mt-6">
            <button
              onClick={handleRestart}
              className="btn-game px-6 py-2.5 rounded-full text-white font-black text-sm flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <RotateCcw className="w-4 h-4" /> 再配對一次
            </button>
            <button
              onClick={onBackToMenu}
              className="px-6 py-2.5 rounded-full bg-stone-800 hover:bg-stone-700 text-stone-200 font-black text-sm cursor-pointer border border-stone-600 shadow-md"
            >
              返回練習選單
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ================= ACTIVE MATCHING GAME =================
  return (
    <div className="w-full max-w-5xl flex flex-col items-center animate-in fade-in duration-300">
      {/* Top Bar */}
      <div className="w-full flex items-center justify-between gap-3 mb-3">
        <button
          onClick={onBackToMenu}
          className="px-3 sm:px-4 py-2 rounded-xl bg-stone-900/85 hover:bg-stone-800 text-white font-bold text-xs sm:text-sm flex items-center gap-1 border border-stone-600 cursor-pointer active:scale-95 shrink-0"
        >
          <ChevronLeft className="w-4 h-4" /> 放棄離開
        </button>

        {/* Progress Bar */}
        <div className="flex-1 max-w-md bg-stone-900/90 p-2 rounded-2xl border-2 border-stone-700 shadow-lg">
          <div className="flex items-center justify-between text-xs font-black text-amber-200 mb-1 px-1">
            <span className="flex items-center gap-1">
              <Puzzle className="w-3.5 h-3.5 text-cyan-300" />
              第 {roundIndex + 1} / {rounds.length} 回合
            </span>
            <span>
              已配對 {totalMatched} / {totalPairs} 組
            </span>
          </div>
          <div className="w-full bg-stone-950 rounded-full h-3 border border-stone-700 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-500 transition-all duration-300"
              style={{ width: `${(totalMatched / Math.max(1, totalPairs)) * 100}%` }}
            />
          </div>
        </div>

        {/* Live Score */}
        <div className="px-3 py-1.5 rounded-xl bg-amber-950/90 border-2 border-amber-500 text-yellow-300 font-black text-xs sm:text-sm font-mono shrink-0">
          得分: {score}
        </div>
      </div>

      {/* Compact Animated Header Strip */}
      <div className="w-full wood-panel rounded-2xl px-4 sm:px-6 py-3 mb-4 border-4 border-amber-900 flex items-center justify-between gap-3 shadow-xl">
        <div className="flex items-center gap-3">
          <div
            className={`w-12 h-12 sm:w-14 sm:h-14 shrink-0 transition-transform duration-300 ${
              birdLaunchAnim ? 'scale-125 -rotate-12 -translate-y-1' : ''
            }`}
          >
            <BirdAvatar birdId={equippedBird} hatId={equippedHat} className="w-full h-full drop-shadow-lg" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="angry-font text-lg sm:text-2xl text-amber-950">
                {mode === 'meaning' ? '🧩 成語 × 解釋配對' : '🧩 成語 × 例句配對'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-900 text-yellow-300 text-xs font-bold font-mono">
                {stageRange}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-bold text-stone-800">
              {mode === 'meaning'
                ? '點選左邊的「成語」，再點選右邊對應的「意思解釋」完成配對！'
                : '點選左邊的「成語」，再點選右邊最適合填入空格的「例句」完成配對！'}
            </p>
          </div>
        </div>

        {streak >= 2 && (
          <div className="hidden sm:flex items-center gap-1 px-3 py-1 rounded-full bg-gradient-to-r from-orange-500 to-red-600 text-white font-black text-xs border-2 border-yellow-300 shadow animate-bounce shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
            <span>連對 x{streak}</span>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      <div className="w-full min-h-[42px] mb-3 flex items-center justify-center">
        {feedback && (
          <div
            className={`px-5 py-2 rounded-full font-black text-sm sm:text-base flex items-center gap-2 shadow-lg border-2 animate-in fade-in duration-150 ${
              feedback.type === 'correct'
                ? 'bg-green-600 border-green-300 text-white'
                : 'bg-red-600 border-red-300 text-white'
            }`}
          >
            {feedback.type === 'correct' ? (
              <CheckCircle2 className="w-5 h-5 text-yellow-200" />
            ) : (
              <XCircle className="w-5 h-5 text-yellow-200" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* 2-Column Matching Board (Large fonts & generous touch targets for iPad Pro 13") */}
      <div className="w-full grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-stretch">
        {/* Left Column: Idioms */}
        <div className="md:col-span-5 flex flex-col gap-3">
          <div className="text-center font-black text-xs sm:text-sm text-amber-100 bg-stone-900/75 py-1.5 rounded-xl border border-amber-500/60">
            成語卡片（點擊選取）
          </div>
          {leftItems.map(item => {
            const isMatched = matchedIdioms.includes(item.idiom);
            const isSelected = selectedLeft === item.idiom;
            const isWrong = wrongPair?.left === item.idiom;

            return (
              <button
                key={`L-${item.idiom}`}
                onClick={() => handleSelectLeft(item.idiom)}
                disabled={isMatched}
                className={`relative rounded-2xl px-4 sm:px-5 py-4 sm:py-5 min-h-[72px] sm:min-h-[82px] border-4 font-black transition-all flex items-center justify-between gap-2 text-left cursor-pointer active:scale-[0.98] shadow-lg ${
                  isMatched
                    ? 'bg-green-100/90 border-green-600 text-green-900 opacity-75 cursor-default'
                    : isWrong
                    ? 'bg-red-200 border-red-600 text-red-950 scale-[0.98]'
                    : isSelected
                    ? 'bg-yellow-300 border-amber-700 text-stone-950 ring-4 ring-yellow-200/80 scale-[1.02]'
                    : 'bg-white/95 hover:bg-amber-50 border-amber-800/70 text-stone-900'
                }`}
              >
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="angry-font text-2xl sm:text-3xl tracking-wider">
                    {item.idiom}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isMatched ? (
                    <CheckCircle2 className="w-6 h-6 text-green-600" />
                  ) : (
                    <span
                      onClick={e => speakIdiom(e, item.idiom)}
                      className="p-2 rounded-xl bg-cyan-100 hover:bg-cyan-200 text-cyan-800 border border-cyan-400 cursor-pointer"
                      title="朗讀成語"
                    >
                      <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Column: Meanings or Blanked Example Sentences */}
        <div className="md:col-span-7 flex flex-col gap-3">
          <div className="text-center font-black text-xs sm:text-sm text-cyan-100 bg-stone-900/75 py-1.5 rounded-xl border border-cyan-400/60">
            {mode === 'meaning' ? '解釋說明（點擊配對）' : '例句填充（點擊配對）'}
          </div>
          {rightItems.map(item => {
            const isMatched = matchedIdioms.includes(item.idiom);
            const isSelected = selectedRight === item.idiom;
            const isWrong = wrongPair?.right === item.idiom;
            const prompt = getPromptText(item, mode);

            return (
              <button
                key={`R-${item.idiom}`}
                onClick={() => handleSelectRight(item.idiom)}
                disabled={isMatched}
                className={`rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 min-h-[72px] sm:min-h-[82px] border-4 font-bold transition-all flex items-center justify-between gap-3 text-left cursor-pointer active:scale-[0.99] shadow-lg ${
                  isMatched
                    ? 'bg-green-100/90 border-green-600 text-green-900 opacity-75 cursor-default'
                    : isWrong
                    ? 'bg-red-200 border-red-600 text-red-950 scale-[0.98]'
                    : isSelected
                    ? 'bg-yellow-300 border-amber-700 text-stone-950 ring-4 ring-yellow-200/80 scale-[1.01]'
                    : 'bg-amber-50/95 hover:bg-white border-cyan-700/70 text-stone-900'
                }`}
              >
                <span className="text-base sm:text-lg lg:text-xl leading-snug font-bold">
                  {prompt}
                </span>
                {isMatched && <CheckCircle2 className="w-6 h-6 text-green-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Round Cleared Prompt */}
      {isRoundCleared && roundIndex + 1 < rounds.length && (
        <div className="w-full mt-5 p-4 rounded-2xl bg-stone-900/90 border-2 border-yellow-400 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-3 animate-in fade-in duration-200">
          <div className="text-green-400 font-black text-lg sm:text-xl flex items-center gap-2">
            <CheckCircle2 className="w-7 h-7" />
            <span>本回合全部配對成功！繼續下一回合吧！</span>
          </div>
          <button
            onClick={handleNextRound}
            className="btn-game px-7 py-3 rounded-full text-white angry-font text-lg flex items-center gap-2 cursor-pointer"
            style={{ background: 'linear-gradient(to bottom, #10b981, #059669)', borderColor: '#065f46' }}
          >
            <span>下一回合 ({roundIndex + 2}/{rounds.length})</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
};
