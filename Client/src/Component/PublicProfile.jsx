import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import LoadingImg from '../img/Loading.svg';
import DefaultAvatar from '../img/proifle-icon.webp';
import Logo from '../img/nav-logo.svg';
import { BsTwitterX } from 'react-icons/bs';
import {
  FaShieldAlt,
  FaBolt,
  FaCoins,
  FaTrophy,
  FaShareAlt,
  FaCheck,
  FaDumbbell,
  FaWind,
  FaRunning,
  FaHeartbeat,
  FaCalendarAlt,
  FaArrowRight,
} from 'react-icons/fa';
import Navigation from './MainNavbar';
import { getPublicProfile } from '../api';
import './Css/PublicProfile.css';

function sanitizeExternalUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

function formatJoinedDate(iso) {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function PublicProfile() {
  const { username } = useParams();

  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const fetchPublicProfile = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await getPublicProfile(username);
      if (response.data.success) {
        setProfile(response.data.data);
        setError(null);
      } else {
        throw new Error(response.data.message || 'Failed to fetch profile');
      }
    } catch (err) {
      if (err.response) {
        setError(err.response.data.message || 'Failed to load public profile');
      } else if (err.request) {
        setError('No response from server');
      } else {
        setError('Error setting up the request');
      }
    } finally {
      setIsLoading(false);
    }
  }, [username]);

  useEffect(() => {
    fetchPublicProfile();
  }, [fetchPublicProfile]);

  const safeTwitterUrl = sanitizeExternalUrl(profile?.twitter);

  const handleTwitterClick = () => {
    if (safeTwitterUrl) {
      window.open(safeTwitterUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleShareProfile = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${profile.name} (@${profile.username}) — Fitness Quest RPG`,
          text: `Check out ${profile.name}'s Level ${profile.level} RPG fitness hero card!`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success('Hero profile link copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Unable to copy link.');
    }
  };

  if (isLoading) {
    return (
      <div className="loading" role="status" aria-label="Loading public hero profile">
        <img src={LoadingImg} alt="Loading..." width={68} height={68} />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <>
        <Navigation />
        <div className="public-profile public-profile--empty">
          <div className="public-profile__error-card">
            <img src={Logo} alt="Fitness Quest RPG" width={48} height={48} className="public-profile__error-crest" />
            <h2>Hero Not Found</h2>
            <p>{error || 'Profile not found'}</p>
            <Link to="/" className="btn btn-primary">Return Home</Link>
          </div>
        </div>
      </>
    );
  }

  const attrs = profile.attributes || {
    strength: 10,
    agility: 10,
    endurance: 10,
    vitality: 10,
  };
  const maxAttr = Math.max(20, attrs.strength, attrs.agility, attrs.endurance, attrs.vitality);
  const attrItems = [
    { key: 'strength', label: 'Strength', value: attrs.strength, color: '#f97316', icon: <FaDumbbell /> },
    { key: 'agility', label: 'Agility', value: attrs.agility, color: '#38bdf8', icon: <FaWind /> },
    { key: 'endurance', label: 'Endurance', value: attrs.endurance, color: '#a855f7', icon: <FaRunning /> },
    { key: 'vitality', label: 'Vitality', value: attrs.vitality, color: '#10b981', icon: <FaHeartbeat /> },
  ];

  const unlockedAchievements = Array.isArray(profile.achievements) ? profile.achievements : [];
  const totalAchievementsCount = profile.totalAchievementsCount || 7;
  const joinedLabel = formatJoinedDate(profile.joinedAt);
  const rankTitle = profile.title || profile.description || 'Novice Adventurer';
  const progressPercent = Number.isFinite(profile.progressPercent) ? profile.progressPercent : 0;

  return (
    <>
      <Navigation />
      <main className="public-profile">
        <article className="public-profile__card">
          <div className="public-profile__banner">
            <div className="public-profile__brand-pill">
              <img src={Logo} alt="" width={20} height={20} />
              <span>Fitness Quest Hero Card</span>
            </div>
            <div className="public-profile__banner-actions">
              {safeTwitterUrl && (
                <button
                  type="button"
                  className="public-profile__action-btn"
                  onClick={handleTwitterClick}
                  aria-label="Visit X/Twitter profile"
                >
                  <BsTwitterX />
                  <span>Profile</span>
                </button>
              )}
              <button
                type="button"
                className="public-profile__action-btn public-profile__action-btn--primary"
                onClick={handleShareProfile}
              >
                {copied ? <FaCheck /> : <FaShareAlt />}
                <span>{copied ? 'Copied!' : 'Share Card'}</span>
              </button>
            </div>
          </div>

          <div className="public-profile__hero-row">
            <div className="public-profile__avatar-wrap">
              <img
                src={profile.profilePicture || DefaultAvatar}
                alt={`${profile.name} avatar`}
                width={140}
                height={140}
              />
              <span className="public-profile__level-chip">
                <FaShieldAlt /> Lv {profile.level}
              </span>
            </div>

            <div className="public-profile__identity">
              <div className="public-profile__name">
                <h1>{profile.name}</h1>
                <span className="public-profile__handle">@{profile.username}</span>
              </div>

              <div className="public-profile__badges">
                <span className="public-profile__rank">{rankTitle}</span>
                {joinedLabel && (
                  <span className="public-profile__joined">
                    <FaCalendarAlt /> Joined {joinedLabel}
                  </span>
                )}
              </div>

              {profile.bio && (
                <p className="public-profile__bio">{profile.bio}</p>
              )}

              {Number.isFinite(profile.xpIntoLevel) && Number.isFinite(profile.xpRequiredForNext) && (
                <div className="public-profile__xp-box">
                  <div className="public-profile__xp-meta">
                    <span>Level {profile.level} Progress</span>
                    <strong>
                      {profile.xpIntoLevel} / {profile.xpRequiredForNext} XP ({progressPercent}%)
                    </strong>
                  </div>
                  <div className="public-profile__xp-track" aria-label={`Level ${profile.level} XP progress`}>
                    <div
                      className="public-profile__xp-fill"
                      style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="public-profile__kpi-grid">
            <div className="public-profile__kpi">
              <div className="public-profile__kpi-top">
                <span>Total XP</span>
                <FaBolt style={{ color: '#a855f7' }} />
              </div>
              <strong style={{ color: '#c4b5fd' }}>{profile.XP}</strong>
            </div>
            <div className="public-profile__kpi">
              <div className="public-profile__kpi-top">
                <span>Hero Level</span>
                <FaShieldAlt style={{ color: '#fbbf24' }} />
              </div>
              <strong style={{ color: '#fbbf24' }}>{profile.level}</strong>
            </div>
            <div className="public-profile__kpi">
              <div className="public-profile__kpi-top">
                <span>Coins Earned</span>
                <FaCoins style={{ color: '#f59e0b' }} />
              </div>
              <strong style={{ color: '#fcd34d' }}>{profile.coins ?? 0}</strong>
            </div>
            <div className="public-profile__kpi">
              <div className="public-profile__kpi-top">
                <span>Achievements</span>
                <FaTrophy style={{ color: '#34d399' }} />
              </div>
              <strong style={{ color: '#6ee7b7' }}>
                {unlockedAchievements.length} / {totalAchievementsCount}
              </strong>
            </div>
          </div>

          <div className="public-profile__lower-grid">
            <section className="public-profile__section">
              <h2 className="public-profile__section-title">RPG Attributes</h2>
              <div className="public-profile__attr-list">
                {attrItems.map((attr) => {
                  const pct = Math.min(100, Math.round((attr.value / maxAttr) * 100));
                  return (
                    <div key={attr.key} className="public-profile__attr-item">
                      <div className="public-profile__attr-head">
                        <span className="public-profile__attr-name" style={{ color: attr.color }}>
                          {attr.icon} {attr.label}
                        </span>
                        <strong>{attr.value}</strong>
                      </div>
                      <div className="public-profile__attr-track">
                        <div
                          className="public-profile__attr-fill"
                          style={{ width: `${pct}%`, background: attr.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="public-profile__section">
              <h2 className="public-profile__section-title">
                Unlocked Badges ({unlockedAchievements.length})
              </h2>
              {unlockedAchievements.length === 0 ? (
                <div className="public-profile__empty-badges">
                  <FaTrophy />
                  <p>No achievement badges unlocked yet — the adventure is just beginning.</p>
                </div>
              ) : (
                <div className="public-profile__badge-grid">
                  {unlockedAchievements.map((badge) => (
                    <div key={badge.id} className="public-profile__badge-card">
                      <div className="public-profile__badge-icon">
                        <FaTrophy />
                      </div>
                      <div>
                        <div className="public-profile__badge-title">{badge.title}</div>
                        <div className="public-profile__badge-desc">{badge.description}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <footer className="public-profile__footer">
            <span>Turn your real-world workouts into RPG quests and progression.</span>
            <Link to="/signup" className="public-profile__cta">
              Start Your Quest <FaArrowRight />
            </Link>
          </footer>
        </article>
      </main>
    </>
  );
}

export default PublicProfile;
