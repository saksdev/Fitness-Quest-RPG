import React from 'react';
import { Link } from 'react-router-dom';
import '../Css/Pages.css';
import Navigation from '../MainNavbar';

const AboutPage = ({ isAuthenticated = false }) => {
  return (
    <>
      <Navigation isAuthenticated={isAuthenticated} />
      <div className="pages-shell">
        <div className="about-container">
          <h1 className="pages-heading">About Fitness Quest RPG</h1>
          <div className="about-content">
            <div className="about-text">
              <p>
                Fitness Quest RPG combines straightforward real-world workout tracking with RPG
                progression so staying active feels rewarding and consistent.
              </p>
              <p>
                Log walks, runs, cycling, strength sessions, yoga, or HIIT workouts in seconds.
                The server validates each activity, calculates XP, coins, and attribute growth,
                and updates your daily quests, weekly quests, and weekly raid boss automatically.
              </p>
              <p>
                With interactive consistency charts, a grounded AI Companion for weekly summaries,
                optional Fitbit step syncing, and direct in-app Support Chat, Fitness Quest RPG
                keeps your fitness journey simple, transparent, and motivating.
              </p>
            </div>
          </div>
          <div className="about-cta">
            <Link to={isAuthenticated ? '/dashboard' : '/signup'} className="btn btn-primary">
              {isAuthenticated ? 'Go to Dashboard' : 'Sign Up Now'}
            </Link>
          </div>
        </div>
      </div>
    </>
  );
};

export default AboutPage;
