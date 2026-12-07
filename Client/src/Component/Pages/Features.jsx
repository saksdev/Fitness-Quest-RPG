import React from 'react';
import { Link } from 'react-router-dom';
import Navigation from '../MainNavbar';
import '../Css/Pages.css';

const FeaturesPage = ({ isAuthenticated = false }) => {
  const features = [
    {
      title: 'Manual Activity Tracking',
      description:
        'Record Walking, Running, Cycling, Strength Training, Yoga, HIIT, or Other activities with tailored fields, an optional workout timer, filters, and full edit/delete consistency.',
    },
    {
      title: 'Server-Calculated XP, Coins & Levels',
      description:
        'Every logged workout calculates balanced XP, coins, and RPG attribute gains on the server so your hero level and rank title progress reliably.',
    },
    {
      title: 'Daily & Weekly Quests',
      description:
        'Stay motivated with daily and weekly quests such as 20-minute walks, daily goal completions, 10 km distance targets, and strength milestones.',
    },
    {
      title: 'Weekly Boss Challenges',
      description:
        'Your eligible workouts deal XP damage directly to the current Weekly Boss. Defeat it before the week resets to claim bonus XP and coins.',
    },
    {
      title: 'Hero Attributes & Achievements',
      description:
        'Track Strength, Agility, Endurance, and Vitality on a live radar chart, unlock achievements, and share your public hero card.',
    },
    {
      title: 'Grounded AI Companion',
      description:
        'Get clear weekly summaries, week-over-week comparisons, and gentle suggestions derived strictly from your recorded workout history.',
    },
    {
      title: 'Visual Analytics & Support Chat',
      description:
        'Inspect weekly duration bar charts, activity distribution doughnuts, 84-day consistency heatmaps, optional Fitbit step sync, and direct Support Chat with the team.',
    },
  ];

  return (
    <>
      <Navigation isAuthenticated={isAuthenticated} />
      <div className="pages-shell">
        <div className="features-container">
          <h1 className="pages-heading">Everything Built Into Fitness Quest RPG</h1>
          <p className="pages-subheading">
            Simple fitness tracking paired with meaningful RPG progression and grounded insights.
          </p>
          {features.map((feature, index) => (
            <div className="feature-card" key={index}>
              <h2 className="feature-title">{feature.title}</h2>
              <p className="feature-description">{feature.description}</p>
            </div>
          ))}
          <div className="about-cta">
            <Link to={isAuthenticated ? '/dashboard' : '/signup'} className="btn btn-primary">
              {isAuthenticated ? 'Open Dashboard' : 'Start Your Quest'}
            </Link>
          </div>
        </div>
      </div>
    </>
  );
};

export default FeaturesPage;
