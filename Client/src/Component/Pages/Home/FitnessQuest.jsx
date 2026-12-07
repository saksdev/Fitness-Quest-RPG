import React from 'react';
import { Link } from 'react-router-dom';
import FitnessQuestImg from '../../../img/FitnessQuest.webp';

const FitnessQuest = ({ isAuthenticated = false }) => {
  return (
    <section className="fitness-quest">
      <div className="container">
        <div className="image">
          <img src={FitnessQuestImg} alt="Fitness Quest Adventure" width={500} height={500} loading="lazy" decoding="async" />
        </div>
        <div className="content">
          <h2>Embark on Your Fitness Quest</h2>
          <p>
            Track real-world activities, celebrate every workout with XP and coin rewards, and
            turn daily consistency into long-term hero progression.
          </p>
          <Link to={isAuthenticated ? '/dashboard' : '/signup'} className="btn btn-primary">
            {isAuthenticated ? 'Open Dashboard' : 'Join the Quest'}
          </Link>
        </div>
      </div>
    </section>
  );
};

export default FitnessQuest;
