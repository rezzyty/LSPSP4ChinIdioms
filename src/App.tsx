import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  UserProfile,
  ExerciseSet,
  Question,
  PowerUpInventory
} from './types';
import { EXERCISE_SETS, IDIOM_GLOSSARY } from './data/idiomData';
import { GAME_BACKGROUNDS } from './data/backgrounds';
import { BIRD_CHARACTERS } from './data/characters';
import {
  getStoredProfiles,
  saveProfiles,
  getActiveAccountId,
  setActiveAccountId,
  calculateLeaderboard
} from './utils/storage';
import { sound } from './utils/audio';

import { BirdSvgDefs, BirdAvatar } from './components/BirdSvg';
import { HeaderHUD } from './components/HeaderHUD';
import { ProfileModal } from './components/ProfileModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { IdiomBookModal } from './components/IdiomBookModal';
import { ShopModal } from './components/ShopModal';
import { Battlefield } from './components/Battlefield';
import { WeaponsBar } from './components/WeaponsBar';
import { AdminModal } from './components/AdminModal';
import { SecretRechargeModal } from './components/SecretRechargeModal';
import { SlingshotPlayMode, PlayRoundResult } from './components/SlingshotPlayMode';
import { MatchingGame, MatchingMode, MatchingResultPayload } from './components/MatchingGame';

import {
  Star,
  Trophy,
  Play,
  RotateCcw,
  ArrowRight,
  BookOpen,
  Sparkles,
  Zap,
  ShoppingBag,
  CheckCircle2,
  XCircle,
  HelpCircle,
  ChevronLeft,
  Lock,
  Gamepad2,
  Puzzle
} from 'lucide-react';

interface AnswerReviewItem {
  question: string;
  selected: string;
  correct: string;
  isCorrect: boolean;
}

export default function App() {
  // Profiles State
  const [profiles, setProfiles] = useState<Record<string, UserProfile>>(() => getStoredProfiles());
  const [activeId, setActiveId] = useState<string>(() => getActiveAccountId());
  const activeProfile = profiles[activeId] || profiles['melaine'];

  // Audio State
  const [isMuted, setIsMuted] = useState<boolean>(() => sound.isMuted());

  // Navigation Screens
  const [currentScreen, setCurrentScreen] = useState<'home' | 'exercise-select' | 'game' | 'result' | 'play' | 'matching'>('home');
  const [selectedStageId, setSelectedStageId] = useState<number>(1);
  const [selectedExerciseIndex, setSelectedExerciseIndex] = useState<number>(1);
  const [matchingMode, setMatchingMode] = useState<MatchingMode>('meaning');
  const [playLockMessage, setPlayLockMessage] = useState<string | null>(null);

  // Active Game State
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQIndex, setCurrentQIndex] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [userAnswers, setUserAnswers] = useState<AnswerReviewItem[]>([]);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isAnswerChecked, setIsAnswerChecked] = useState<boolean>(false);
  const [eliminatedOptions, setEliminatedOptions] = useState<string[]>([]);

  // Battlefield Animation State
  const [isLaunching, setIsLaunching] = useState<boolean>(false);
  const [isHit, setIsHit] = useState<boolean>(false);
  const [isFail, setIsFail] = useState<boolean>(false);

  // PowerUp Active Effects
  const [activeEffects, setActiveEffects] = useState<{
    speedWing?: boolean;
    goldenSling?: boolean;
    streakShield?: boolean;
    magnet?: boolean;
  }>({});

  // Modals
  const [showProfilesModal, setShowProfilesModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [showIdiomBookModal, setShowIdiomBookModal] = useState(false);
  const [showShopModal, setShowShopModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showSecretRechargeModal, setShowSecretRechargeModal] = useState(false);

  // Secret corner trigger (tap bottom-right corner 5 times)
  const [secretCornerClicks, setSecretCornerClicks] = useState(0);
  const secretTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSecretCornerClick = () => {
    setSecretCornerClicks(prev => {
      const next = prev + 1;
      if (next >= 5) {
        sound.playPowerUp();
        setShowSecretRechargeModal(true);
        return 0;
      }
      return next;
    });

    if (secretTimerRef.current) clearTimeout(secretTimerRef.current);
    secretTimerRef.current = setTimeout(() => {
      setSecretCornerClicks(0);
    }, 1500);
  };

  // Rewards won in this session
  const [sessionRewards, setSessionRewards] = useState<{
    coins: number;
    gems: number;
    pearls: number;
    leaves: number;
    unlockedBird?: string;
  }>({ coins: 0, gems: 0, pearls: 0, leaves: 0 });

  // Sync profiles to localStorage
  useEffect(() => {
    saveProfiles(profiles);
  }, [profiles]);

  // Handle Profile Switch
  const handleSelectProfile = (id: string) => {
    setActiveId(id);
    setActiveAccountId(id);
    setShowProfilesModal(false);
  };

  // Handle Profile Name Update
  const handleUpdateProfileName = (id: string, newName: string) => {
    setProfiles(prev => ({
      ...prev,
      [id]: {
        ...prev[id],
        name: newName
      }
    }));
  };

  // Update current active profile
  const updateCurrentProfile = (updated: UserProfile) => {
    setProfiles(prev => ({
      ...prev,
      [activeId]: updated
    }));
  };

  // Sound toggle
  const handleToggleMute = () => {
    const muted = sound.toggleMute();
    setIsMuted(muted);
  };

  // Start a Stage
  const handleStartStage = (stageId: number) => {
    sound.playCoin();
    setPlayLockMessage(null);
    setSelectedStageId(stageId);
    setCurrentScreen('exercise-select');
  };

  // Enter Slingshot Play Mode (only allowed if at least 1 play pass earned by completing 1 exercise)
  const handleEnterPlayMode = () => {
    const passes = activeProfile.playPasses || 0;
    if (passes <= 0) {
      sound.playWrong();
      setPlayLockMessage('請先完成至少 1 份成語練習，才能解鎖憤怒鳥彈弓遊玩模式！');
      return;
    }
    sound.playPowerUp();
    setPlayLockMessage(null);
    setProfiles(prev => {
      const current = prev[activeId] || prev.melaine;
      return {
        ...prev,
        [activeId]: {
          ...current,
          playPasses: Math.max(0, (current.playPasses || 0) - 1),
          lastPlayedAt: Date.now()
        }
      };
    });
    setCurrentScreen('play');
  };

  // Consume 1 pass when starting another round from inside Play Mode
  const handlePlayAnotherRound = () => {
    setProfiles(prev => {
      const current = prev[activeId] || prev.melaine;
      return {
        ...prev,
        [activeId]: {
          ...current,
          playPasses: Math.max(0, (current.playPasses || 0) - 1),
          lastPlayedAt: Date.now()
        }
      };
    });
  };

  // Award rewards from finishing a Play Mode round
  const handleFinishPlayRound = (result: PlayRoundResult) => {
    setProfiles(prev => {
      const current = prev[activeId] || prev.melaine;
      return {
        ...prev,
        [activeId]: {
          ...current,
          coins: current.coins + result.coinsEarned,
          gems: current.gems + result.gemsEarned,
          leaves: current.leaves + result.leavesEarned,
          lastPlayedAt: Date.now()
        }
      };
    });
  };

  // Start a Matching Exercise
  const handleStartMatching = (mode: MatchingMode) => {
    sound.playPowerUp();
    setMatchingMode(mode);
    setCurrentScreen('matching');
  };

  // Complete a Matching Exercise & Award Rewards + 1 Play Pass
  const handleCompleteMatching = (result: MatchingResultPayload) => {
    const stageKey = `stage${result.stageId}_match_${result.mode}`;
    setProfiles(prev => {
      const current = prev[activeId] || prev.melaine;
      const prevScore = current.stageScores[stageKey] || 0;
      const prevStars = current.stageStars[stageKey] || 0;
      return {
        ...prev,
        [activeId]: {
          ...current,
          coins: current.coins + result.coinsEarned,
          gems: current.gems + result.gemsEarned,
          pearls: current.pearls + result.pearlsEarned,
          leaves: current.leaves + result.leavesEarned,
          playPasses: (current.playPasses || 0) + 1,
          exercisesCompleted: (current.exercisesCompleted || 0) + 1,
          totalQuestionsAnswered: current.totalQuestionsAnswered + result.totalPairs + result.mistakes,
          totalCorrect: current.totalCorrect + result.correctMatches,
          highestStreak: Math.max(current.highestStreak, result.highestStreak),
          lastPlayedAt: Date.now(),
          stageScores: {
            ...current.stageScores,
            [stageKey]: Math.max(prevScore, result.score)
          },
          stageStars: {
            ...current.stageStars,
            [stageKey]: Math.max(prevStars, result.stars)
          }
        }
      };
    });
  };

  // Start an Exercise
  const handleStartExercise = (exerciseNum: number) => {
    sound.playPowerUp();
    setSelectedExerciseIndex(exerciseNum);

    const stage = EXERCISE_SETS.find(s => s.id === selectedStageId) || EXERCISE_SETS[0];
    const rawQuestions = stage.exercises[exerciseNum] || [];

    // Shuffle questions
    const shuffled = [...rawQuestions].sort(() => Math.random() - 0.5);

    setQuestions(shuffled);
    setCurrentQIndex(0);
    setScore(0);
    setStreak(0);
    setUserAnswers([]);
    setSelectedOption(null);
    setIsAnswerChecked(false);
    setEliminatedOptions([]);
    setIsLaunching(false);
    setIsHit(false);
    setIsFail(false);
    setActiveEffects({});

    setCurrentScreen('game');
  };

  // Use a PowerUp
  const handleUsePowerUp = (key: keyof PowerUpInventory) => {
    if (activeProfile.powerUps[key] <= 0 || isAnswerChecked) return;

    // Deduct 1 from inventory
    const updatedPowerUps = {
      ...activeProfile.powerUps,
      [key]: activeProfile.powerUps[key] - 1
    };
    updateCurrentProfile({
      ...activeProfile,
      powerUps: updatedPowerUps
    });

    if (key === 'speedWing') {
      setActiveEffects(prev => ({ ...prev, speedWing: true }));
    } else if (key === 'goldenSling') {
      setActiveEffects(prev => ({ ...prev, goldenSling: true }));
    } else if (key === 'streakShield') {
      setActiveEffects(prev => ({ ...prev, streakShield: true }));
    } else if (key === 'magnet') {
      setActiveEffects(prev => ({ ...prev, magnet: true }));
    } else if (key === 'laserAim') {
      // Eliminate 2 wrong answers
      const currentQ = questions[currentQIndex];
      if (currentQ) {
        const wrongOpts = currentQ.options.filter(o => o !== currentQ.a && !eliminatedOptions.includes(o));
        const toEliminate = wrongOpts.slice(0, 2);
        setEliminatedOptions(prev => [...prev, ...toEliminate]);
      }
    } else if (key === 'tntBomb') {
      // Trigger blast animation on pig
      sound.playPigHit();
      setIsHit(true);
      setTimeout(() => setIsHit(false), 800);
      // Give instant +10 bonus coins
      updateCurrentProfile({
        ...activeProfile,
        coins: activeProfile.coins + 10,
        powerUps: updatedPowerUps
      });
    }
  };

  // Check Answer
  const handleCheckAnswer = (option: string) => {
    if (isAnswerChecked || !questions[currentQIndex]) return;

    setSelectedOption(option);
    setIsAnswerChecked(true);

    const currentQ = questions[currentQIndex];
    const isCorrect = option === currentQ.a;

    // Launch Bird
    sound.playLaunch();
    setIsLaunching(true);

    setTimeout(() => {
      if (isCorrect) {
        sound.playCorrect();
        sound.playPigHit();
        setIsHit(true);

        const newStreak = streak + 1;
        setStreak(newStreak);

        // Score multiplier if Golden Slingshot or Speed Wing active
        const scoreInc = (activeEffects.goldenSling ? 2 : 1) * 10;
        setScore(prev => prev + scoreInc);

        // In-game bonus rewards
        let bonusCoins = 10 + (newStreak > 1 ? 5 : 0);
        if (activeEffects.speedWing) bonusCoins *= 2;
        if (activeEffects.magnet) bonusCoins += 10;

        let bonusGems = 0;
        let bonusPearls = 0;
        let bonusLeaves = 1;

        if (newStreak >= 3 && Math.random() > 0.4) bonusGems += 1;
        if (newStreak >= 5 && Math.random() > 0.6) bonusPearls += 1;
        if (activeEffects.magnet && Math.random() > 0.5) bonusLeaves += 2;

        updateCurrentProfile({
          ...activeProfile,
          coins: activeProfile.coins + bonusCoins,
          gems: activeProfile.gems + bonusGems,
          pearls: activeProfile.pearls + bonusPearls,
          leaves: activeProfile.leaves + bonusLeaves,
          totalCorrect: activeProfile.totalCorrect + 1,
          totalQuestionsAnswered: activeProfile.totalQuestionsAnswered + 1,
          highestStreak: Math.max(activeProfile.highestStreak, newStreak)
        });
      } else {
        sound.playWrong();
        setIsFail(true);

        // Check if shield was active
        if (activeEffects.streakShield) {
          // Shield saved the streak!
          sound.playPowerUp();
          setActiveEffects(prev => ({ ...prev, streakShield: false }));
        } else {
          setStreak(0);
        }

        // Small consolation coins
        updateCurrentProfile({
          ...activeProfile,
          coins: activeProfile.coins + 2,
          totalQuestionsAnswered: activeProfile.totalQuestionsAnswered + 1
        });
      }

      // Record for question review
      setUserAnswers(prev => [
        ...prev,
        {
          question: currentQ.q,
          selected: option,
          correct: currentQ.a,
          isCorrect
        }
      ]);
    }, 450);
  };

  // Next Question or End Game
  const handleNextQuestion = () => {
    sound.playCoin();
    setIsLaunching(false);
    setIsHit(false);
    setIsFail(false);
    setSelectedOption(null);
    setIsAnswerChecked(false);
    setEliminatedOptions([]);

    if (currentQIndex + 1 < questions.length) {
      setCurrentQIndex(prev => prev + 1);
    } else {
      finishExercise();
    }
  };

  // Finish Exercise & Compute Rewards
  const finishExercise = () => {
    const totalQ = questions.length;
    // Avoid double-counting the last question when userAnswers already recorded it
    const alreadyRecordedLast = userAnswers.length >= totalQ;
    const correctCount =
      userAnswers.filter(a => a.isCorrect).length +
      (!alreadyRecordedLast && selectedOption === questions[currentQIndex]?.a ? 1 : 0);
    const pct = totalQ > 0 ? correctCount / totalQ : 0;

    let earnedStars = 1;
    if (pct === 1) earnedStars = 3;
    else if (pct >= 0.7) earnedStars = 2;

    if (earnedStars === 3) {
      sound.playFanfare();
      confetti({
        particleCount: 100,
        spread: 80,
        origin: { y: 0.6 }
      });
    } else {
      sound.playFanfare();
    }

    // Save high score and stars to profile
    const stageKey = `stage${selectedStageId}_ex${selectedExerciseIndex}`;
    const previousScore = activeProfile.stageScores[stageKey] || 0;
    const previousStars = activeProfile.stageStars[stageKey] || 0;

    const coinsEarned = correctCount * 8 + (earnedStars === 3 ? 30 : 10);
    const gemsEarned = earnedStars >= 2 ? 3 : 1;
    const pearlsEarned = earnedStars === 3 ? 1 : 0;
    const leavesEarned = earnedStars * 4;

    // Check for random bird unlock if performance is high (>= 70%)
    let newlyUnlockedBird: string | undefined;
    const lockedBirds = BIRD_CHARACTERS.map(b => b.id).filter(id => !activeProfile.unlockedBirds.includes(id));
    if (pct >= 0.7 && lockedBirds.length > 0 && Math.random() > 0.4) {
      newlyUnlockedBird = lockedBirds[Math.floor(Math.random() * lockedBirds.length)];
    }

    setSessionRewards({
      coins: coinsEarned,
      gems: gemsEarned,
      pearls: pearlsEarned,
      leaves: leavesEarned,
      unlockedBird: newlyUnlockedBird
    });

    const updatedUnlockedBirds = newlyUnlockedBird
      ? [...activeProfile.unlockedBirds, newlyUnlockedBird]
      : activeProfile.unlockedBirds;

    // Unlock +1 Play Mode pass upon completing 1 full exercise!
    updateCurrentProfile({
      ...activeProfile,
      coins: activeProfile.coins + coinsEarned,
      gems: activeProfile.gems + gemsEarned,
      pearls: activeProfile.pearls + pearlsEarned,
      leaves: activeProfile.leaves + leavesEarned,
      unlockedBirds: updatedUnlockedBirds,
      playPasses: (activeProfile.playPasses || 0) + 1,
      exercisesCompleted: (activeProfile.exercisesCompleted || 0) + 1,
      lastPlayedAt: Date.now(),
      stageScores: {
        ...activeProfile.stageScores,
        [stageKey]: Math.max(previousScore, score)
      },
      stageStars: {
        ...activeProfile.stageStars,
        [stageKey]: Math.max(previousStars, earnedStars)
      }
    });

    setCurrentScreen('result');
  };

  const currentStage = EXERCISE_SETS.find(s => s.id === selectedStageId) || EXERCISE_SETS[0];
  const activeBackgroundConfig = GAME_BACKGROUNDS.find(b => b.id === activeProfile.activeBackground) || GAME_BACKGROUNDS[0];
  const leaderboardEntries = calculateLeaderboard(profiles, activeId);

  return (
    <div className={`min-h-screen flex flex-col font-sans transition-colors duration-500 bg-gradient-to-b ${activeBackgroundConfig.skyGradient}`}>
      {/* SVG Asset Definitions */}
      <BirdSvgDefs />

      {/* Top Header HUD */}
      <HeaderHUD
        profile={activeProfile}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        onOpenProfiles={() => setShowProfilesModal(true)}
        onOpenLeaderboard={() => setShowLeaderboardModal(true)}
        onOpenIdiomBook={() => setShowIdiomBookModal(true)}
        onOpenShop={() => setShowShopModal(true)}
        onOpenPowerUps={() => setShowShopModal(true)}
        onOpenAdmin={() => setShowAdminModal(true)}
        onOpenSecretRecharge={() => setShowSecretRechargeModal(true)}
        onHomeClick={() => setCurrentScreen('home')}
        showBackToHome={currentScreen !== 'home'}
      />

      {/* Main Content Areas */}
      <main className="flex-grow flex flex-col items-center justify-center p-3 sm:p-6 max-w-6xl w-full mx-auto">
        {/* ================= 1. HOME SCREEN ================= */}
        {currentScreen === 'home' && (
          <div className="w-full flex flex-col items-center justify-center py-4 sm:py-8 animate-in fade-in duration-300">
            {/* Title Section with floating birds */}
            <div className="relative w-full max-w-2xl flex flex-col items-center justify-center mb-8 text-center">
              {/* Floating Bird 1 (Red) */}
              <div className="absolute -left-2 sm:left-4 -top-6 w-16 h-16 sm:w-24 sm:h-24 floating drop-shadow-2xl">
                <BirdAvatar birdId="bird-red" hatId={activeProfile.equippedHat} className="w-full h-full" />
              </div>
              {/* Floating Bird 2 (Chuck) */}
              <div className="absolute -right-2 sm:right-4 -top-8 w-14 h-14 sm:w-20 sm:h-20 floating drop-shadow-2xl" style={{ animationDelay: '1s' }}>
                <BirdAvatar birdId="bird-yellow" className="w-full h-full" />
              </div>
              {/* Floating Bird 3 (Bomb) */}
              <div className="hidden sm:block absolute left-1/4 -bottom-10 w-16 h-16 floating drop-shadow-2xl" style={{ animationDelay: '2s' }}>
                <BirdAvatar birdId="bird-black" className="w-full h-full" />
              </div>

              {/* Title Text */}
              <h1 className="angry-font text-4xl sm:text-6xl lg:text-7xl text-white drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)] leading-tight">
                成語保衛戰
              </h1>
              <div className="inline-block mt-2 px-6 py-1.5 rounded-full bg-gradient-to-r from-yellow-400 via-amber-400 to-yellow-500 border-2 border-amber-800 shadow-xl">
                <span className="angry-font text-xl sm:text-3xl text-stone-950 tracking-wider">
                  🎯 憤怒鳥大挑戰 🎯
                </span>
              </div>
              <p className="mt-3 text-xs sm:text-base font-bold text-amber-100 bg-stone-900/60 px-4 py-1 rounded-full border border-amber-600/60 backdrop-blur-sm">
                專為香港小學四年級（喇沙精選成語）設計 • 完成 1 份練習即可解鎖遊玩模式
              </p>
            </div>

            {/* Play Mode Gate Card */}
            <div className="w-full max-w-3xl mb-6">
              {(activeProfile.playPasses || 0) > 0 ? (
                <button
                  onClick={handleEnterPlayMode}
                  className="w-full rounded-3xl p-4 sm:p-5 bg-gradient-to-r from-emerald-600 via-green-500 to-teal-600 border-4 border-yellow-300 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-4 hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-yellow-300 flex items-center justify-center shadow-inner border-2 border-amber-700 shrink-0">
                      <Gamepad2 className="w-8 h-8 sm:w-9 sm:h-9 text-stone-950" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="angry-font text-xl sm:text-2xl text-white drop-shadow">
                          憤怒鳥彈弓遊玩模式
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full bg-yellow-300 text-stone-950 font-black text-xs shadow">
                          已解鎖 {activeProfile.playPasses} 次
                        </span>
                      </div>
                      <p className="text-emerald-50 text-xs sm:text-sm font-bold mt-0.5">
                        你已完成練習並獲得遊玩券！拉動彈弓轟垮綠豬要塞贏取金幣與寶石！
                      </p>
                    </div>
                  </div>
                  <div className="px-5 py-2.5 rounded-2xl bg-yellow-400 hover:bg-yellow-300 text-stone-950 font-black text-sm sm:text-base shadow-lg flex items-center gap-1.5 shrink-0 border-2 border-amber-800">
                    <Play className="w-5 h-5 fill-stone-950" />
                    <span>立即遊玩</span>
                  </div>
                </button>
              ) : (
                <div className="w-full rounded-3xl p-4 sm:p-5 bg-stone-900/80 border-4 border-stone-600 shadow-2xl flex flex-col gap-3">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4">
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-stone-800 flex items-center justify-center border-2 border-stone-500 shrink-0">
                        <Lock className="w-7 h-7 sm:w-8 sm:h-8 text-amber-400" />
                      </div>
                      <div className="text-center sm:text-left">
                        <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                          <h3 className="angry-font text-xl sm:text-2xl text-stone-200">
                            憤怒鳥彈弓遊玩模式
                          </h3>
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-900/90 text-amber-200 border border-amber-600 font-black text-xs">
                            已鎖定
                          </span>
                        </div>
                        <p className="text-stone-300 text-xs sm:text-sm font-bold mt-0.5">
                          請先完成 <span className="text-yellow-300">1 份成語練習</span> 即可解鎖 1 次彈弓遊戲！（目前已完成 {activeProfile.exercisesCompleted || 0} 份）
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleEnterPlayMode}
                      className="px-5 py-2.5 rounded-2xl bg-stone-700 hover:bg-stone-600 text-stone-200 font-black text-xs sm:text-sm border-2 border-stone-500 flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Lock className="w-4 h-4 text-amber-300" />
                      <span>尚未解鎖</span>
                    </button>
                  </div>
                  {playLockMessage && (
                    <div className="px-4 py-2 rounded-xl bg-amber-950/90 border border-amber-500 text-amber-200 text-xs sm:text-sm font-black text-center">
                      {playLockMessage}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Stage Selector Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 w-full max-w-3xl mb-8">
              {EXERCISE_SETS.map((stage, idx) => {
                // Calculate stars earned in this stage
                const stageStars = Object.entries(activeProfile.stageStars)
                  .filter(([k]) => k.startsWith(`stage${stage.id}_`))
                  .reduce((acc, [, val]) => acc + val, 0);

                const isLastOdd = EXERCISE_SETS.length % 2 === 1 && idx === EXERCISE_SETS.length - 1;

                return (
                  <button
                    key={stage.id}
                    onClick={() => handleStartStage(stage.id)}
                    className={`group relative wood-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between hover:scale-[1.02] active:scale-95 transition-all text-left shadow-2xl cursor-pointer border-4 border-amber-900 ${
                      isLastOdd ? 'sm:col-span-2' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="angry-font text-2xl sm:text-3xl text-yellow-300 drop-shadow">
                          {stage.title}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-amber-950/80 border border-amber-600 text-yellow-300 font-mono text-xs font-black">
                          {stage.range}
                        </span>
                      </div>

                      <p className="text-stone-800 font-black text-sm mb-3">
                        {stage.subtitle}（8 份填充 + 2 份配對）
                      </p>

                      {/* Sample idioms pills */}
                      <div className="flex flex-wrap gap-1.5 mb-4">
                        {stage.idioms.slice(0, 4).map(idm => (
                          <span
                            key={idm}
                            className="text-[11px] font-bold bg-white/80 text-stone-900 px-2 py-0.5 rounded shadow-sm"
                          >
                            {idm}
                          </span>
                        ))}
                        <span className="text-[11px] font-bold bg-amber-200/90 text-stone-900 px-2 py-0.5 rounded">
                          +{stage.idioms.length - 4} 成語
                        </span>
                      </div>
                    </div>

                    {/* Bottom Stars & Action */}
                    <div className="flex items-center justify-between pt-3 border-t-2 border-amber-800/40">
                      <div className="flex items-center gap-1 text-yellow-800 font-bold text-xs sm:text-sm">
                        <Star className="w-4 h-4 fill-yellow-500 text-yellow-600" />
                        <span>已獲 {stageStars} / 30 星</span>
                      </div>

                      <div className="px-4 py-2 rounded-xl bg-gradient-to-b from-green-500 to-green-700 text-white font-black text-xs sm:text-sm shadow-md flex items-center gap-1 group-hover:from-green-400">
                        <span>選擇練習</span>
                        <ArrowRight className="w-4 h-4" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quick Actions Footer Buttons */}
            <div className="flex flex-wrap justify-center gap-3 sm:gap-4 w-full max-w-3xl">
              <button
                onClick={() => {
                  sound.playCoin();
                  setShowIdiomBookModal(true);
                }}
                className="btn-game px-5 sm:px-7 py-3 rounded-2xl text-white angry-font text-base sm:text-lg flex items-center gap-2 shadow-xl cursor-pointer"
                style={{ background: 'linear-gradient(to bottom, #0284c7, #0369a1)', borderColor: '#075985' }}
              >
                <BookOpen className="w-5 h-5 text-cyan-200" />
                成語溫習手冊
              </button>

              <button
                onClick={() => {
                  sound.playCoin();
                  setShowShopModal(true);
                }}
                className="btn-game px-5 sm:px-7 py-3 rounded-2xl text-white angry-font text-base sm:text-lg flex items-center gap-2 shadow-xl cursor-pointer"
                style={{ background: 'linear-gradient(to bottom, #9333ea, #7e22ce)', borderColor: '#581c87' }}
              >
                <ShoppingBag className="w-5 h-5 text-yellow-300" />
                夥伴與背景商店
              </button>

              <button
                onClick={() => {
                  sound.playCoin();
                  setShowLeaderboardModal(true);
                }}
                className="btn-game px-5 sm:px-7 py-3 rounded-2xl text-white angry-font text-base sm:text-lg flex items-center gap-2 shadow-xl cursor-pointer"
                style={{ background: 'linear-gradient(to bottom, #eab308, #ca8a04)', borderColor: '#854d0e', color: '#1c1917' }}
              >
                <Trophy className="w-5 h-5 text-stone-950" />
                全港風雲榜
              </button>
            </div>
          </div>
        )}

        {/* ================= 2. EXERCISE SELECT SCREEN ================= */}
        {currentScreen === 'exercise-select' && (
          <div className="w-full flex flex-col items-center max-w-4xl animate-in fade-in duration-300">
            {/* Top Stage Bar */}
            <div className="flex items-center justify-between w-full mb-4">
              <button
                onClick={() => setCurrentScreen('home')}
                className="px-3 sm:px-4 py-2 rounded-xl bg-stone-900/80 hover:bg-stone-800 text-stone-200 font-black text-sm flex items-center gap-1 border-2 border-stone-700 cursor-pointer active:scale-95"
              >
                <ChevronLeft className="w-5 h-5" /> 返回關卡
              </button>

              <h2 className="angry-font text-2xl sm:text-4xl text-white drop-shadow text-center">
                {currentStage.title} - {currentStage.range}
              </h2>

              <button
                onClick={() => setShowIdiomBookModal(true)}
                className="px-3 py-2 rounded-xl bg-cyan-700/80 hover:bg-cyan-600 text-white font-bold text-xs sm:text-sm flex items-center gap-1 border border-cyan-400 cursor-pointer active:scale-95"
              >
                <BookOpen className="w-4 h-4" /> 溫習字表
              </button>
            </div>

            {/* Idioms List Banner */}
            <div className="wood-panel bg-yellow-100/95 px-4 sm:px-6 py-3 rounded-2xl mb-6 text-stone-900 font-bold text-center w-full flex flex-wrap justify-center gap-2 shadow-lg border-4 border-amber-900">
              <span className="text-xs sm:text-sm font-black text-amber-950 mr-1 flex items-center">
                【本關考核成語】：
              </span>
              {currentStage.idioms.map(idm => (
                <span
                  key={idm}
                  onClick={() => setShowIdiomBookModal(true)}
                  className="bg-white/90 hover:bg-white px-2.5 py-1 rounded-lg border border-amber-800/40 text-xs sm:text-sm font-black text-stone-900 shadow-sm cursor-pointer hover:text-amber-800 transition-colors"
                  title="點擊查看解釋與例句"
                >
                  {idm}
                </span>
              ))}
            </div>

            {/* 8 Fill-in Exercises Grid */}
            <div className="wood-panel w-full rounded-3xl p-5 sm:p-7 bg-opacity-95 shadow-2xl border-4 border-amber-900 mb-5">
              <p className="text-center text-amber-950 font-black text-sm sm:text-base mb-5">
                📝 填充練習（每份 {currentStage.exercises[1]?.length || 10} 題，完成 1 份即可獲得 1 張彈弓遊玩券）：
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                {[1, 2, 3, 4, 5, 6, 7, 8].map(num => {
                  const stageKey = `stage${currentStage.id}_ex${num}`;
                  const stars = activeProfile.stageStars[stageKey] || 0;
                  const highScore = activeProfile.stageScores[stageKey] || 0;
                  const questionCount = currentStage.exercises[num]?.length || 10;

                  return (
                    <button
                      key={num}
                      onClick={() => handleStartExercise(num)}
                      className="btn-game wood-panel rounded-2xl p-4 flex flex-col items-center justify-between gap-2 h-28 sm:h-32 transition-all hover:scale-[1.03] active:scale-95 cursor-pointer border-4 border-amber-900"
                    >
                      <div className="flex flex-col items-center">
                        <span className="angry-font text-white text-lg sm:text-xl">
                          練習 {['一', '二', '三', '四', '五', '六', '七', '八'][num - 1]}
                        </span>
                        <span className="text-amber-100 text-[11px] font-bold">
                          {questionCount} 道精選題
                        </span>
                      </div>

                      {/* Stars & High Score */}
                      <div className="flex flex-col items-center">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3].map(s => (
                            <Star
                              key={s}
                              className={`w-4 h-4 ${
                                s <= stars ? 'fill-yellow-400 text-yellow-500' : 'text-stone-400/60'
                              }`}
                            />
                          ))}
                        </div>
                        {highScore > 0 && (
                          <span className="text-[10px] text-yellow-200 font-mono font-bold mt-0.5">
                            最高 {highScore} 分
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Matching Exercises Section */}
            <div className="wood-panel w-full rounded-3xl p-5 sm:p-7 bg-opacity-95 shadow-2xl border-4 border-cyan-900">
              <p className="text-center text-amber-950 font-black text-sm sm:text-base mb-4 flex items-center justify-center gap-2">
                <Puzzle className="w-5 h-5 text-cyan-800" />
                <span>配對練習（共 {(IDIOM_GLOSSARY[currentStage.id] || []).length} 組配對，完成亦可獲得 1 張彈弓遊玩券！）：</span>
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(
                  [
                    {
                      mode: 'meaning' as MatchingMode,
                      title: '配對練習 A：成語 × 解釋',
                      desc: '將成語與正確的意思解釋配對，打穩詞義基礎。',
                      gradient: 'linear-gradient(to bottom, #0284c7, #0369a1)',
                      border: '#0c4a6e'
                    },
                    {
                      mode: 'example' as MatchingMode,
                      title: '配對練習 B：成語 × 例句',
                      desc: '將成語配對至最適合填入空格的句子，提升應試能力。',
                      gradient: 'linear-gradient(to bottom, #0d9488, #0f766e)',
                      border: '#134e4a'
                    }
                  ]
                ).map(item => {
                  const stageKey = `stage${currentStage.id}_match_${item.mode}`;
                  const stars = activeProfile.stageStars[stageKey] || 0;
                  const highScore = activeProfile.stageScores[stageKey] || 0;
                  const pairCount = (IDIOM_GLOSSARY[currentStage.id] || []).length;

                  return (
                    <button
                      key={item.mode}
                      onClick={() => handleStartMatching(item.mode)}
                      className="btn-game rounded-2xl p-5 text-left flex flex-col justify-between gap-3 cursor-pointer hover:scale-[1.02] active:scale-[0.98] transition-all text-white shadow-xl"
                      style={{ background: item.gradient, borderColor: item.border }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="angry-font text-lg sm:text-xl text-yellow-200">
                            {item.title}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-black/30 text-white text-xs font-bold font-mono shrink-0">
                            {pairCount} 組
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-cyan-50 font-bold leading-snug">
                          {item.desc}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-white/25">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3].map(s => (
                            <Star
                              key={s}
                              className={`w-4 h-4 ${
                                s <= stars ? 'fill-yellow-300 text-yellow-500' : 'text-white/30'
                              }`}
                            />
                          ))}
                          {highScore > 0 && (
                            <span className="ml-2 text-xs text-yellow-200 font-mono font-bold">
                              最高 {highScore} 分
                            </span>
                          )}
                        </div>
                        <span className="text-xs sm:text-sm font-black flex items-center gap-1 text-yellow-200">
                          開始配對 <ArrowRight className="w-4 h-4" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================= 3. IN-GAME BATTLEFIELD & QUESTION SCREEN ================= */}
        {currentScreen === 'game' && (
          <div className="w-full flex flex-col items-center max-w-4xl animate-in fade-in duration-300">
            {/* Top Game Status Bar */}
            <div className="w-full flex items-center justify-between gap-3 mb-3">
              <button
                onClick={() => setCurrentScreen('exercise-select')}
                className="px-3 py-1.5 rounded-xl bg-stone-900/80 hover:bg-stone-800 text-white font-bold text-xs flex items-center gap-1 border border-stone-600 cursor-pointer active:scale-95"
              >
                ← 放棄離開
              </button>

              {/* Progress & Question Counter */}
              <div className="flex-1 max-w-md bg-stone-900/90 p-2 rounded-2xl border-2 border-stone-700 shadow-lg">
                <div className="flex items-center justify-between text-xs font-black text-amber-200 mb-1 px-1">
                  <span>關卡進度</span>
                  <span>
                    第 {currentQIndex + 1} / {questions.length} 題
                  </span>
                </div>
                <div className="w-full bg-stone-950 rounded-full h-3 border border-stone-700 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-green-400 via-emerald-400 to-green-600 transition-all duration-300"
                    style={{ width: `${((currentQIndex + (isAnswerChecked ? 1 : 0)) / questions.length) * 100}%` }}
                  />
                </div>
              </div>

              {/* Live Score Counter */}
              <div className="px-3 py-1.5 rounded-xl bg-amber-950/90 border-2 border-amber-600 text-yellow-300 font-black text-xs sm:text-sm font-mono shrink-0">
                得分: {score}
              </div>
            </div>

            {/* Battlefield Screen (slingshot dragging locked until 1 exercise is completed) */}
            <div className="w-full mb-4">
              <Battlefield
                birdId={activeProfile.equippedBird}
                hatId={activeProfile.equippedHat}
                backgroundId={activeProfile.activeBackground}
                isLaunching={isLaunching}
                isHit={isHit}
                isFail={isFail}
                isGoldenSlingActive={activeEffects.goldenSling}
                isSpeedActive={activeEffects.speedWing}
                comboStreak={streak}
                allowPlay={false}
              />
            </div>

            {/* Weapons / PowerUp Toolbar */}
            <div className="w-full mb-4">
              <WeaponsBar
                inventory={activeProfile.powerUps}
                onUsePowerUp={handleUsePowerUp}
                activeEffects={activeEffects}
                disabled={isAnswerChecked}
              />
            </div>

            {/* Question Text Box - LARGE FONTS FOR IPAD PRO 13" AND FAST READING */}
            {questions[currentQIndex] && (
              <div className="wood-panel w-full rounded-3xl p-5 sm:p-7 md:p-8 mb-5 bg-opacity-95 shadow-2xl border-4 border-amber-900">
                <div className="text-center font-bold text-xs uppercase tracking-widest text-amber-950/80 mb-2">
                  請選出最適當的成語填入句中：
                </div>
                <h3 className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-black text-center text-stone-900 leading-relaxed tracking-wide">
                  {questions[currentQIndex].q.split('__________')[0]}
                  <span className="inline-block mx-2 px-3 py-0.5 border-b-4 border-stone-900 text-amber-800 font-mono font-black min-w-[120px] sm:min-w-[160px] text-center">
                    {selectedOption || '＿＿＿＿'}
                  </span>
                  {questions[currentQIndex].q.split('__________')[1]}
                </h3>
              </div>
            )}

            {/* 4 Large Touch Option Buttons - OPTIMIZED FOR IPAD PRO 13" TOUCH COMFORT */}
            {questions[currentQIndex] && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full">
                {questions[currentQIndex].options.map((opt, idx) => {
                  const isEliminated = eliminatedOptions.includes(opt);
                  const isSelected = selectedOption === opt;
                  const isCorrect = opt === questions[currentQIndex].a;

                  let buttonClass = 'btn-option';
                  if (isAnswerChecked) {
                    if (isCorrect) buttonClass = 'btn-option correct';
                    else if (isSelected && !isCorrect) buttonClass = 'btn-option wrong';
                  }

                  return (
                    <button
                      key={opt + idx}
                      onClick={() => handleCheckAnswer(opt)}
                      disabled={isAnswerChecked || isEliminated}
                      className={`${buttonClass} rounded-2xl py-4 sm:py-5 px-4 angry-font text-xl sm:text-2xl md:text-3xl font-black w-full min-h-[64px] sm:min-h-[76px] flex items-center justify-center cursor-pointer transition-all active:scale-[0.98] ${
                        isEliminated ? 'opacity-20 line-through cursor-not-allowed grayscale' : ''
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Bottom Next Question Bar (Shows when answered) */}
            {isAnswerChecked && (
              <div className="w-full mt-5 flex items-center justify-between p-4 rounded-2xl bg-stone-900/90 border-2 border-amber-600 shadow-2xl animate-in fade-in duration-200">
                <div className="flex items-center gap-2">
                  {selectedOption === questions[currentQIndex].a ? (
                    <div className="flex items-center gap-2 text-green-400 font-black text-lg sm:text-xl">
                      <CheckCircle2 className="w-7 h-7 text-green-400" />
                      <span>太棒了！答對了！</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-red-400 font-black text-base sm:text-xl">
                      <XCircle className="w-7 h-7 text-red-400" />
                      <span>正確答案是：【{questions[currentQIndex].a}】</span>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleNextQuestion}
                  className="btn-game px-6 sm:px-8 py-3 rounded-full text-white angry-font text-lg sm:text-xl flex items-center gap-2 cursor-pointer shadow-lg active:scale-95"
                >
                  <span>{currentQIndex + 1 < questions.length ? '下一題' : '查看成績'}</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================= 4. RESULT & REVIEW SCREEN ================= */}
        {currentScreen === 'result' && (
          <div className="w-full flex flex-col items-center max-w-3xl py-4 animate-in fade-in duration-300">
            {/* Top Stars & Score Card */}
            <div className="wood-panel w-full rounded-3xl p-6 sm:p-8 bg-opacity-95 mb-6 flex flex-col items-center text-center border-4 border-amber-900 shadow-2xl">
              <h2 className="angry-font text-3xl sm:text-5xl text-white drop-shadow mb-3">
                關卡挑戰完成！
              </h2>

              {/* Stars Earned */}
              <div className="flex justify-center gap-3 my-3">
                {[1, 2, 3].map(s => {
                  const correctCount = userAnswers.filter(a => a.isCorrect).length;
                  const pct = correctCount / questions.length;
                  let stars = 1;
                  if (pct === 1) stars = 3;
                  else if (pct >= 0.7) stars = 2;

                  return (
                    <div
                      key={s}
                      className={`pop-in transform ${s <= stars ? '' : 'opacity-30 grayscale'}`}
                      style={{ animationDelay: `${s * 0.15}s` }}
                    >
                      <Star className="w-14 h-14 sm:w-16 sm:h-16 fill-yellow-400 text-yellow-600 drop-shadow-lg" />
                    </div>
                  );
                })}
              </div>

              {/* Score and Accuracy */}
              <p className="text-2xl sm:text-3xl font-black text-amber-950 mt-2">
                答對題數：{userAnswers.filter(a => a.isCorrect).length} / {questions.length} 題
              </p>
              <p className="text-base font-bold text-stone-700 mt-1 font-mono">
                總獲得積分: {score} 分 • 正確率:{' '}
                {Math.round((userAnswers.filter(a => a.isCorrect).length / questions.length) * 100)}%
              </p>

              {/* Currencies Earned Banner */}
              <div className="flex flex-wrap justify-center gap-4 sm:gap-6 mt-4 p-3 bg-amber-950/60 rounded-2xl border border-amber-800 text-white">
                <div className="flex items-center gap-2">
                  <svg viewBox="0 0 100 100" className="w-7 h-7">
                    <use href="#icon-coin" />
                  </svg>
                  <span className="font-black text-yellow-300 font-mono text-lg">
                    +{sessionRewards.coins}
                  </span>
                </div>

                {sessionRewards.gems > 0 && (
                  <div className="flex items-center gap-2">
                    <svg viewBox="0 0 100 100" className="w-7 h-7">
                      <use href="#icon-gem" />
                    </svg>
                    <span className="font-black text-cyan-300 font-mono text-lg">
                      +{sessionRewards.gems}
                    </span>
                  </div>
                )}

                {sessionRewards.pearls > 0 && (
                  <div className="flex items-center gap-2">
                    <svg viewBox="0 0 100 100" className="w-7 h-7">
                      <use href="#icon-pearl" />
                    </svg>
                    <span className="font-black text-pink-300 font-mono text-lg">
                      +{sessionRewards.pearls}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <svg viewBox="0 0 100 100" className="w-7 h-7">
                    <use href="#icon-leaf" />
                  </svg>
                  <span className="font-black text-emerald-300 font-mono text-lg">
                    +{sessionRewards.leaves}
                  </span>
                </div>
              </div>

              {/* New Bird Unlock Alert */}
              {sessionRewards.unlockedBird && (
                <div className="mt-4 p-4 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 border-2 border-yellow-300 text-white flex flex-col items-center animate-bounce">
                  <div className="flex items-center gap-2 text-yellow-300 font-black text-lg">
                    <Sparkles className="w-5 h-5" /> 恭喜解鎖全新怒鳥夥伴！
                  </div>
                  <div className="w-16 h-16 mt-2">
                    <BirdAvatar birdId={sessionRewards.unlockedBird} className="w-full h-full" />
                  </div>
                  <span className="text-xs font-bold text-stone-200 mt-1">
                    已自動加入你的夥伴陣容與圖鑑！
                  </span>
                </div>
              )}

              {/* Unlocked Play Mode Pass Banner */}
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
                      目前擁有 {activeProfile.playPasses || 0} 次遊玩機會，可以開始玩憤怒鳥啦！
                    </div>
                  </div>
                </div>
                <button
                  onClick={handleEnterPlayMode}
                  className="btn-game px-5 py-2.5 rounded-full text-stone-950 font-black text-sm sm:text-base flex items-center gap-1.5 cursor-pointer shadow-lg shrink-0"
                  style={{ background: 'linear-gradient(to bottom, #fde047, #f59e0b)', borderColor: '#78350f' }}
                >
                  <Play className="w-4 h-4 fill-stone-950" />
                  <span>立即開始遊玩</span>
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap justify-center gap-3 mt-6">
                <button
                  onClick={() => handleStartExercise(selectedExerciseIndex)}
                  className="btn-game px-6 py-2.5 rounded-full text-white font-black text-sm flex items-center gap-1.5 cursor-pointer shadow-md"
                >
                  <RotateCcw className="w-4 h-4" /> 再次挑戰
                </button>

                {selectedExerciseIndex < 8 && (
                  <button
                    onClick={() => handleStartExercise(selectedExerciseIndex + 1)}
                    className="btn-game px-6 py-2.5 rounded-full text-white font-black text-sm flex items-center gap-1.5 cursor-pointer shadow-md"
                    style={{ background: 'linear-gradient(to bottom, #10b981, #059669)', borderColor: '#065f46' }}
                  >
                    <span>下一份練習</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                <button
                  onClick={() => setCurrentScreen('exercise-select')}
                  className="px-6 py-2.5 rounded-full bg-stone-800 hover:bg-stone-700 text-stone-200 font-black text-sm cursor-pointer border border-stone-600 shadow-md"
                >
                  返回練習選單
                </button>
              </div>
            </div>

            {/* Detailed Question Review List */}
            <div className="wood-panel w-full rounded-3xl p-5 sm:p-7 bg-opacity-95 shadow-xl border-4 border-amber-900 mb-8">
              <h3 className="angry-font text-2xl sm:text-3xl text-center text-amber-950 mb-4 border-b-2 border-amber-800/40 pb-2">
                📝 題目回顧與解析
              </h3>

              <div className="space-y-3">
                {userAnswers.map((ans, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-2xl border-2 ${
                      ans.isCorrect
                        ? 'bg-green-50/90 border-green-500/80 text-green-950'
                        : 'bg-red-50/90 border-red-400 text-red-950'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="font-black text-base sm:text-lg w-6 shrink-0 text-stone-500">
                        {idx + 1}.
                      </div>
                      <div className="flex-grow">
                        <p className="text-base sm:text-lg font-bold leading-relaxed">
                          {ans.question.replace('__________', ' [ ' + ans.selected + ' ] ')}
                        </p>
                        {!ans.isCorrect && (
                          <div className="mt-2 text-sm font-black text-stone-800 bg-white/80 p-2 rounded-xl border border-red-200">
                            正確成語應為：<span className="text-green-700 underline">{ans.correct}</span>
                          </div>
                        )}
                      </div>
                      <div className="ml-auto text-2xl font-black shrink-0">
                        {ans.isCorrect ? (
                          <span className="text-green-600">✓</span>
                        ) : (
                          <span className="text-red-500">✗</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= 6. MATCHING EXERCISE SCREEN ================= */}
        {currentScreen === 'matching' && (
          <MatchingGame
            stageId={currentStage.id}
            stageTitle={currentStage.title}
            stageRange={currentStage.range}
            idioms={IDIOM_GLOSSARY[currentStage.id] || []}
            mode={matchingMode}
            equippedBird={activeProfile.equippedBird}
            equippedHat={activeProfile.equippedHat}
            playPassesAfterComplete={activeProfile.playPasses || 0}
            onComplete={handleCompleteMatching}
            onPlayNow={handleEnterPlayMode}
            onBackToMenu={() => setCurrentScreen('exercise-select')}
          />
        )}

        {/* ================= 5. PLAY MODE (UNLOCKED AFTER 1 EXERCISE) ================= */}
        {currentScreen === 'play' && (
          <SlingshotPlayMode
            birdId={activeProfile.equippedBird}
            hatId={activeProfile.equippedHat}
            backgroundId={activeProfile.activeBackground}
            remainingPasses={activeProfile.playPasses || 0}
            onFinishRound={handleFinishPlayRound}
            onPlayAgain={handlePlayAnotherRound}
            onExit={() => setCurrentScreen('home')}
            onGoToExercises={() => setCurrentScreen('home')}
          />
        )}
      </main>

      {/* Account Profiles Modal */}
      <ProfileModal
        isOpen={showProfilesModal}
        onClose={() => setShowProfilesModal(false)}
        profiles={profiles}
        activeId={activeId}
        onSelectProfile={handleSelectProfile}
        onUpdateProfileName={handleUpdateProfileName}
      />

      {/* Real-time Leaderboard Modal */}
      <LeaderboardModal
        isOpen={showLeaderboardModal}
        onClose={() => setShowLeaderboardModal(false)}
        entries={leaderboardEntries}
        currentProfileName={activeProfile.name}
      />

      {/* Idiom Study Book Modal */}
      <IdiomBookModal
        isOpen={showIdiomBookModal}
        onClose={() => setShowIdiomBookModal(false)}
      />

      {/* Shop & Collection Modal */}
      <ShopModal
        isOpen={showShopModal}
        onClose={() => setShowShopModal(false)}
        profile={activeProfile}
        onUpdateProfile={updateCurrentProfile}
      />

      {/* Parent / Teacher Admin Modal */}
      <AdminModal
        isOpen={showAdminModal}
        onClose={() => setShowAdminModal(false)}
        profile={activeProfile}
        onUpdateProfile={updateCurrentProfile}
        onOpenSecretRecharge={() => setShowSecretRechargeModal(true)}
      />

      {/* Secret Recharge & Resource Charger Modal */}
      <SecretRechargeModal
        isOpen={showSecretRechargeModal}
        onClose={() => setShowSecretRechargeModal(false)}
        profiles={profiles}
        activeId={activeId}
        onUpdateProfiles={setProfiles}
      />

      {/* Secret Trigger for Parents (Tap Bottom Right Corner 5 times) */}
      <div
        id="secret-trigger"
        onClick={handleSecretCornerClick}
        className="fixed bottom-0 right-0 w-24 h-24 z-[9999] opacity-0 cursor-default pointer-events-auto select-none"
        title="祕密充值觸發區域 (連點 5 次)"
      />
    </div>
  );
}
