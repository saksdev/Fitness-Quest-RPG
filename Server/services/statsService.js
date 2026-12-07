const { ACTIVITY_TYPES } = require('../models/ActivityLog');
const User = require('../models/User');
const {
  getDayKey,
  getDayBounds,
  getWeekKey,
  getWeekBounds,
  getPreviousWeekKey,
} = require('../utils/dateUtils');
const {
  calculateLevelProgress,
  getAchievementsWithStatus,
  BASE_ATTRIBUTE,
} = require('./progressionService');
const { getUserQuests } = require('./questService');
const { getCurrentBoss } = require('./bossService');
const {
  getUnifiedWorkoutsForRange,
  getRecentUnifiedWorkouts,
  getDailyMetricsForRange,
  getUnifiedAllTimeTotals,
} = require('./unifiedActivityReader');
const { ErrorHandler } = require('../utils/errorhandler');

async function getDashboardSummary(userId) {
  const user = await User.findById(userId);
  if (!user) throw new ErrorHandler('User not found', 404);

  const now = new Date();
  const todayKey = getDayKey(now);
  const { start: todayStart, end: todayEnd } = getDayBounds(todayKey);
  const currentWeekKey = getWeekKey(now);
  const { start: weekStart, end: weekEnd } = getWeekBounds(currentWeekKey);

  // 84 days (12 weeks) window for consistency calendar heatmap
  const heatmapStart = new Date(todayStart);
  heatmapStart.setUTCDate(heatmapStart.getUTCDate() - 83);
  const heatmapStartKey = getDayKey(heatmapStart);

  const [todayLogs, weekLogs, heatmapLogs, recentActivities, quests, boss, dailyMetrics] =
    await Promise.all([
      getUnifiedWorkoutsForRange(userId, todayStart, todayEnd),
      getUnifiedWorkoutsForRange(userId, weekStart, weekEnd),
      getUnifiedWorkoutsForRange(userId, heatmapStart, todayEnd),
      getRecentUnifiedWorkouts(userId, 5),
      getUserQuests(userId, now),
      getCurrentBoss(userId, now),
      getDailyMetricsForRange(userId, heatmapStartKey, todayKey),
    ]);

  const todayMetricDoc = dailyMetrics.find((m) => m.dateKey === todayKey) || null;

  const todayMinutes = todayLogs.reduce((s, l) => s + (l.duration || 0), 0);
  const todayXp = todayLogs.reduce((s, l) => s + (l.xpEarned || 0), 0);
  const todayActivitiesCount = todayLogs.length;

  const dailyGoalMinutes = user.dailyGoalMinutes || 30;
  const dailyGoalProgress = Math.min(100, Math.round((todayMinutes / dailyGoalMinutes) * 100));

  const weeklyMinutes = weekLogs.reduce((s, l) => s + (l.duration || 0), 0);
  const weeklyActivitiesCount = weekLogs.length;
  const weeklyDistance = Number(
    weekLogs.reduce((s, l) => s + (l.distance || 0), 0).toFixed(2)
  );
  const weeklyXp = weekLogs.reduce((s, l) => s + (l.xpEarned || 0), 0);

  // 7-day bar chart (Mon -> Sun for current week)
  const weeklyChart = [];
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart);
    d.setUTCDate(weekStart.getUTCDate() + i);
    const dk = getDayKey(d);
    const mins = weekLogs
      .filter((l) => getDayKey(l.date) === dk)
      .reduce((s, l) => s + (l.duration || 0), 0);
    weeklyChart.push({
      day: dayNames[i],
      date: dk,
      minutes: mins,
    });
  }

  // Activity distribution doughnut chart (all activities in last 84 days or all-time)
  const distributionMap = {};
  for (const t of ACTIVITY_TYPES) distributionMap[t] = 0;
  for (const log of heatmapLogs) {
    distributionMap[log.type] = (distributionMap[log.type] || 0) + (log.duration || 0);
  }
  const activityDistribution = Object.entries(distributionMap)
    .filter(([, minutes]) => minutes > 0)
    .map(([type, minutes]) => ({ type, minutes }));

  // 84-day calendar heatmap
  const heatmapMap = {};
  for (const log of heatmapLogs) {
    const dk = getDayKey(log.date);
    if (!heatmapMap[dk]) heatmapMap[dk] = { date: dk, minutes: 0, count: 0 };
    heatmapMap[dk].minutes += log.duration || 0;
    heatmapMap[dk].count += 1;
  }
  const heatmap = [];
  for (let i = 0; i < 84; i++) {
    const d = new Date(heatmapStart);
    d.setUTCDate(heatmapStart.getUTCDate() + i);
    const dk = getDayKey(d);
    const entry = heatmapMap[dk] || { date: dk, minutes: 0, count: 0 };
    heatmap.push(entry);
  }

  // Active streak (consecutive days ending today or yesterday)
  let streak = 0;
  for (let i = 0; i < 84; i++) {
    const d = new Date(todayStart);
    d.setUTCDate(todayStart.getUTCDate() - i);
    const dk = getDayKey(d);
    if (heatmapMap[dk] && heatmapMap[dk].count > 0) {
      streak += 1;
    } else if (i === 0) {
      continue;
    } else {
      break;
    }
  }

  const progression = calculateLevelProgress(user.XP);

  return {
    hero: {
      name: user.name,
      username: user.username,
      profilePicture: user.profilePicture,
      level: progression.level,
      title: progression.title,
      XP: progression.totalXP,
      xpIntoLevel: progression.xpIntoLevel,
      xpRequiredForNext: progression.xpRequiredForNext,
      progressPercent: progression.progressPercent,
      coins: user.Points || 0,
      Points: user.Points || 0,
      attributes: user.attributes || {
        strength: BASE_ATTRIBUTE,
        agility: BASE_ATTRIBUTE,
        endurance: BASE_ATTRIBUTE,
        vitality: BASE_ATTRIBUTE,
      },
      streak,
      achievements: getAchievementsWithStatus(user.achievements || []),
    },
    today: {
      date: todayKey,
      activitiesCount: todayActivitiesCount,
      minutes: todayMinutes,
      xpEarned: todayXp,
      dailyGoalMinutes,
      dailyGoalProgress,
      goalCompleted: todayMinutes >= dailyGoalMinutes,
      steps: todayMetricDoc ? todayMetricDoc.steps : null,
      activeMinutesMetric: todayMetricDoc ? todayMetricDoc.activeMinutes : null,
      caloriesMetric: todayMetricDoc ? todayMetricDoc.calories : null,
      metricsSource: todayMetricDoc ? todayMetricDoc.source : null,
    },
    weekly: {
      weekKey: currentWeekKey,
      activitiesCount: weeklyActivitiesCount,
      minutes: weeklyMinutes,
      distance: weeklyDistance,
      xpEarned: weeklyXp,
    },
    dailyQuests: quests.daily,
    weeklyQuests: quests.weekly,
    boss,
    recentActivities,
    charts: {
      weeklyDuration: weeklyChart,
      activityDistribution,
      heatmap,
    },
  };
}

async function getWeeklyComparisonStats(userId) {
  const user = await User.findById(userId);
  if (!user) throw new ErrorHandler('User not found', 404);

  const now = new Date();
  const currentWeekKey = getWeekKey(now);
  const previousWeekKey = getPreviousWeekKey(now);
  const currentBounds = getWeekBounds(currentWeekKey);
  const previousBounds = getWeekBounds(previousWeekKey);

  const [currentLogs, previousLogs, totals] = await Promise.all([
    getUnifiedWorkoutsForRange(userId, currentBounds.start, currentBounds.end),
    getUnifiedWorkoutsForRange(userId, previousBounds.start, previousBounds.end),
    getUnifiedAllTimeTotals(userId),
  ]);
  const totalAllTime = totals.totalActivities;

  const summarize = (logs) => {
    const byType = {};
    const activeDays = new Set();
    let totalMinutes = 0;
    let totalDistance = 0;
    let totalXp = 0;

    for (const log of logs) {
      totalMinutes += log.duration || 0;
      totalDistance += log.distance || 0;
      totalXp += log.xpEarned || 0;
      activeDays.add(getDayKey(log.date));
      if (!byType[log.type]) {
        byType[log.type] = { count: 0, minutes: 0, distance: 0 };
      }
      byType[log.type].count += 1;
      byType[log.type].minutes += log.duration || 0;
      byType[log.type].distance = Number(
        (byType[log.type].distance + (log.distance || 0)).toFixed(2)
      );
    }

    return {
      activitiesCount: logs.length,
      totalMinutes,
      totalDistance: Number(totalDistance.toFixed(2)),
      totalXp,
      activeDaysCount: activeDays.size,
      byType,
    };
  };

  return {
    user: {
      name: user.name,
      level: user.level || 1,
      dailyGoalMinutes: user.dailyGoalMinutes || 30,
    },
    currentWeekKey,
    previousWeekKey,
    totalAllTimeActivities: totalAllTime,
    currentWeek: summarize(currentLogs),
    previousWeek: summarize(previousLogs),
  };
}

module.exports = {
  getDashboardSummary,
  getWeeklyComparisonStats,
};
