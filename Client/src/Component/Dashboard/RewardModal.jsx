import React from 'react';
import { FaCoins, FaBolt, FaTrophy, FaStar } from 'react-icons/fa';

export default function RewardModal({ rewardInfo, onClose }) {
  if (!rewardInfo) return null;

  const {
    title = 'Activity completed!',
    xpEarned = 0,
    coinsEarned = 0,
    attributeGains = {},
    leveledUp = false,
    newLevel,
    newlyUnlockedAchievements = [],
  } = rewardInfo;

  const attrEntries = Object.entries(attributeGains).filter(([, val]) => val > 0);

  return (
    <div className="rpg-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="reward-modal-title">
      <div className="rpg-modal rpg-reward-modal">
        <div className="rpg-reward-burst" aria-hidden="true">
          <FaStar />
        </div>
        <h3 id="reward-modal-title" className="rpg-reward-heading">{title}</h3>
        {leveledUp && (
          <div className="rpg-levelup-banner">
            Level Up! Reached Level {newLevel}
          </div>
        )}

        <div className="rpg-reward-pills">
          <div className="rpg-reward-pill xp">
            <FaBolt />
            <span>+{xpEarned} XP</span>
          </div>
          <div className="rpg-reward-pill coins">
            <FaCoins />
            <span>+{coinsEarned} Coins</span>
          </div>
        </div>

        {attrEntries.length > 0 && (
          <div className="rpg-reward-attrs">
            {attrEntries.map(([attr, val]) => (
              <span key={attr} className="rpg-attr-chip">
                +{val} {attr.charAt(0).toUpperCase() + attr.slice(1)}
              </span>
            ))}
          </div>
        )}

        {newlyUnlockedAchievements.length > 0 && (
          <div className="rpg-reward-achievements">
            <FaTrophy />
            <span>
              Unlocked {newlyUnlockedAchievements.length} new achievement
              {newlyUnlockedAchievements.length > 1 ? 's' : ''}!
            </span>
          </div>
        )}

        <button type="button" className="rpg-btn rpg-btn-primary rpg-btn-full" onClick={onClose}>
          Continue Adventure
        </button>
      </div>
    </div>
  );
}
