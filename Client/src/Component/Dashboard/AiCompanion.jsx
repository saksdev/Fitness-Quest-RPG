import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FaRobot,
  FaSyncAlt,
  FaChartLine,
  FaLightbulb,
  FaClipboardList,
  FaPlus,
  FaCheckCircle,
  FaArrowRight,
} from 'react-icons/fa';
import { getAiInsights } from '../../api';
import { LoadingState, ErrorState, EmptyState } from './StateFeedback';

function formatDeltaBadge(currentVal = 0, previousVal = 0, unit = '') {
  const diff = Number(currentVal) - Number(previousVal);
  if (!Number.isFinite(diff) || diff === 0) {
    return <span className="rpg-badge muted">Same vs last wk</span>;
  }
  const sign = diff > 0 ? '+' : '';
  const rounded = Number.isInteger(diff) ? diff : Number(diff.toFixed(1));
  return (
    <span className={`rpg-badge ${diff > 0 ? 'green' : 'muted'}`}>
      {sign}{rounded}{unit} vs last wk
    </span>
  );
}

export default function AiCompanion() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadInsights = useCallback(async (refresh = false) => {
    try {
      if (refresh) setIsRefreshing(true);
      else setIsLoading(true);
      setError(null);

      const res = await getAiInsights(refresh);
      setData(res.data);
    } catch (err) {
      console.error('Failed to load AI Companion insights:', err);
      setError('Unable to load AI Companion insights right now. Please try again.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadInsights(false);
  }, [loadInsights]);

  if (isLoading) {
    return (
      <div className="rpg-page">
        <LoadingState message="Analyzing your activity history..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rpg-page">
        <ErrorState message={error} onRetry={() => loadInsights(false)} />
      </div>
    );
  }

  if (!data) return null;

  const { stats, summary, insights, suggestions, source, cached } = data;
  const current = stats?.currentWeek || {};
  const previous = stats?.previousWeek || {};
  const hasAnyHistory = (stats?.totalAllTimeActivities || 0) > 0;

  return (
    <div className="rpg-page">
      <div className="rpg-page-header">
        <div className="rpg-page-header-meta">
          <div className="rpg-hero-crest" style={{ width: 48, height: 48, borderRadius: 14 }}>
            <FaRobot />
          </div>
          <div>
            <h1 className="rpg-page-title">AI Companion</h1>
            <p className="rpg-page-subtitle">
              Grounded weekly summaries and gentle suggestions based strictly on your recorded activities.
            </p>
          </div>
        </div>
        <div className="rpg-item-actions">
          <span className={`rpg-badge ${source === 'ai' ? 'purple' : 'muted'}`}>
            {source === 'ai' ? 'AI Generated' : 'Data Summary'} {cached ? '· Cached' : ''}
          </span>
          <button
            type="button"
            className="rpg-btn rpg-btn-secondary rpg-btn-sm"
            disabled={isRefreshing}
            onClick={() => loadInsights(true)}
          >
            <FaSyncAlt className={isRefreshing ? 'rpg-spin' : ''} />
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Verified Server Stats Snapshot */}
      <div className="rpg-grid-4">
        <div className="rpg-kpi-card">
          <span className="rpg-kpi-label">This Week Workouts</span>
          <span className="rpg-kpi-value purple">{current.activitiesCount ?? 0}</span>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.35rem' }}>
            <span className="rpg-kpi-meta">Last week: {previous.activitiesCount ?? 0}</span>
            {formatDeltaBadge(current.activitiesCount, previous.activitiesCount)}
          </div>
        </div>
        <div className="rpg-kpi-card">
          <span className="rpg-kpi-label">Active Minutes</span>
          <span className="rpg-kpi-value">{current.totalMinutes ?? 0} min</span>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.35rem' }}>
            <span className="rpg-kpi-meta">Last week: {previous.totalMinutes ?? 0} min</span>
            {formatDeltaBadge(current.totalMinutes, previous.totalMinutes, 'm')}
          </div>
        </div>
        <div className="rpg-kpi-card">
          <span className="rpg-kpi-label">Distance Covered</span>
          <span className="rpg-kpi-value gold">{current.totalDistance ?? 0} km</span>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.35rem' }}>
            <span className="rpg-kpi-meta">Last week: {previous.totalDistance ?? 0} km</span>
            {formatDeltaBadge(current.totalDistance, previous.totalDistance, 'km')}
          </div>
        </div>
        <div className="rpg-kpi-card">
          <span className="rpg-kpi-label">Active Days</span>
          <span className="rpg-kpi-value green">{current.activeDaysCount ?? 0} / 7</span>
          <span className="rpg-kpi-meta">
            Daily Goal: {stats?.user?.dailyGoalMinutes || 30} min/day
          </span>
        </div>
      </div>

      {!hasAnyHistory ? (
        <EmptyState
          title="Your AI Companion is ready when you are"
          description="Record your first fitness activity so your companion can calculate your weekly progress and offer grounded suggestions."
          actionLabel="Record First Activity"
          onAction={() => navigate('/dashboard/activities')}
        />
      ) : (
        <div className="rpg-list" style={{ gap: '1.25rem' }}>
          {/* 1. Weekly Summary */}
          <section className="rpg-card rpg-card--featured">
            <div className="rpg-card-header">
              <h2 className="rpg-card-title">
                <FaClipboardList style={{ color: 'var(--rpg-primary-light)' }} /> 1. Weekly Summary
              </h2>
              <span className="rpg-badge purple">{stats?.currentWeekKey}</span>
            </div>
            <p style={{ fontSize: '1.03rem', color: 'var(--rpg-text)', lineHeight: 1.65 }}>
              {summary}
            </p>
          </section>

          <div className="rpg-grid-2">
            {/* 2. Progress Insights */}
            <section className="rpg-card">
              <div className="rpg-card-header">
                <h2 className="rpg-card-title">
                  <FaChartLine style={{ color: 'var(--rpg-green)' }} /> 2. Progress Insights
                </h2>
              </div>
              <ul className="rpg-list" style={{ padding: 0, margin: 0, listStyle: 'none' }}>
                {(insights || []).map((item, idx) => (
                  <li key={idx} className="rpg-list-item">
                    <div className="rpg-item-main">
                      <FaCheckCircle style={{ color: 'var(--rpg-green)', flexShrink: 0 }} />
                      <span style={{ color: 'var(--rpg-text)', fontSize: '0.93rem', lineHeight: 1.5 }}>
                        {item}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {/* 3. Simple Suggestions */}
            <section className="rpg-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem' }}>
              <div>
                <div className="rpg-card-header">
                  <h2 className="rpg-card-title">
                    <FaLightbulb style={{ color: 'var(--rpg-gold)' }} /> 3. Simple Suggestions
                  </h2>
                </div>
                <ul className="rpg-list" style={{ padding: 0, margin: 0, listStyle: 'none' }}>
                  {(suggestions || []).map((item, idx) => (
                    <li key={idx} className="rpg-list-item">
                      <div className="rpg-item-main">
                        <FaArrowRight style={{ color: 'var(--rpg-gold)', flexShrink: 0, fontSize: '0.82rem' }} />
                        <span style={{ color: 'var(--rpg-text)', fontSize: '0.93rem', lineHeight: 1.5 }}>
                          {item}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Link to="/dashboard/activities" className="rpg-btn rpg-btn-primary rpg-btn-sm">
                  <FaPlus /> Log Next Workout
                </Link>
              </div>
            </section>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--rpg-text-muted)' }}>
        <FaRobot />
        <span>
          All numbers shown above are calculated directly by the server from your logged activities.
        </span>
      </div>
    </div>
  );
}
