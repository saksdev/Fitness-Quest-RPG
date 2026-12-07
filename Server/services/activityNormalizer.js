const crypto = require('crypto');
const { ACTIVITY_TYPES } = require('../models/ActivityLog');
const { getDayKey } = require('../utils/dateUtils');

const GOOGLE_EXERCISE_TYPE_MAP = {
  WALKING: 'walking',
  WALK: 'walking',
  HIKING: 'walking',
  RUNNING: 'running',
  RUN: 'running',
  TREADMILL_RUNNING: 'running',
  JOGGING: 'running',
  BIKING: 'cycling',
  CYCLING: 'cycling',
  SPINNING: 'cycling',
  STATIONARY_BIKING: 'cycling',
  WEIGHT_TRAINING: 'strength',
  STRENGTH_TRAINING: 'strength',
  WEIGHTLIFTING: 'strength',
  CIRCUIT_TRAINING: 'strength',
  YOGA: 'yoga',
  PILATES: 'yoga',
  STRETCHING: 'yoga',
  HIIT: 'hiit',
  HIGH_INTENSITY_INTERVAL_TRAINING: 'hiit',
  INTERVAL_TRAINING: 'hiit',
};

function parseOffsetMinutes(offsetStr) {
  if (!offsetStr || typeof offsetStr !== 'string') return null;
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(offsetStr.trim());
  if (!match) return null;
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

function toDateKeyWithOffset(timestamp, offsetMinutes = null) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return getDayKey(new Date());
  if (Number.isFinite(offsetMinutes)) {
    const shifted = new Date(date.getTime() + offsetMinutes * 60 * 1000);
    return shifted.toISOString().slice(0, 10);
  }
  return getDayKey(date);
}

function mapExerciseType(rawType) {
  if (!rawType) return 'other';
  const normalized = String(rawType).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (GOOGLE_EXERCISE_TYPE_MAP[normalized]) {
    return GOOGLE_EXERCISE_TYPE_MAP[normalized];
  }
  const lower = String(rawType).trim().toLowerCase();
  return ACTIVITY_TYPES.includes(lower) ? lower : 'other';
}

function toFiniteNumberOrNull(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function buildDeterministicRecordId(provider, startTimeIso, endTimeIso, extra = '') {
  return crypto
    .createHash('sha256')
    .update(`${provider}|${startTimeIso}|${endTimeIso}|${extra}`)
    .digest('hex')
    .slice(0, 24);
}

function extractInterval(dp) {
  const startRaw = dp.interval?.startTime || dp.startTime;
  const endRaw = dp.interval?.endTime || dp.endTime || startRaw;
  const startTime = new Date(startRaw);
  const endTime = new Date(endRaw);
  if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
    return null;
  }
  const offsetMinutes = parseOffsetMinutes(
    dp.interval?.startTimeOffset || dp.startTimeOffset || dp.timezoneOffset
  );
  return { startTime, endTime, offsetMinutes };
}

function normalizeGoogleHealthData(recordsByType = {}, { dataStream = 'reconciled' } = {}) {
  const workouts = [];
  const dailyMap = new Map();

  const ensureDailyBucket = (dateKey, offsetMinutes) => {
    if (!dailyMap.has(dateKey)) {
      dailyMap.set(dateKey, {
        dateKey,
        timezone: offsetMinutes !== null ? `UTC${offsetMinutes >= 0 ? '+' : ''}${Math.trunc(offsetMinutes / 60)}` : 'UTC',
        dataStream,
        steps: null,
        activeMinutes: null,
        distanceMeters: null,
        calories: null,
        sleepMinutes: null,
        restingHeartRate: null,
        weightKg: null,
      });
    }
    return dailyMap.get(dateKey);
  };

  // 1. Discrete Workout Sessions -> ImportedActivity
  const exercisePoints = Array.isArray(recordsByType.exercise) ? recordsByType.exercise : [];
  for (const dp of exercisePoints) {
    if (dp.deleted === true || dp.state === 'DELETED') {
      const interval = extractInterval(dp);
      const recordId =
        dp.id ||
        dp.name ||
        (interval
          ? buildDeterministicRecordId(
              'google_health',
              interval.startTime.toISOString(),
              interval.endTime.toISOString(),
              dp.exerciseType || dp.activityType || ''
            )
          : null);
      if (recordId) {
        workouts.push({
          provider: 'google_health',
          providerRecordId: String(recordId),
          deleted: true,
        });
      }
      continue;
    }

    const interval = extractInterval(dp);
    if (!interval) continue;

    const payload = dp.exercise || dp.value || dp;
    const rawExerciseType = payload.exerciseType || payload.activityType || dp.exerciseType || dp.activityType;
    const activityType = mapExerciseType(rawExerciseType);
    const title = String(
      payload.displayName || payload.title || rawExerciseType || activityType
    )
      .trim()
      .slice(0, 120);

    const activeDurSec = toFiniteNumberOrNull(
      payload.activeDurationSeconds ?? payload.durationSeconds
    );
    const elapsedSec = Math.max(
      0,
      Math.round((interval.endTime.getTime() - interval.startTime.getTime()) / 1000)
    );
    const durationSeconds = activeDurSec !== null ? Math.round(activeDurSec) : elapsedSec;

    const metrics = payload.metrics || payload;
    const distanceMeters = toFiniteNumberOrNull(
      metrics.distanceMeters ?? metrics.distance?.meters ?? metrics.distance
    );
    const steps = toFiniteNumberOrNull(metrics.steps ?? metrics.stepCount);
    const calories = toFiniteNumberOrNull(
      metrics.calories ?? metrics.activeEnergyBurnedKcal ?? metrics.energyKcal
    );
    const averageHeartRate = toFiniteNumberOrNull(
      metrics.averageHeartRate ?? metrics.avgHeartRateBpm
    );

    const recordId =
      dp.id ||
      dp.name ||
      buildDeterministicRecordId(
        'google_health',
        interval.startTime.toISOString(),
        interval.endTime.toISOString(),
        rawExerciseType || activityType
      );

    workouts.push({
      provider: 'google_health',
      providerRecordId: String(recordId),
      dataStream,
      activityType,
      title,
      startTime: interval.startTime,
      endTime: interval.endTime,
      durationSeconds,
      distanceMeters: distanceMeters !== null ? Math.round(distanceMeters) : null,
      steps: steps !== null ? Math.round(steps) : null,
      calories: calories !== null ? Math.round(calories) : null,
      averageHeartRate: averageHeartRate !== null ? Math.round(averageHeartRate) : null,
      timezoneOffsetMinutes: interval.offsetMinutes,
      dateKey: toDateKeyWithOffset(interval.startTime, interval.offsetMinutes),
      deleted: false,
      rawMetadata: rawExerciseType ? { rawExerciseType } : undefined,
    });
  }

  // 2. Daily Movement / Recovery Aggregates -> DailyHealthMetric (distinct from workouts!)
  const addAggregatePoints = (dataType, extractor) => {
    const list = Array.isArray(recordsByType[dataType]) ? recordsByType[dataType] : [];
    for (const dp of list) {
      if (dp.deleted === true) continue;
      const interval = extractInterval(dp);
      if (!interval) continue;
      const val = extractor(dp);
      if (val === null) continue;
      const dateKey = toDateKeyWithOffset(interval.startTime, interval.offsetMinutes);
      const bucket = ensureDailyBucket(dateKey, interval.offsetMinutes);
      extractor.apply(bucket, val);
    }
  };

  const makeAdder = (field, valueFn) => {
    const fn = (dp) => toFiniteNumberOrNull(valueFn(dp));
    fn.apply = (bucket, val) => {
      bucket[field] = Math.round((bucket[field] || 0) + val);
    };
    return fn;
  };

  addAggregatePoints(
    'steps',
    makeAdder('steps', (dp) => dp.steps?.count ?? dp.count ?? dp.value)
  );
  addAggregatePoints(
    'active-minutes',
    makeAdder('activeMinutes', (dp) => dp.activeMinutes?.minutes ?? dp.minutes ?? dp.value)
  );
  addAggregatePoints(
    'distance',
    makeAdder('distanceMeters', (dp) => dp.distance?.meters ?? dp.meters ?? dp.value)
  );
  addAggregatePoints(
    'active-energy-burned',
    makeAdder('calories', (dp) => dp.activeEnergyBurned?.kcal ?? dp.kcal ?? dp.calories ?? dp.value)
  );
  addAggregatePoints(
    'sleep',
    makeAdder('sleepMinutes', (dp) => dp.sleep?.durationMinutes ?? dp.durationMinutes ?? dp.value)
  );

  // Instant/sample latest metrics (keep null unless present)
  const hrPoints = Array.isArray(recordsByType['resting-heart-rate'])
    ? recordsByType['resting-heart-rate']
    : [];
  for (const dp of hrPoints) {
    const interval = extractInterval(dp);
    const val = toFiniteNumberOrNull(dp.restingHeartRate?.bpm ?? dp.bpm ?? dp.value);
    if (!interval || val === null) continue;
    const dateKey = toDateKeyWithOffset(interval.startTime, interval.offsetMinutes);
    ensureDailyBucket(dateKey, interval.offsetMinutes).restingHeartRate = Math.round(val);
  }

  const weightPoints = Array.isArray(recordsByType.weight) ? recordsByType.weight : [];
  for (const dp of weightPoints) {
    const interval = extractInterval(dp);
    const val = toFiniteNumberOrNull(dp.weight?.kilograms ?? dp.kilograms ?? dp.value);
    if (!interval || val === null) continue;
    const dateKey = toDateKeyWithOffset(interval.startTime, interval.offsetMinutes);
    ensureDailyBucket(dateKey, interval.offsetMinutes).weightKg = Number(val.toFixed(2));
  }

  return {
    workouts,
    dailyMetrics: Array.from(dailyMap.values()),
  };
}

module.exports = {
  GOOGLE_EXERCISE_TYPE_MAP,
  parseOffsetMinutes,
  toDateKeyWithOffset,
  mapExerciseType,
  normalizeGoogleHealthData,
};
