const crypto = require('crypto');
const axios = require('axios');
const User = require('../models/User');
const { getWeeklyComparisonStats } = require('./statsService');
const { ErrorHandler } = require('../utils/errorhandler');

const REFRESH_COOLDOWN_MS = 60 * 1000;

function computeStatsHash(stats) {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        currentWeekKey: stats.currentWeekKey,
        currentWeek: stats.currentWeek,
        previousWeek: stats.previousWeek,
        totalAllTimeActivities: stats.totalAllTimeActivities,
        dailyGoalMinutes: stats.user.dailyGoalMinutes,
      })
    )
    .digest('hex')
    .slice(0, 16);
}

function buildDeterministicFallback(stats) {
  const { currentWeek, previousWeek, totalAllTimeActivities, user } = stats;

  if (totalAllTimeActivities === 0) {
    return {
      summary:
        'You have not recorded any fitness activities yet. Log your first walk, run, strength session, or yoga practice to unlock personalized weekly insights.',
      insights: [
        'Your activity history is currently empty, so there are no weekly trends to compare yet.',
        `Your daily activity goal is set to ${user.dailyGoalMinutes} minutes.`,
      ],
      suggestions: [
        'Start with a comfortable 15 to 20 minute walk or gentle mobility session today.',
        'Record your first activity in Track Activity to start earning XP and completing daily quests.',
      ],
    };
  }

  if (currentWeek.activitiesCount === 0) {
    const prevText =
      previousWeek.activitiesCount > 0
        ? `Last week you completed ${previousWeek.activitiesCount} activit${previousWeek.activitiesCount === 1 ? 'y' : 'ies'} (${previousWeek.totalMinutes} minutes).`
        : 'No workouts were recorded last week either.';
    return {
      summary: `You have not recorded any activities so far this week. ${prevText}`,
      insights: [
        prevText,
        'Starting with one short session will put you back on track for this week’s quests.',
      ],
      suggestions: [
        `Aim for a ${Math.min(20, user.dailyGoalMinutes)}-minute walk or light workout today if it fits your schedule.`,
        'Check your Daily Quests tab for an easy target to build momentum.',
      ],
    };
  }

  const summaryParts = [
    `You completed ${currentWeek.activitiesCount} activit${currentWeek.activitiesCount === 1 ? 'y' : 'ies'} this week and spent ${currentWeek.totalMinutes} minutes exercising across ${currentWeek.activeDaysCount} active day${currentWeek.activeDaysCount === 1 ? '' : 's'}.`,
  ];
  if (currentWeek.totalDistance > 0) {
    summaryParts.push(`You covered ${currentWeek.totalDistance} km in distance-based activities.`);
  }

  const insights = [];
  if (previousWeek.activitiesCount === 0) {
    insights.push(
      'Previous-week activity data is not available, so this week establishes your baseline.'
    );
  } else {
    const minDiff = currentWeek.totalMinutes - previousWeek.totalMinutes;
    if (minDiff > 0) {
      insights.push(
        `Your total active time increased by ${minDiff} minutes compared with the previous week (${previousWeek.totalMinutes} min).`
      );
    } else if (minDiff < 0) {
      insights.push(
        `Your total active time is ${Math.abs(minDiff)} minutes lower than the previous week (${previousWeek.totalMinutes} min).`
      );
    } else {
      insights.push(
        `Your total active time matches last week at ${currentWeek.totalMinutes} minutes.`
      );
    }
  }

  const topEntry = Object.entries(currentWeek.byType).sort(
    (a, b) => b[1].minutes - a[1].minutes
  )[0];
  if (topEntry) {
    const [topType, topData] = topEntry;
    const prevTypeMin = previousWeek.byType?.[topType]?.minutes || 0;
    if (previousWeek.activitiesCount > 0 && topData.minutes > prevTypeMin) {
      insights.push(
        `Your ${topType} duration increased from ${prevTypeMin} minutes last week to ${topData.minutes} minutes this week.`
      );
    } else {
      insights.push(
        `Your most frequent focus this week was ${topType} (${topData.count} session${topData.count === 1 ? '' : 's'}, ${topData.minutes} minutes).`
      );
    }
  }

  const suggestions = [];
  if (currentWeek.activeDaysCount < 4) {
    suggestions.push(
      `You have been active on ${currentWeek.activeDaysCount} day${currentWeek.activeDaysCount === 1 ? '' : 's'} this week. Consider a comfortable walk or light session tomorrow if it suits your schedule.`
    );
  } else {
    suggestions.push(
      `Great consistency across ${currentWeek.activeDaysCount} days this week! Balance intense sessions with recovery or yoga if needed.`
    );
  }

  if (!currentWeek.byType.strength) {
    suggestions.push(
      'You have not logged a strength session this week—consider adding one short bodyweight or resistance workout.'
    );
  } else {
    suggestions.push(
      `Keep aiming toward your ${user.dailyGoalMinutes}-minute daily goal at a pace that feels sustainable.`
    );
  }

  return {
    summary: summaryParts.join(' '),
    insights,
    suggestions,
  };
}

function validateAiPayload(parsed, stats = null) {
  if (!parsed || typeof parsed !== 'object') return null;
  const summary = typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 600) : '';
  const insights = Array.isArray(parsed.insights)
    ? parsed.insights.map((s) => String(s).trim().slice(0, 300)).filter(Boolean).slice(0, 4)
    : [];
  const suggestions = Array.isArray(parsed.suggestions)
    ? parsed.suggestions.map((s) => String(s).trim().slice(0, 300)).filter(Boolean).slice(0, 4)
    : [];

  if (!summary || insights.length === 0 || suggestions.length === 0) {
    return null;
  }

  // Sanity guard: if user has 0 activities this week, reject claims of completed workouts this week
  if (
    stats &&
    stats.currentWeek &&
    stats.currentWeek.activitiesCount === 0 &&
    /\bcompleted\s+[1-9]\d*\s+activit/i.test(summary)
  ) {
    return null;
  }

  return { summary, insights, suggestions };
}

async function callGeminiProvider(stats) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const systemInstruction = [
    'You are a concise, supportive fitness activity companion.',
    'STRICT RULES:',
    '1. Use ONLY the exact numbers provided in the JSON statistics below.',
    '2. NEVER invent activities, workouts, XP, levels, distances, durations, or achievements.',
    '3. If previousWeek has 0 activities, state that previous-week data is missing rather than fabricating comparisons.',
    '4. Return valid JSON ONLY with exact keys: { "summary": string, "insights": string[], "suggestions": string[] }.',
    '5. Keep summary 1-2 sentences, insights 2-3 bullets, suggestions 2-3 gentle practical bullets.',
  ].join('\n');

  const prompt = `${systemInstruction}\n\nUSER_WEEKLY_STATS_JSON:\n${JSON.stringify({
    dailyGoalMinutes: stats.user.dailyGoalMinutes,
    currentWeek: stats.currentWeek,
    previousWeek: stats.previousWeek,
  })}`;

  const response = await axios.post(
    endpoint,
    {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 400,
        responseMimeType: 'application/json',
      },
    },
    { timeout: 8000 }
  );

  const rawText = response?.data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return null;

  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned);
  return validateAiPayload(parsed, stats);
}

async function getAiInsights(userId, { refresh = false } = {}) {
  const user = await User.findById(userId);
  if (!user) throw new ErrorHandler('User not found', 404);

  const stats = await getWeeklyComparisonStats(userId);
  const dataHash = computeStatsHash(stats);

  const cache = user.aiInsightsCache;
  const hasMatchingCache =
    cache &&
    cache.weekKey === stats.currentWeekKey &&
    cache.dataHash === dataHash &&
    cache.summary;

  const withinCooldown =
    hasMatchingCache &&
    cache.source === 'ai' &&
    cache.generatedAt &&
    Date.now() - new Date(cache.generatedAt).getTime() < REFRESH_COOLDOWN_MS;

  if (hasMatchingCache && (!refresh || withinCooldown)) {
    return {
      stats,
      summary: cache.summary,
      insights: cache.insights || [],
      suggestions: cache.suggestions || [],
      source: cache.source || 'fallback',
      cached: true,
      cooldownActive: Boolean(refresh && withinCooldown),
      generatedAt: cache.generatedAt,
    };
  }

  let result = null;
  let source = 'fallback';

  // Skip external AI call when user has zero activities
  if (stats.totalAllTimeActivities > 0 && process.env.GEMINI_API_KEY) {
    try {
      const aiData = await callGeminiProvider(stats);
      if (aiData) {
        result = aiData;
        source = 'ai';
      }
    } catch (err) {
      const status = err?.response?.status;
      console.warn(
        `AI Companion provider fallback (${status ? `HTTP ${status}` : err.message})`
      );
    }
  }

  if (!result) {
    result = buildDeterministicFallback(stats);
    source = 'fallback';
  }

  const now = new Date();
  user.aiInsightsCache = {
    weekKey: stats.currentWeekKey,
    dataHash,
    generatedAt: now,
    summary: result.summary,
    insights: result.insights,
    suggestions: result.suggestions,
    source,
  };
  await user.save();

  return {
    stats,
    summary: result.summary,
    insights: result.insights,
    suggestions: result.suggestions,
    source,
    cached: false,
    generatedAt: now,
  };
}

module.exports = {
  computeStatsHash,
  buildDeterministicFallback,
  validateAiPayload,
  getAiInsights,
};
