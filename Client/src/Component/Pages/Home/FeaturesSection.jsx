import React from 'react';
import { FaSkull, FaRobot, FaChartBar } from 'react-icons/fa';
import FitnessTracking from '../../../img/FitnessTracking.webp';
import ImmersiveQuests from '../../../img/ImmersiveQuests.webp';
import CustomizableAvatar from '../../../img/CustomizableAvatar.webp';

const FeaturesSection = () => {
  return (
    <section className="features">
      <div className="features-container">
        <h2>Key Features</h2>
        <div className="feature-list">
          <div className="feature">
            <img src={ImmersiveQuests} alt="Daily and Weekly Quests" width={96} height={96} loading="lazy" decoding="async" />
            <h3>Daily &amp; Weekly Quests</h3>
            <p>
              Complete targeted walking, distance, and strength milestones to earn bonus XP and
              coins with single-claim server progression.
            </p>
          </div>
          <div className="feature">
            <img src={FitnessTracking} alt="Manual Fitness Tracking" width={96} height={96} loading="lazy" decoding="async" />
            <h3>Activity Tracking &amp; Timer</h3>
            <p>
              Log walking, running, cycling, strength, yoga, HIIT, or custom sessions with an
              optional built-in workout timer and history filters.
            </p>
          </div>
          <div className="feature">
            <img src={CustomizableAvatar} alt="Hero Profile and Attributes" width={96} height={96} loading="lazy" decoding="async" />
            <h3>Hero Sheet &amp; Attributes</h3>
            <p>
              Grow your Strength, Agility, Endurance, and Vitality as you level up, unlock
              achievements, and customize your shareable hero profile.
            </p>
          </div>
          <div className="feature">
            <div className="feature-icon-badge" aria-hidden="true">
              <FaSkull />
            </div>
            <h3>Weekly Boss Raids</h3>
            <p>
              Every eligible workout deals XP damage to a rotating weekly raid boss. Defeat the
              boss before the week ends to claim its bounty.
            </p>
          </div>
          <div className="feature">
            <div className="feature-icon-badge" aria-hidden="true">
              <FaRobot />
            </div>
            <h3>AI Companion Insights</h3>
            <p>
              Review grounded weekly summaries, week-over-week comparisons, and gentle suggestions
              computed directly from your real workout logs.
            </p>
          </div>
          <div className="feature">
            <div className="feature-icon-badge" aria-hidden="true">
              <FaChartBar />
            </div>
            <h3>Visual Progress &amp; Support</h3>
            <p>
              Visualize weekly duration bars, activity distribution, 84-day consistency heatmaps,
              and reach the team anytime via in-app Support Chat.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default FeaturesSection;
