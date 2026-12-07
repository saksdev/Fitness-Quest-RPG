const mongoose = require('mongoose');
const { ActivityLog } = require('../models/ActivityLog');
const ImportedActivity = require('../models/ImportedActivity');
const DailyHealthMetric = require('../models/DailyHealthMetric');
const { RewardTransaction } = require('../models/RewardTransaction');
const { leanIfSupported } = require('../utils/leanHelper');

function isModelQueryable(Model) {
  if (!Model) return false;
  if (mongoose.connection.readyState === 1) return true;
  return Model.find !== mongoose.Model.find;
}

function normalizeImportedToWorkoutView(ia, xpBySourceId = new Map()) {
  const durationMinutes = ia.durationSeconds
    ? Math.max(1, Math.round(ia.durationSeconds / 60))
    : 0;
  const distanceKm =
    ia.distanceMeters !== null && ia.distanceMeters !== undefined
      ? Number((ia.distanceMeters / 1000).toFixed(2))
      : 0;
  const tx = xpBySourceId.get(String(ia._id));

  return {
    _id: ia._id,
    type: ia.activityType,
    title: ia.title || ia.activityType,
    duration: durationMinutes,
    distance: distanceKm,
    steps: ia.steps,
    calories: ia.calories,
    averageHeartRate: ia.averageHeartRate,
    date: ia.startTime,
    endTime: ia.endTime,
    dateKey: ia.dateKey,
    xpEarned: tx ? tx.xpAmount : 0,
    coinsEarned: tx ? tx.coinAmount : 0,
    source: ia.provider,
    dataStream: ia.dataStream || 'reconciled',
    syncStatus: ia.syncStatus || 'synced',
    isImported: true,
  };
}

function normalizeLegacyLogView(log) {
  return {
    _id: log._id,
    type: log.type,
    title: log.title,
    duration: log.duration || 0,
    distance: log.distance || 0,
    steps: log.steps || null,
    calories: null,
    averageHeartRate: null,
    date: log.date,
    xpEarned: log.xpEarned || 0,
    coinsEarned: log.coinsEarned || 0,
    source: log.source || 'legacy_manual',
    dataStream: 'legacy',
    syncStatus: 'historical',
    isImported: false,
  };
}

async function getUnifiedWorkoutsForRange(userId, start, end, session = null) {
  const legacyQuery = ActivityLog.find({
    user: userId,
    date: { $gte: start, $lte: end },
  });
  if (session && legacyQuery?.session) legacyQuery.session(session);

  const importedPromise = isModelQueryable(ImportedActivity)
    ? (() => {
        const q = ImportedActivity.find({
          user: userId,
          startTime: { $gte: start, $lte: end },
        });
        if (session && q?.session) q.session(session);
        return leanIfSupported(q);
      })()
    : Promise.resolve([]);

  const txPromise = isModelQueryable(RewardTransaction)
    ? (() => {
        const q = RewardTransaction.find({
          user: userId,
          sourceType: 'imported_activity',
          reversedAt: null,
        });
        if (session && q?.session) q.session(session);
        return leanIfSupported(q);
      })()
    : Promise.resolve([]);

  const [legacyLogs, rawImported, txs] = await Promise.all([
    leanIfSupported(legacyQuery),
    importedPromise,
    txPromise,
  ]);

  const importedLogs = (rawImported || []).filter((ia) => ia.syncStatus !== 'deleted');
  const xpMap = new Map((txs || []).map((tx) => [String(tx.sourceId), tx]));

  const combined = [
    ...(legacyLogs || []).map(normalizeLegacyLogView),
    ...importedLogs.map((ia) => normalizeImportedToWorkoutView(ia, xpMap)),
  ];

  combined.sort((a, b) => new Date(b.date) - new Date(a.date));
  return combined;
}

async function getRecentUnifiedWorkouts(userId, limit = 5) {
  const legacyLogs = await leanIfSupported(
    ActivityLog.find({ user: userId })
      .sort({ date: -1, createdAt: -1 })
      .limit(limit)
  );

  let importedLogs = [];
  let xpMap = new Map();
  if (isModelQueryable(ImportedActivity)) {
    const rawImported = await leanIfSupported(
      ImportedActivity.find({ user: userId })
        .sort({ startTime: -1 })
        .limit(limit * 2)
    );
    importedLogs = (rawImported || [])
      .filter((ia) => ia.syncStatus !== 'deleted')
      .slice(0, limit);

    if (importedLogs.length > 0 && isModelQueryable(RewardTransaction)) {
      const txs = await leanIfSupported(
        RewardTransaction.find({
          user: userId,
          sourceType: 'imported_activity',
          reversedAt: null,
        })
      );
      xpMap = new Map((txs || []).map((tx) => [String(tx.sourceId), tx]));
    }
  }

  const combined = [
    ...(legacyLogs || []).map(normalizeLegacyLogView),
    ...importedLogs.map((ia) => normalizeImportedToWorkoutView(ia, xpMap)),
  ];
  combined.sort((a, b) => new Date(b.date) - new Date(a.date));
  return combined.slice(0, limit);
}

async function getDailyMetricsForRange(userId, startDateKey, endDateKey) {
  if (!isModelQueryable(DailyHealthMetric)) return [];
  const all = await leanIfSupported(
    DailyHealthMetric.find({
      user: userId,
      dateKey: { $gte: startDateKey, $lte: endDateKey },
    }).sort({ dateKey: -1 })
  );
  return (all || []).filter(
    (m) => m.dateKey >= startDateKey && m.dateKey <= endDateKey
  );
}

async function getUnifiedAllTimeTotals(userId, session = null) {
  let totalActivities = 0;
  let totalMinutes = 0;
  let totalDistance = 0;

  if (
    mongoose.connection.readyState === 1 ||
    ActivityLog.aggregate !== mongoose.Model.aggregate
  ) {
    const aggQuery = ActivityLog.aggregate([
      { $match: { user: userId } },
      {
        $group: {
          _id: null,
          totalActivities: { $sum: 1 },
          totalMinutes: { $sum: '$duration' },
          totalDistance: { $sum: '$distance' },
        },
      },
    ]);
    if (session && aggQuery?.session) aggQuery.session(session);
    const agg = await aggQuery;
    totalActivities = agg?.[0]?.totalActivities || 0;
    totalMinutes = agg?.[0]?.totalMinutes || 0;
    totalDistance = agg?.[0]?.totalDistance || 0;
  } else if (isModelQueryable(ActivityLog)) {
    const logsQuery = ActivityLog.find({ user: userId });
    if (session && logsQuery?.session) logsQuery.session(session);
    const logs = (await leanIfSupported(logsQuery)) || [];
    totalActivities = logs.length;
    totalMinutes = logs.reduce((s, l) => s + (l.duration || 0), 0);
    totalDistance = logs.reduce((s, l) => s + (l.distance || 0), 0);
  }

  if (isModelQueryable(ImportedActivity)) {
    const rawImportedQuery = ImportedActivity.find({ user: userId });
    if (session && rawImportedQuery?.session) rawImportedQuery.session(session);
    const rawImported = await leanIfSupported(rawImportedQuery);
    const activeImported = (rawImported || []).filter((ia) => ia.syncStatus !== 'deleted');
    totalActivities += activeImported.length;
    for (const ia of activeImported) {
      if (ia.durationSeconds) {
        totalMinutes += Math.max(1, Math.round(ia.durationSeconds / 60));
      }
      if (ia.distanceMeters) {
        totalDistance += ia.distanceMeters / 1000;
      }
    }
  }

  return {
    totalActivities,
    totalMinutes,
    totalDistance: Number(totalDistance.toFixed(2)),
  };
}

module.exports = {
  isModelQueryable,
  normalizeImportedToWorkoutView,
  normalizeLegacyLogView,
  getUnifiedWorkoutsForRange,
  getRecentUnifiedWorkouts,
  getDailyMetricsForRange,
  getUnifiedAllTimeTotals,
};
