import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import {
  FaPlus,
  FaBolt,
  FaCoins,
  FaShieldAlt,
  FaFire,
  FaCheckCircle,
  FaScroll,
  FaSkull,
  FaChartPie,
  FaCalendarAlt,
  FaShoePrints,
  FaBullseye,
} from 'react-icons/fa';

import {
  getDashboardSummary,
  claimQuestReward,
  getFitbitStatus,
  getFitbitData,
  listIntegrations,
} from '../../api';
import { getActivityMeta, formatActivityDate } from './activityConfig';
import { LoadingState, ErrorState, EmptyState } from './StateFeedback';
import RewardModal from './RewardModal';
import DefaultAvatar from '../../img/proifle-icon.webp';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

const DISTRIBUTION_COLORS = [
  '#7c3aed',
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#ec4899',
  '#f97316',
  '#8b5cf6',
];

const WEEKLY_BAR_OPTIONS = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      callbacks: {
        label: (ctx) => `${ctx.parsed.y} min`,
      },
    },
  },
  scales: {
    x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
    y: {
      beginAtZero: true,
      grid: { color: 'rgba(148, 163, 184, 0.1)' },
      ticks: { color: '#94a3b8' },
    },
  },
};

const DOUGHNUT_OPTIONS = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: '66%',
  plugins: {
    legend: {
      position: 'bottom',
      labels: {
        color: '#cbd5e1',
        usePointStyle: true,
        pointStyle: 'circle',
        boxWidth: 8,
        padding: 14,
        font: { size: 11 },
      },
    },
    tooltip: {
      callbacks: {
        label: (ctx) => `${ctx.label}: ${ctx.parsed} min`,
      },
    },
  },
};

const FITBIT_BAR_OPTIONS = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10 } } },
    y: { beginAtZero: true, grid: { color: 'rgba(148,163,184,0.08)' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
  },
};

function getHeatmapClass(minutes) {
  if (!minutes || minutes <= 0) return '';
  if (minutes < 25) return 'lvl-1';
  if (minutes < 50) return 'lvl-2';
  return 'lvl-3';
}

export default function DashboardHome({ onProgressionChange }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const handledCallbackRef = useRef(false);

  const [summary, setSummary] = useState(null);
  const [googleHealthConn, setGoogleHealthConn] = useState(null);
  const [fitbitConnected, setFitbitConnected] = useState(false);
  const [fitbitSteps, setFitbitSteps] = useState([]);
  const [fitbitLoading, setFitbitLoading] = useState(false);
  const [fitbitError, setFitbitError] = useState(null);
  const [fitbitExpired, setFitbitExpired] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [claimingId, setClaimingId] = useState(null);
  const [rewardInfo, setRewardInfo] = useState(null);

  const loadFitbitSteps = useCallback(async () => {
    try {
      setFitbitLoading(true);
      setFitbitError(null);
      setFitbitExpired(false);
      const res = await getFitbitData();
      const stepsList = res.data?.['activities-steps'] || [];
      setFitbitSteps(Array.isArray(stepsList) ? stepsList : []);
    } catch (err) {
      if (err.response?.status === 401) {
        setFitbitExpired(true);
        setFitbitConnected(false);
        setFitbitError('Fitbit connection expired. Please reconnect.');
      } else {
        setFitbitError('Unable to load Fitbit steps right now.');
      }
    } finally {
      setFitbitLoading(false);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [sumRes, fitbitRes, intRes] = await Promise.all([
        getDashboardSummary(),
        Promise.resolve(getFitbitStatus()).catch(() => ({ data: { isConnected: false } })),
        Promise.resolve(listIntegrations()).catch(() => ({ data: null })),
      ]);
      setSummary(sumRes.data);
      const gh = (intRes?.data?.providers || []).find((p) => p.provider === 'google_health');
      setGoogleHealthConn(gh || null);
      const connected = Boolean(fitbitRes.data?.isConnected);
      setFitbitConnected(connected);
      if (connected) {
        loadFitbitSteps();
      } else {
        setFitbitSteps([]);
      }
    } catch (err) {
      console.error('Failed to fetch dashboard summary:', err);
      setError('Unable to load your dashboard. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [loadFitbitSteps]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  // Handle Fitbit OAuth callback query params once and clean URL
  useEffect(() => {
    const status = searchParams.get('fitbit_connection');
    if (!status || handledCallbackRef.current) return;

    handledCallbackRef.current = true;
    const errDetail = searchParams.get('error');

    if (status === 'success') {
      toast.success('Fitbit connected successfully!');
    } else if (status === 'failed') {
      toast.error(errDetail ? `Fitbit connection failed: ${errDetail}` : 'Failed to connect to Fitbit.');
    }

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('fitbit_connection');
    nextParams.delete('error');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleClaimQuest = async (quest) => {
    setClaimingId(quest.questId);
    try {
      const res = await claimQuestReward(quest.questId, quest.periodKey);
      toast.success(`Claimed +${res.data.rewards.xpEarned} XP and +${res.data.rewards.coinsEarned} Coins!`);
      setRewardInfo({
        title: `Quest Completed: ${quest.title}`,
        ...res.data.rewards,
      });
      await loadSummary();
      if (onProgressionChange) await onProgressionChange();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not claim quest reward.');
    } finally {
      setClaimingId(null);
    }
  };

  const weeklyDuration = summary?.charts?.weeklyDuration;
  const distList = summary?.charts?.activityDistribution || [];

  const weeklyBarData = useMemo(
    () => ({
      labels: (weeklyDuration || []).map((d) => d.day),
      datasets: [
        {
          label: 'Active Minutes',
          data: (weeklyDuration || []).map((d) => d.minutes),
          backgroundColor: 'rgba(124, 58, 237, 0.78)',
          hoverBackgroundColor: 'rgba(168, 85, 247, 0.92)',
          borderColor: '#a855f7',
          borderWidth: 1,
          borderRadius: 6,
          maxBarThickness: 38,
        },
      ],
    }),
    [weeklyDuration]
  );

  const doughnutData = useMemo(
    () => ({
      labels: distList.map((d) => getActivityMeta(d.type).label),
      datasets: [
        {
          data: distList.map((d) => d.minutes),
          backgroundColor: distList.map((_, i) => DISTRIBUTION_COLORS[i % DISTRIBUTION_COLORS.length]),
          borderColor: '#12192b',
          borderWidth: 2,
        },
      ],
    }),
    [distList]
  );

  const fitbitBarData = useMemo(
    () => ({
      labels: fitbitSteps.map((d) =>
        d.dateTime ? new Date(`${d.dateTime}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }) : ''
      ),
      datasets: [
        {
          label: 'Steps',
          data: fitbitSteps.map((d) => Number(d.value) || 0),
          backgroundColor: 'rgba(16, 185, 129, 0.72)',
          borderColor: '#10b981',
          borderWidth: 1,
          borderRadius: 6,
        },
      ],
    }),
    [fitbitSteps]
  );

  if (isLoading) return <div className="rpg-page"><LoadingState message="Loading Hero Dashboard..." /></div>;
  if (error) return <div className="rpg-page"><ErrorState message={error} onRetry={loadSummary} /></div>;
  if (!summary) return null;

  const { hero, today, weekly, dailyQuests, boss, recentActivities, charts } = summary;
  const formattedToday = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const motivationLine = today.goalCompleted
    ? 'Daily goal crushed! Keep stacking momentum for this week’s raid.'
    : hero.streak > 0
      ? `You are on a ${hero.streak}-day streak—log a session today to keep it alive.`
      : 'Every workout earns XP, coins, and boss damage. Ready for today’s quest?';

  const bossHpPercent = boss
    ? Math.min(100, Math.round((boss.damageDealt / boss.maxHp) * 100))
    : 0;
  const remainingBossHp = boss ? Math.max(0, boss.maxHp - boss.damageDealt) : 0;

  // Fitbit 7-day steps summary
  const totalFitbitSteps = fitbitSteps.reduce((s, d) => s + (Number(d.value) || 0), 0);
  const latestFitbitEntry = fitbitSteps.length > 0 ? fitbitSteps[fitbitSteps.length - 1] : null;

  return (
    <div className="rpg-page">
      {/* Command Header */}
      <div className="rpg-page-header">
        <div className="rpg-page-header-meta">
          <img
            src={hero.profilePicture || DefaultAvatar}
            alt={hero.name}
            className="rpg-header-avatar"
          />
          <div>
            <div className="rpg-date-pill">{formattedToday}</div>
            <h1 className="rpg-page-title">Welcome back, {hero.name}</h1>
            <p className="rpg-page-subtitle">{motivationLine}</p>
          </div>
        </div>
        <div className="rpg-item-actions">
          <Link to="/dashboard/quests" className="rpg-btn rpg-btn-ghost">
            <FaScroll /> Quests
          </Link>
          <Link to="/dashboard/activities" className="rpg-btn rpg-btn-primary">
            <FaPlus /> Quick Log Activity
          </Link>
        </div>
      </div>

      {/* Featured Hero Progression Banner */}
      <section className="rpg-card rpg-card--featured rpg-hero-banner" aria-label="Hero Progression">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="rpg-hero-identity">
            <div className="rpg-hero-crest">
              <FaShieldAlt />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                <span className="rpg-badge purple">Lv {hero.level}</span>
                <span className="rpg-badge muted">{hero.title}</span>
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{hero.name}</div>
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.83rem', marginBottom: '0.4rem' }}>
              <span style={{ color: 'var(--rpg-text-secondary)' }}>XP to Next Level</span>
              <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                {hero.xpIntoLevel} / {hero.xpRequiredForNext} XP ({hero.XP} total)
              </strong>
            </div>
            <div className="rpg-progress-track lg">
              <div className="rpg-progress-fill" style={{ width: `${hero.progressPercent}%` }} />
            </div>
          </div>
        </div>

        <div className="rpg-hero-stats-pair">
          <div className="rpg-mini-stat">
            <span className="rpg-mini-stat-label">
              <span>Treasury Coins</span>
              <FaCoins style={{ color: 'var(--rpg-gold)' }} />
            </span>
            <span className="rpg-mini-stat-value" style={{ color: 'var(--rpg-gold)' }}>{hero.coins}</span>
            <span className="rpg-kpi-meta">Earned from workouts &amp; quests</span>
          </div>
          <div className="rpg-mini-stat">
            <span className="rpg-mini-stat-label">
              <span>Active Streak</span>
              <FaFire style={{ color: '#fb923c' }} />
            </span>
            <span className="rpg-mini-stat-value">{hero.streak}d</span>
            <span className="rpg-kpi-meta">{hero.streak > 0 ? 'Consecutive active days' : 'Start today'}</span>
          </div>
        </div>
      </section>

      {/* Fitness KPI Strip */}
      <div className="rpg-grid-3">
        <div className="rpg-kpi-card">
          <div className="rpg-kpi-label">
            <span>Today&apos;s Goal</span>
            <FaCheckCircle style={{ color: today.goalCompleted ? 'var(--rpg-green)' : 'var(--rpg-text-muted)' }} />
          </div>
          <div className={`rpg-kpi-value ${today.goalCompleted ? 'green' : ''}`}>
            {today.minutes} / {today.dailyGoalMinutes} min
          </div>
          <div className="rpg-progress-track">
            <div
              className={`rpg-progress-fill ${today.goalCompleted ? 'green' : ''}`}
              style={{ width: `${today.dailyGoalProgress}%` }}
            />
          </div>
          <div className="rpg-kpi-meta">
            {today.activitiesCount} activit{today.activitiesCount === 1 ? 'y' : 'ies'} &middot; +{today.xpEarned} XP today
          </div>
        </div>

        <div className="rpg-kpi-card">
          <div className="rpg-kpi-label">
            <span>This Week</span>
            <FaFire style={{ color: '#fb923c' }} />
          </div>
          <div className="rpg-kpi-value">{weekly.minutes} min</div>
          <div className="rpg-kpi-meta">
            {weekly.activitiesCount} workouts &middot; {weekly.distance} km &middot; +{weekly.xpEarned} XP
          </div>
        </div>

        <div className="rpg-kpi-card">
          <div className="rpg-kpi-label">
            <span>Raid Boss Progress</span>
            <FaBullseye style={{ color: '#f97316' }} />
          </div>
          <div className="rpg-kpi-value" style={{ color: boss?.defeated ? 'var(--rpg-green)' : '#fb923c' }}>
            {boss ? (boss.defeated ? 'Defeated' : `${bossHpPercent}%`) : '—'}
          </div>
          <div className="rpg-progress-track">
            <div className="rpg-progress-fill boss" style={{ width: `${bossHpPercent}%` }} />
          </div>
          <div className="rpg-kpi-meta">
            {boss ? `${boss.damageDealt} / ${boss.maxHp} DMG to ${boss.bossName}` : 'No active raid'}
          </div>
        </div>
      </div>

      {/* Row 2: Weekly Bar Chart + Daily Quests */}
      <div className="rpg-grid-2">
        <section className="rpg-card">
          <div className="rpg-card-header">
            <h2 className="rpg-card-title">
              <FaBolt style={{ color: 'var(--rpg-primary-light)' }} /> Weekly Activity Duration
            </h2>
            <span className="rpg-badge purple">{weekly.weekKey}</span>
          </div>
          {weekly.minutes === 0 ? (
            <EmptyState
              title="No workouts logged this week"
              description="Record an activity to see your daily active minutes chart."
              actionLabel="Log Activity"
              onAction={() => navigate('/dashboard/activities')}
            />
          ) : (
            <div className="rpg-chart-wrap">
              <Bar data={weeklyBarData} options={WEEKLY_BAR_OPTIONS} />
            </div>
          )}
        </section>

        <section className="rpg-card">
          <div className="rpg-card-header">
            <h2 className="rpg-card-title">
              <FaScroll style={{ color: 'var(--rpg-gold)' }} /> Daily Quests
            </h2>
            <Link to="/dashboard/quests" className="rpg-btn rpg-btn-ghost rpg-btn-sm">
              All Quests
            </Link>
          </div>

          <div className="rpg-list">
            {(dailyQuests || []).map((q) => {
              const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
              return (
                <div key={q.questId} className={`rpg-list-item ${q.completed ? 'completed' : ''}`}>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <div className="rpg-item-title">{q.title}</div>
                    <div className="rpg-item-meta" style={{ marginBottom: '0.45rem' }}>
                      {q.description} ({q.progress}/{q.target} {q.unit})
                    </div>
                    <div className="rpg-progress-track">
                      <div
                        className={`rpg-progress-fill ${q.completed ? 'green' : ''}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <div className="rpg-item-actions">
                    {q.claimed ? (
                      <span className="rpg-badge green">Claimed</span>
                    ) : q.completed ? (
                      <button
                        type="button"
                        className="rpg-btn rpg-btn-gold rpg-btn-sm"
                        disabled={claimingId === q.questId}
                        onClick={() => handleClaimQuest(q)}
                      >
                        {claimingId === q.questId ? 'Claiming...' : `Claim +${q.xpReward} XP`}
                      </button>
                    ) : (
                      <span className="rpg-badge muted">+{q.xpReward} XP</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Row 3: Activity Distribution Doughnut + Consistency Calendar Heatmap */}
      <div className="rpg-grid-2">
        <section className="rpg-card">
          <div className="rpg-card-header">
            <h2 className="rpg-card-title">
              <FaChartPie style={{ color: 'var(--rpg-primary-light)' }} /> Activity Distribution
            </h2>
            <span className="rpg-badge muted">Last 12 Weeks</span>
          </div>
          {distList.length === 0 ? (
            <EmptyState
              title="No activity breakdown yet"
              description="Log different types of workouts to see your training balance."
            />
          ) : (
            <div className="rpg-chart-wrap">
              <Doughnut data={doughnutData} options={DOUGHNUT_OPTIONS} />
            </div>
          )}
        </section>

        <section className="rpg-card">
          <div className="rpg-card-header">
            <h2 className="rpg-card-title">
              <FaCalendarAlt style={{ color: 'var(--rpg-green)' }} /> Activity Consistency
            </h2>
            <span className="rpg-badge green">{hero.streak} day streak</span>
          </div>
          <div className="rpg-heatmap-wrap">
            <div className="rpg-heatmap-calendar">
              <div className="rpg-heatmap-weekdays" aria-hidden="true">
                <span></span>
                <span>M</span>
                <span></span>
                <span>W</span>
                <span></span>
                <span>F</span>
                <span></span>
              </div>
              <div className="rpg-heatmap-grid" role="grid" aria-label="12-week activity heatmap">
                {(charts?.heatmap || []).map((cell) => (
                  <div
                    key={cell.date}
                    className={`rpg-heatmap-cell ${getHeatmapClass(cell.minutes)}`}
                    title={`${cell.date}: ${cell.minutes} min (${cell.count} activit${cell.count === 1 ? 'y' : 'ies'})`}
                  />
                ))}
              </div>
            </div>
            <div className="rpg-heatmap-legend">
              <span>Last 84 days &middot; 12 weeks</span>
              <div className="rpg-heatmap-legend-scale">
                <span>Less</span>
                <span className="rpg-heatmap-cell rpg-heatmap-swatch" />
                <span className="rpg-heatmap-cell lvl-1 rpg-heatmap-swatch" />
                <span className="rpg-heatmap-cell lvl-2 rpg-heatmap-swatch" />
                <span className="rpg-heatmap-cell lvl-3 rpg-heatmap-swatch" />
                <span>More</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 4: Recent Activities + Dedicated Weekly Boss & Optional Fitbit Cards */}
      <div className="rpg-grid-2" style={{ alignItems: 'start' }}>
        <section className="rpg-card">
          <div className="rpg-card-header">
            <h2 className="rpg-card-title">Recent Activity History</h2>
            <Link to="/dashboard/activities" className="rpg-btn rpg-btn-ghost rpg-btn-sm">
              View All
            </Link>
          </div>
          {(recentActivities || []).length === 0 ? (
            <EmptyState
              title="No recent activities"
              description="Start tracking your walks, runs, strength sessions, or yoga."
            />
          ) : (
            <div className="rpg-list">
              {recentActivities.map((act) => {
                const meta = getActivityMeta(act.type);
                return (
                  <div key={act._id} className="rpg-list-item">
                    <div className="rpg-item-main">
                      <div className="rpg-item-icon">{meta.icon}</div>
                      <div>
                        <div className="rpg-item-title">{act.title || meta.label}</div>
                        <div className="rpg-item-meta">
                          {formatActivityDate(act.date)} &middot; {act.duration} min
                          {act.distance > 0 ? ` · ${act.distance} km` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="rpg-item-actions">
                      <span className="rpg-badge purple">+{act.xpEarned} XP</span>
                      <span className="rpg-badge gold">+{act.coinsEarned}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="rpg-list" style={{ gap: '1.25rem' }}>
          {boss && (
            <section className={`rpg-card ${boss.defeated ? 'rpg-card--boss-defeated' : 'rpg-card--boss'}`}>
              <div className="rpg-card-header">
                <h2 className="rpg-card-title">
                  <FaSkull style={{ color: boss.defeated ? 'var(--rpg-green)' : '#f97316' }} /> Weekly Boss: {boss.bossName}
                </h2>
                <span className={`rpg-badge ${boss.defeated ? 'green' : 'gold'}`}>
                  {boss.defeated ? 'Defeated' : `${remainingBossHp} HP left`}
                </span>
              </div>
              <p className="rpg-page-subtitle" style={{ marginBottom: '0.85rem', marginTop: 0 }}>
                {boss.bossTitle} — Every workout deals XP damage toward defeating this week&apos;s raid boss.
              </p>
              <div className="rpg-progress-track lg" style={{ marginBottom: '0.85rem' }}>
                <div className="rpg-progress-fill boss" style={{ width: `${bossHpPercent}%` }} />
              </div>
              <div className="rpg-item-actions" style={{ justifyContent: 'space-between' }}>
                <span className="rpg-kpi-meta">
                  {boss.damageDealt}/{boss.maxHp} DMG &middot; +{boss.xpReward} XP &middot; +{boss.coinReward} Coins
                </span>
                <Link to="/dashboard/quests" className="rpg-btn rpg-btn-secondary rpg-btn-sm">
                  Open Raid Details
                </Link>
              </div>
            </section>
          )}

          <section className="rpg-card">
            <div className="rpg-card-header" style={{ marginBottom: '0.65rem' }}>
              <h3 className="rpg-card-title">
                <FaShoePrints style={{ color: 'var(--rpg-green)' }} /> Health Platform Sync
              </h3>
              <span
                className={`rpg-badge ${
                  googleHealthConn?.connection?.status === 'connected'
                    ? 'green'
                    : fitbitConnected
                      ? 'gold'
                      : 'muted'
                }`}
              >
                {googleHealthConn?.connection?.status === 'connected'
                  ? 'Google Health'
                  : fitbitConnected
                    ? 'Legacy Fitbit'
                    : fitbitExpired
                      ? 'Expired'
                      : 'Not Connected'}
              </span>
            </div>

            {googleHealthConn?.connection?.status === 'connected' ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <span className="rpg-kpi-meta">
                  {today.steps !== null && today.steps !== undefined
                    ? `Today's steps: ${today.steps.toLocaleString()} · `
                    : 'Today’s steps: Unavailable / not yet synced · '}
                  Last sync:{' '}
                  {googleHealthConn.connection.lastSyncedAt
                    ? `${new Date(googleHealthConn.connection.lastSyncedAt).toLocaleString()} (${googleHealthConn.connection.lastSyncStatus})`
                    : 'Pending sync'}
                </span>
                <Link to="/dashboard/setting" className="rpg-btn rpg-btn-secondary rpg-btn-sm">
                  Manage Sync
                </Link>
              </div>
            ) : !fitbitConnected ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <span className="rpg-kpi-meta">
                  {fitbitExpired
                    ? 'Legacy Fitbit session expired. Connect Google Health in Settings.'
                    : 'Connect Google Health in Settings to prepare automatic fitness synchronization.'}
                </span>
                <div className="rpg-item-actions">
                  <Link to="/dashboard/setting" className="rpg-btn rpg-btn-secondary rpg-btn-sm">
                    Connect Google Health
                  </Link>
                </div>
              </div>
            ) : fitbitLoading ? (
              <p className="rpg-kpi-meta">Loading Fitbit steps...</p>
            ) : fitbitError ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                <span className="rpg-field-error">{fitbitError}</span>
                <button type="button" className="rpg-btn rpg-btn-ghost rpg-btn-sm" onClick={loadFitbitSteps}>
                  Retry
                </button>
              </div>
            ) : fitbitSteps.length === 0 ? (
              <p className="rpg-kpi-meta">No Fitbit step data available for the last 7 days.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.84rem' }}>
                  <span>7-day total: <strong>{totalFitbitSteps.toLocaleString()} steps</strong></span>
                  {latestFitbitEntry && (
                    <span className="rpg-kpi-meta">
                      Latest ({latestFitbitEntry.dateTime}): {Number(latestFitbitEntry.value || 0).toLocaleString()}
                    </span>
                  )}
                </div>
                <div style={{ height: 120, width: '100%' }}>
                  <Bar
                    data={fitbitBarData}
                    options={FITBIT_BAR_OPTIONS}
                  />
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      <RewardModal rewardInfo={rewardInfo} onClose={() => setRewardInfo(null)} />
    </div>
  );
}
