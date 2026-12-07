import React from 'react';
import { Link } from 'react-router-dom';
import fitnessQuestImage from '../../../img/FitnessQuestRPG.webp';

const HeroSection = ({ isAuthenticated = false }) => {
  return (
    <section className="section1">
      <div className="hero-section">
        <div className="hero-content-container">
          <div className="hero-content">
            <span className="hero-eyebrow">Gamified Fitness Tracking</span>
            <h1>Earn Rewards and Level Up Your Fitness</h1>
            <p className="hero-description">
              Turn real-world workouts into an RPG adventure. Log activities, earn XP and coins,
              complete daily and weekly quests, battle raid bosses, and track consistency.
            </p>
            <div className="cta-buttons">
              <Link to={isAuthenticated ? '/dashboard' : '/signup'} className="btn btn-primary">
                {isAuthenticated ? 'Go to Dashboard' : 'Sign Up Now'}
              </Link>
              <Link to="/features" className="btn btn-secondary">
                Explore Features
              </Link>
            </div>
          </div>
        </div>
        <div className="hero-image">
          <img
            src={fitnessQuestImage}
            alt="Fitness Quest RPG"
            width={540}
            height={540}
            decoding="async"
            fetchpriority="high"
          />
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
