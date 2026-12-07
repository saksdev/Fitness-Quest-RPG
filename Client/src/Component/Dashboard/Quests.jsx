import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaSkull, FaCheckCircle, FaCoins, FaBolt, FaCalendarDay, FaCalendarWeek, FaPlus } from 'react-icons/fa';
import { getQuests, claimQuestReward, getCurrentBoss, claimBossReward } from '../../api';
import { LoadingState, ErrorState } from './StateFeedback';
import RewardModal from './RewardModal';

const QuestCard = React.memo(function QuestCard({ quest, onClaim, claimingId }) {
  const pct = Math.min(100, Math.round((quest.progress / quest.target) * 100));
  const isClaiming = claimingId === quest.questId;

  return (
    <div className={`rpg-list-item ${quest.completed ? 'completed' : ''}`}>
      <div style={{ flex: 1, minWidth: 210 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
          <span className="rpg-item-title">{quest.title}</span>
          {quest.claimed && (
            <span className="rpg-badge green">
              <FaCheckCircle /> Claimed
            </span>
          )}
        </div>
        <div className="rpg-item-meta" style={{ marginBottom: '0.55rem' }}>
          {quest.description}
        </div>
        <div className="rpg-progress-track" style={{ marginBottom: '0.35rem' }}>
          <div
            className={`rpg-progress-fill ${quest.completed ? 'green' : ''}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="rpg-field-hint" style={{ fontVariantNumeric: 'tabular-nums' }}>
          Progress: {quest.progress} / {quest.target} {quest.unit} ({pct}%)
        </div>
      </div>

      <div className="rpg-item-actions">
        <span className="rpg-badge purple"><FaBolt /> +{quest.xpReward} XP</span>
        <span className="rpg-badge gold"><FaCoins /> +{quest.coinReward}</span>
        {!quest.claimed && quest.completed && (
          <button
            type="button"
            className="rpg-btn rpg-btn-gold rpg-btn-sm"
            disabled={isClaiming}
            onClick={() => onClaim(quest)}
          >
            {isClaiming ? 'Claiming...' : 'Claim Reward'}
          </button>
        )}
      </div>
    </div>
  );
});

export default function Quests({ onProgressionChange }) {
  const [questData, setQuestData] = useState(null);
  const [boss, setBoss] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [claimingId, setClaimingId] = useState(null);
  const [claimingBoss, setClaimingBoss] = useState(false);
  const [rewardInfo, setRewardInfo] = useState(null);

  const loadAll = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [qRes, bRes] = await Promise.all([getQuests(), getCurrentBoss()]);
      setQuestData(qRes.data);
      setBoss(bRes.data.boss);
    } catch (err) {
      console.error('Failed to load quests:', err);
      setError('Unable to load quests and weekly boss. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleClaimQuest = async (quest) => {
    setClaimingId(quest.questId);
    try {
      const res = await claimQuestReward(quest.questId, quest.periodKey);
      toast.success(`Quest claimed! +${res.data.rewards.xpEarned} XP`);
      setRewardInfo({
        title: `Quest Completed: ${quest.title}`,
        ...res.data.rewards,
      });
      await loadAll();
      if (onProgressionChange) await onProgressionChange();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to claim quest reward.');
    } finally {
      setClaimingId(null);
    }
  };

  const handleClaimBoss = async () => {
    if (!boss) return;
    setClaimingBoss(true);
    try {
      const res = await claimBossReward(boss.weekKey);
      toast.success(`Boss defeated! +${res.data.rewards.xpEarned} XP`);
      setRewardInfo({
        title: `Defeated ${boss.bossName}!`,
        ...res.data.rewards,
      });
      await loadAll();
      if (onProgressionChange) await onProgressionChange();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to claim boss reward.');
    } finally {
      setClaimingBoss(false);
    }
  };

  if (isLoading) return <div className="rpg-page"><LoadingState message="Loading Quests & Raid Boss..." /></div>;
  if (error) return <div className="rpg-page"><ErrorState message={error} onRetry={loadAll} /></div>;

  const bossPct = boss ? Math.min(100, Math.round((boss.damageDealt / boss.maxHp) * 100)) : 0;
  const remainingHp = boss ? Math.max(0, boss.maxHp - boss.damageDealt) : 0;

  return (
    <div className="rpg-page">
      <div className="rpg-page-header">
        <div>
          <h1 className="rpg-page-title">Quests &amp; Boss Raid</h1>
          <p className="rpg-page-subtitle">
            Complete real-world workouts to finish daily quests, weekly milestones, and defeat the weekly boss.
          </p>
        </div>
        <Link to="/dashboard/activities" className="rpg-btn rpg-btn-primary">
          <FaPlus /> Log Workout
        </Link>
      </div>

      {/* Weekly Boss Challenge */}
      {boss && (
        <section className={`rpg-card ${boss.defeated ? 'rpg-card--boss-defeated' : 'rpg-card--boss'}`}>
          <div className="rpg-card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <div
                className="rpg-item-icon"
                style={{
                  width: 48,
                  height: 48,
                  background: boss.defeated ? 'var(--rpg-green-soft)' : 'rgba(249, 115, 22, 0.16)',
                  color: boss.defeated ? 'var(--rpg-green)' : '#fb923c',
                  fontSize: '1.3rem',
                }}
              >
                <FaSkull />
              </div>
              <div>
                <h2 className="rpg-card-title">
                  {boss.bossName} &mdash; {boss.bossTitle}
                </h2>
                <p className="rpg-page-subtitle" style={{ marginTop: '0.15rem' }}>
                  Week {boss.weekKey} &middot; Eligible workouts deal damage equal to XP earned
                </p>
              </div>
            </div>
            <span className={`rpg-badge ${boss.defeated ? 'green' : 'gold'}`}>
              {boss.defeated ? 'Defeated' : `${remainingHp} HP left`}
            </span>
          </div>

          <div className="rpg-progress-track lg" style={{ marginBottom: '0.85rem' }}>
            <div className="rpg-progress-fill boss" style={{ width: `${bossPct}%` }} />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
            <span className="rpg-kpi-meta" style={{ fontVariantNumeric: 'tabular-nums' }}>
              Damage dealt: <strong>{boss.damageDealt}</strong> / {boss.maxHp} HP ({bossPct}%)
            </span>
            <div className="rpg-item-actions">
              <span className="rpg-badge purple"><FaBolt /> +{boss.xpReward} XP</span>
              <span className="rpg-badge gold"><FaCoins /> +{boss.coinReward} Coins</span>
              {boss.rewardClaimed ? (
                <span className="rpg-badge green"><FaCheckCircle /> Bounty Claimed</span>
              ) : boss.defeated ? (
                <button
                  type="button"
                  className="rpg-btn rpg-btn-gold rpg-btn-sm"
                  disabled={claimingBoss}
                  onClick={handleClaimBoss}
                >
                  {claimingBoss ? 'Claiming...' : 'Claim Boss Bounty'}
                </button>
              ) : null}
            </div>
          </div>
        </section>
      )}

      {/* Daily & Weekly Quests */}
      <div className="rpg-grid-2">
        <section className="rpg-card">
          <div className="rpg-card-header">
            <h2 className="rpg-card-title">
              <FaCalendarDay style={{ color: 'var(--rpg-primary-light)' }} /> Daily Quests
            </h2>
            <span className="rpg-badge purple">{questData?.dayKey}</span>
          </div>
          <div className="rpg-list">
            {(questData?.daily || []).map((q) => (
              <QuestCard
                key={q.questId}
                quest={q}
                onClaim={handleClaimQuest}
                claimingId={claimingId}
              />
            ))}
          </div>
        </section>

        <section className="rpg-card">
          <div className="rpg-card-header">
            <h2 className="rpg-card-title">
              <FaCalendarWeek style={{ color: 'var(--rpg-gold)' }} /> Weekly Quests
            </h2>
            <span className="rpg-badge gold">{questData?.weekKey}</span>
          </div>
          <div className="rpg-list">
            {(questData?.weekly || []).map((q) => (
              <QuestCard
                key={q.questId}
                quest={q}
                onClaim={handleClaimQuest}
                claimingId={claimingId}
              />
            ))}
          </div>
        </section>
      </div>

      <RewardModal rewardInfo={rewardInfo} onClose={() => setRewardInfo(null)} />
    </div>
  );
}
