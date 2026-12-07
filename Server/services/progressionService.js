const { ACTIVITY_TYPES } = require('../models/ActivityLog');

const BASE_ATTRIBUTE = 10;

const ACTIVITY_RULES = {
  walking: {
    label: 'Walking',
    xpPerMinute: 1.0,
    distanceXpPerKm: 5,
    primaryAttr: 'endurance',
    secondaryAttr: 'vitality',
  },
  running: {
    label: 'Running',
    xpPerMinute: 1.6,
    distanceXpPerKm: 8,
    primaryAttr: 'agility',
    secondaryAttr: 'endurance',
  },
  cycling: {
    label: 'Cycling',
    xpPerMinute: 1.4,
    distanceXpPerKm: 4,
    primaryAttr: 'endurance',
    secondaryAttr: 'agility',
  },
  strength: {
    label: 'Strength Training',
    xpPerMinute: 1.5,
    distanceXpPerKm: 0,
    primaryAttr: 'strength',
    secondaryAttr: 'vitality',
  },
  yoga: {
    label: 'Yoga',
    xpPerMinute: 1.1,
    distanceXpPerKm: 0,
    primaryAttr: 'vitality',
    secondaryAttr: 'agility',
  },
  hiit: {
    label: 'HIIT',
    xpPerMinute: 1.8,
    distanceXpPerKm: 0,
    primaryAttr: 'endurance',
    secondaryAttr: 'strength',
  },
  other: {
    label: 'Other Activity',
    xpPerMinute: 1.2,
    distanceXpPerKm: 2,
    primaryAttr: 'vitality',
    secondaryAttr: 'endurance',
  },
};

const ACHIEVEMENTS_CATALOG = [
  {
    id: 'first_step',
    title: 'First Step',
    description: 'Record your very first fitness activity.',
    icon: 'footprints',
    check: (stats) => stats.totalActivities >= 1,
  },
  {
    id: 'consistent_five',
    title: 'Steady Adventurer',
    description: 'Complete 5 total fitness activities.',
    icon: 'flame',
    check: (stats) => stats.totalActivities >= 5,
  },
  {
    id: 'twenty_workouts',
    title: 'Dedicated Champion',
    description: 'Complete 20 total fitness activities.',
    icon: 'trophy',
    check: (stats) => stats.totalActivities >= 20,
  },
  {
    id: 'endurance_150',
    title: 'Endurance Builder',
    description: 'Accumulate 150 total active minutes.',
    icon: 'clock',
    check: (stats) => stats.totalMinutes >= 150,
  },
  {
    id: 'road_runner_25',
    title: 'Road Traveler',
    description: 'Cover 25 km across walking, running, or cycling.',
    icon: 'compass',
    check: (stats) => stats.totalDistance >= 25,
  },
  {
    id: 'level_5_hero',
    title: 'Rising Hero',
    description: 'Reach Hero Level 5.',
    icon: 'shield',
    check: (stats) => stats.level >= 5,
  },
  {
    id: 'boss_slayer',
    title: 'Boss Slayer',
    description: 'Defeat at least 1 Weekly Boss.',
    icon: 'sword',
    check: (stats) => stats.bossesDefeated >= 1,
  },
];

function getHeroRankTitle(level) {
  if (level >= 20) return 'Mythic Legend';
  if (level >= 15) return 'Grand Champion';
  if (level >= 10) return 'Vanguard Knight';
  if (level >= 5) return 'Seasoned Ranger';
  if (level >= 2) return 'Apprentice Strider';
  return 'Novice Adventurer';
}

function xpThresholdForLevel(level) {
  // Cumulative XP required to reach `level` (Lv1=0, Lv2=100, Lv3=300, Lv4=600, ...)
  return 50 * (level - 1) * level;
}

function calculateLevelProgress(totalXPInput = 0) {
  const totalXP = Math.max(0, Math.floor(Number(totalXPInput) || 0));
  let level = 1;
  while (totalXP >= xpThresholdForLevel(level + 1)) {
    level += 1;
  }
  const currentLevelXp = xpThresholdForLevel(level);
  const nextLevelXp = xpThresholdForLevel(level + 1);
  const xpIntoLevel = totalXP - currentLevelXp;
  const xpRequiredForNext = nextLevelXp - currentLevelXp;
  const progressPercent = xpRequiredForNext > 0
    ? Math.min(100, Math.round((xpIntoLevel / xpRequiredForNext) * 100))
    : 0;

  return {
    level,
    totalXP,
    currentLevelXp,
    nextLevelXp,
    xpIntoLevel,
    xpRequiredForNext,
    progressPercent,
    title: getHeroRankTitle(level),
  };
}

function calculateActivityRewards({ type, duration, distance = 0, sets = 0, reps = 0 }) {
  if (!ACTIVITY_TYPES.includes(type)) {
    throw new Error(`Unsupported activity type: ${type}`);
  }
  const safeDuration = Math.max(1, Math.min(1440, Number(duration) || 0));
  const safeDistance = Math.max(0, Math.min(1000, Number(distance) || 0));
  const safeSets = Math.max(0, Math.min(200, Number(sets) || 0));
  const safeReps = Math.max(0, Math.min(5000, Number(reps) || 0));

  const rule = ACTIVITY_RULES[type];
  let xpEarned = Math.round(safeDuration * rule.xpPerMinute);

  if (rule.distanceXpPerKm > 0 && safeDistance > 0) {
    xpEarned += Math.min(120, Math.round(safeDistance * rule.distanceXpPerKm));
  }

  if (type === 'strength' && safeSets > 0 && safeReps > 0) {
    xpEarned += Math.min(40, Math.round((safeSets * safeReps) / 10));
  }

  xpEarned = Math.max(10, Math.min(500, xpEarned));
  const coinsEarned = Math.max(3, Math.round(xpEarned * 0.35));

  const attributeGains = {
    strength: 0,
    agility: 0,
    endurance: 0,
    vitality: 0,
  };

  if (safeDuration >= 5) {
    attributeGains[rule.primaryAttr] += safeDuration >= 30 ? 2 : 1;
    if (safeDuration >= 15) {
      attributeGains[rule.secondaryAttr] += 1;
    }
    if (safeDuration >= 60) {
      attributeGains[rule.primaryAttr] += 1;
    }
  }

  return {
    xpEarned,
    coinsEarned,
    attributeGains,
  };
}

function applyUserLevelAndDescription(user) {
  user.XP = Math.max(0, Math.round(user.XP || 0));
  user.Points = Math.max(0, Math.round(user.Points || 0));
  const prog = calculateLevelProgress(user.XP);
  user.level = prog.level;
  user.description = `Level ${prog.level} ${prog.title}`;
  return prog;
}

function evaluateAchievements(stats) {
  return ACHIEVEMENTS_CATALOG
    .filter((item) => item.check(stats))
    .map((item) => item.id);
}

function getAchievementsWithStatus(unlockedIds = []) {
  const set = new Set(unlockedIds);
  return ACHIEVEMENTS_CATALOG.map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    icon: item.icon,
    unlocked: set.has(item.id),
  }));
}

module.exports = {
  BASE_ATTRIBUTE,
  ACTIVITY_RULES,
  ACHIEVEMENTS_CATALOG,
  getHeroRankTitle,
  xpThresholdForLevel,
  calculateLevelProgress,
  calculateActivityRewards,
  applyUserLevelAndDescription,
  evaluateAchievements,
  getAchievementsWithStatus,
};
