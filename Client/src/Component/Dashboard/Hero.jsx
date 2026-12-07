import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Radar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import {
  FaShieldAlt,
  FaBolt,
  FaCoins,
  FaTrophy,
  FaLock,
  FaShareAlt,
  FaCopy,
  FaCog,
  FaDumbbell,
  FaWind,
  FaHeartbeat,
  FaRunning,
} from 'react-icons/fa';
import { getHeroProfile } from '../../api';
import { LoadingState, ErrorState } from './StateFeedback';
import DefaultAvatar from '../../img/proifle-icon.webp';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

export default function Hero() {
  const [hero, setHero] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadHero = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await getHeroProfile();
      setHero(res.data.hero);
    } catch (err) {
      console.error('Failed to load hero profile:', err);
      setError('Unable to load hero profile. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHero();
  }, [loadHero]);

  const attrs = hero?.attributes || { strength: 10, agility: 10, endurance: 10, vitality: 10 };

  const radarData = useMemo(
    () => ({
      labels: ['Strength', 'Agility', 'Endurance', 'Vitality'],
      datasets: [
        {
          label: 'Hero Attributes',
          data: [attrs.strength, attrs.agility, attrs.endurance, attrs.vitality],
          backgroundColor: 'rgba(124, 58, 237, 0.25)',
          borderColor: '#a855f7',
          pointBackgroundColor: '#fbbf24',
          pointBorderColor: '#fff',
          borderWidth: 2,
        },
      ],
    }),
    [attrs.strength, attrs.agility, attrs.endurance, attrs.vitality]
  );

  const radarOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
      },
      scales: {
        r: {
          beginAtZero: true,
          suggestedMax: Math.max(20, attrs.strength, attrs.agility, attrs.endurance, attrs.vitality) + 4,
          grid: { color: 'rgba(148, 163, 184, 0.14)' },
          angleLines: { color: 'rgba(148, 163, 184, 0.14)' },
          pointLabels: { color: '#e2e8f0', font: { size: 12, weight: '600' } },
          ticks: { backdropColor: 'transparent', color: '#94a3b8', stepSize: 5 },
        },
      },
    }),
    [attrs.strength, attrs.agility, attrs.endurance, attrs.vitality]
  );

  if (isLoading) return <div className="rpg-page"><LoadingState message="Loading Hero Sheet..." /></div>;
  if (error) return <div className="rpg-page"><ErrorState message={error} onRetry={loadHero} /></div>;
  if (!hero) return null;

  const attrList = [
    { key: 'strength', label: 'Strength', value: attrs.strength, color: '#f97316', icon: <FaDumbbell /> },
    { key: 'agility', label: 'Agility', value: attrs.agility, color: '#38bdf8', icon: <FaWind /> },
    { key: 'endurance', label: 'Endurance', value: attrs.endurance, color: '#a855f7', icon: <FaRunning /> },
    { key: 'vitality', label: 'Vitality', value: attrs.vitality, color: '#10b981', icon: <FaHeartbeat /> },
  ];

  const unlockedCount = (hero.achievements || []).filter((a) => a.unlocked).length;

  return (
    <div className="rpg-page">
      <div className="rpg-page-header">
        <div>
          <h1 className="rpg-page-title">Hero Profile</h1>
          <p className="rpg-page-subtitle">RPG character progression earned from your real-world consistency.</p>
        </div>
        <div className="rpg-item-actions">
          <button
            type="button"
            className="rpg-btn rpg-btn-ghost rpg-btn-sm"
            onClick={() => {
              const url = `${window.location.origin}/profile/${hero.username}`;
              if (navigator.clipboard) {
                navigator.clipboard
                  .writeText(url)
                  .then(() => toast.success('Public hero link copied!'))
                  .catch(() => toast.error('Unable to copy link.'));
              }
            }}
          >
            <FaCopy /> Copy Share Link
          </button>
          <Link to={`/profile/${hero.username}`} className="rpg-btn rpg-btn-ghost rpg-btn-sm">
            <FaShareAlt /> Public Card
          </Link>
          <Link to="/dashboard/setting" className="rpg-btn rpg-btn-secondary rpg-btn-sm">
            <FaCog /> Edit Hero
          </Link>
        </div>
      </div>

      {/* Hero Identity & Progression */}
      <div className="rpg-grid-2">
        <section className="rpg-card rpg-card--featured" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem', flexWrap: 'wrap' }}>
            <img
              src={hero.profilePicture || DefaultAvatar}
              alt={hero.name}
              style={{
                width: 84,
                height: 84,
                borderRadius: '18px',
                objectFit: 'cover',
                border: '2px solid var(--rpg-border-strong)',
              }}
            />
            <div>
              <span className="rpg-badge purple" style={{ marginBottom: '0.4rem' }}>
                <FaShieldAlt /> Level {hero.level} &middot; {hero.title}
              </span>
              <h2 style={{ fontSize: '1.45rem', fontWeight: 800 }}>{hero.name}</h2>
              <p className="rpg-kpi-meta">@{hero.username}</p>
            </div>
          </div>

          {hero.bio && <p style={{ fontSize: '0.92rem', color: 'var(--rpg-text-secondary)' }}>{hero.bio}</p>}

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '0.4rem' }}>
              <span style={{ color: 'var(--rpg-text-secondary)' }}>Level {hero.level} Progress</span>
              <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{hero.xpIntoLevel} / {hero.xpRequiredForNext} XP</strong>
            </div>
            <div className="rpg-progress-track lg">
              <div className="rpg-progress-fill" style={{ width: `${hero.progressPercent}%` }} />
            </div>
          </div>

          <div className="rpg-hero-stats-pair">
            <div className="rpg-mini-stat">
              <span className="rpg-mini-stat-label">
                <span>Total XP</span>
                <FaBolt style={{ color: 'var(--rpg-primary-light)' }} />
              </span>
              <span className="rpg-mini-stat-value" style={{ color: 'var(--rpg-primary-light)' }}>{hero.XP}</span>
            </div>
            <div className="rpg-mini-stat">
              <span className="rpg-mini-stat-label">
                <span>Coins</span>
                <FaCoins style={{ color: 'var(--rpg-gold)' }} />
              </span>
              <span className="rpg-mini-stat-value" style={{ color: 'var(--rpg-gold)' }}>{hero.coins}</span>
            </div>
          </div>

          <div className="rpg-attr-grid">
            {attrList.map((attr) => (
              <div key={attr.key} className="rpg-attr-tile">
                <div>
                  <div className="rpg-attr-name">{attr.label}</div>
                  <div className="rpg-attr-val" style={{ color: attr.color }}>{attr.value}</div>
                </div>
                <div
                  className="rpg-item-icon"
                  style={{ background: `${attr.color}20`, color: attr.color }}
                >
                  {attr.icon}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Hero Attributes Radar Chart */}
        <section className="rpg-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="rpg-card-header">
              <h2 className="rpg-card-title">Hero Attributes Radar</h2>
              <span className="rpg-badge muted">Game Progression</span>
            </div>
            <div className="rpg-chart-wrap" style={{ height: 280 }}>
              <Radar data={radarData} options={radarOptions} />
            </div>
          </div>
          <div className="rpg-hero-totals">
            <div>
              <div className="rpg-hero-total-num">{hero.totals?.activities || 0}</div>
              <div className="rpg-kpi-meta">Workouts</div>
            </div>
            <div>
              <div className="rpg-hero-total-num">{hero.totals?.minutes || 0} min</div>
              <div className="rpg-kpi-meta">Total Time</div>
            </div>
            <div>
              <div className="rpg-hero-total-num">{hero.totals?.distance || 0} km</div>
              <div className="rpg-kpi-meta">Distance</div>
            </div>
            <div>
              <div className="rpg-hero-total-num">{hero.totals?.bossesDefeated || 0}</div>
              <div className="rpg-kpi-meta">Bosses</div>
            </div>
          </div>
        </section>
      </div>

      {/* Achievements */}
      <section className="rpg-card">
        <div className="rpg-card-header">
          <h2 className="rpg-card-title">
            <FaTrophy style={{ color: 'var(--rpg-gold)' }} /> Achievements
          </h2>
          <span className="rpg-badge gold">
            {unlockedCount} / {(hero.achievements || []).length} Unlocked
          </span>
        </div>

        <div className="rpg-grid-3">
          {(hero.achievements || []).map((ach) => (
            <div
              key={ach.id}
              className={`rpg-achievement-card ${ach.unlocked ? 'unlocked' : ''}`}
            >
              <div className="rpg-item-main">
                <div
                  className="rpg-item-icon"
                  style={{
                    background: ach.unlocked ? 'var(--rpg-gold-soft)' : 'rgba(148, 163, 184, 0.12)',
                    color: ach.unlocked ? 'var(--rpg-gold)' : 'var(--rpg-text-muted)',
                  }}
                >
                  {ach.unlocked ? <FaTrophy /> : <FaLock />}
                </div>
                <div>
                  <div className="rpg-item-title">{ach.title}</div>
                  <div className="rpg-item-meta">{ach.description}</div>
                </div>
              </div>
              <span className={`rpg-badge ${ach.unlocked ? 'green' : 'muted'}`}>
                {ach.unlocked ? 'Unlocked' : 'Locked'}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
