const ImportedActivity = require('../models/ImportedActivity');
const DailyHealthMetric = require('../models/DailyHealthMetric');
const User = require('../models/User');
const { normalizeGoogleHealthData } = require('./activityNormalizer');
const {
  awardForImportedActivity,
  awardDailyStepMilestones,
} = require('./rewardTransactionService');
const { syncQuestsForDate } = require('./questService');
const { syncBossForDate } = require('./bossService');
const { syncUserAchievements } = require('./achievementService');
const { runWithOptionalTransaction } = require('../utils/dbTransaction');

function workoutsDiffer(existing, incoming) {
  return (
    existing.activityType !== incoming.activityType ||
    existing.title !== incoming.title ||
    existing.durationSeconds !== incoming.durationSeconds ||
    existing.distanceMeters !== incoming.distanceMeters ||
    existing.steps !== incoming.steps ||
    existing.calories !== incoming.calories ||
    existing.averageHeartRate !== incoming.averageHeartRate ||
    existing.syncStatus === 'deleted'
  );
}

async function processSyncedProviderPayload({
  userId,
  integrationId,
  provider,
  recordsByType,
  dataStream = 'reconciled',
}) {
  const { workouts, dailyMetrics } =
    provider === 'google_health'
      ? normalizeGoogleHealthData(recordsByType, { dataStream })
      : { workouts: [], dailyMetrics: [] };

  let recordsInserted = 0;
  let recordsUpdated = 0;
  let recordsSkipped = 0;
  const touchedDates = new Set();
  const rewardedTransactions = [];

  await runWithOptionalTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    if (!user) return;

    for (const w of workouts) {
      const existing = await ImportedActivity.findOne({
        user: userId,
        provider: w.provider,
        providerRecordId: w.providerRecordId,
      }).session(session);

      if (w.deleted) {
        if (existing && existing.syncStatus !== 'deleted') {
          existing.syncStatus = 'deleted';
          existing.syncedAt = new Date();
          await existing.save({ session });
          recordsUpdated += 1;
          touchedDates.add(existing.dateKey);
        } else {
          recordsSkipped += 1;
        }
        continue;
      }

      if (!existing) {
        const doc = new ImportedActivity({
          user: userId,
          integration: integrationId,
          provider: w.provider,
          providerRecordId: w.providerRecordId,
          dataStream: w.dataStream,
          activityType: w.activityType,
          title: w.title,
          startTime: w.startTime,
          endTime: w.endTime,
          durationSeconds: w.durationSeconds,
          distanceMeters: w.distanceMeters,
          steps: w.steps,
          calories: w.calories,
          averageHeartRate: w.averageHeartRate,
          timezoneOffsetMinutes: w.timezoneOffsetMinutes,
          dateKey: w.dateKey,
          syncStatus: 'synced',
          rewarded: false,
          rawMetadata: w.rawMetadata,
          syncedAt: new Date(),
        });

        try {
          await doc.save({ session });
          recordsInserted += 1;
          touchedDates.add(doc.dateKey);

          const rewardRes = await awardForImportedActivity(user, doc, session);
          if (rewardRes.awarded) {
            doc.rewarded = true;
            await doc.save({ session });
            rewardedTransactions.push(rewardRes.transaction);
          }
        } catch (err) {
          if (err?.code === 11000) {
            recordsSkipped += 1;
          } else {
            throw err;
          }
        }
      } else if (workoutsDiffer(existing, w)) {
        existing.activityType = w.activityType;
        existing.title = w.title;
        existing.startTime = w.startTime;
        existing.endTime = w.endTime;
        existing.durationSeconds = w.durationSeconds;
        existing.distanceMeters = w.distanceMeters;
        existing.steps = w.steps;
        existing.calories = w.calories;
        existing.averageHeartRate = w.averageHeartRate;
        existing.timezoneOffsetMinutes = w.timezoneOffsetMinutes;
        existing.dateKey = w.dateKey;
        existing.syncStatus = 'updated';
        existing.syncedAt = new Date();
        await existing.save({ session });
        recordsUpdated += 1;
        touchedDates.add(existing.dateKey);

        if (!existing.rewarded) {
          const rewardRes = await awardForImportedActivity(user, existing, session);
          if (rewardRes.awarded) {
            existing.rewarded = true;
            await existing.save({ session });
            rewardedTransactions.push(rewardRes.transaction);
          }
        }
      } else {
        recordsSkipped += 1;
      }
    }

    // Persist DailyHealthMetric separately from workouts (never overwriting existing permitted fields with null!)
    for (const metric of dailyMetrics) {
      const updateSet = {
        timezone: metric.timezone,
        dataStream: metric.dataStream,
        syncedAt: new Date(),
      };
      for (const field of [
        'steps',
        'activeMinutes',
        'distanceMeters',
        'calories',
        'sleepMinutes',
        'restingHeartRate',
        'weightKg',
      ]) {
        if (metric[field] !== null && metric[field] !== undefined) {
          updateSet[field] = metric[field];
        }
      }

      const savedMetric = await DailyHealthMetric.findOneAndUpdate(
        { user: userId, dateKey: metric.dateKey, source: provider },
        { $set: updateSet },
        { upsert: true, new: true, session }
      );

      if (savedMetric) {
        const stepRewards = await awardDailyStepMilestones(user, savedMetric, session);
        rewardedTransactions.push(...stepRewards);
      }
    }

    // Sync quests & boss damage for dates with new/updated workouts
    for (const dateKey of touchedDates) {
      const refDate = new Date(`${dateKey}T12:00:00.000Z`);
      await syncQuestsForDate(user, refDate, session);
      await syncBossForDate(user, refDate, session);
    }

    if (touchedDates.size > 0 || rewardedTransactions.length > 0) {
      await syncUserAchievements(user, session);
      user.aiInsightsCache = {
        weekKey: null,
        dataHash: null,
        generatedAt: null,
        summary: '',
        insights: [],
        suggestions: [],
        source: 'fallback',
      };
      user.updatedAt = new Date();
      await user.save({ session });
    }
  });

  return {
    recordsNormalized: workouts.filter((w) => !w.deleted).length,
    recordsInserted,
    recordsUpdated,
    recordsSkipped,
    dailyMetricsCount: dailyMetrics.length,
    rewardsAwarded: rewardedTransactions.length,
  };
}

module.exports = {
  processSyncedProviderPayload,
};
