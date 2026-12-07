import React from 'react';
import { Link } from 'react-router-dom';
import creativity from '../../../img/Creativity.webp';

const CreativeRealm = () => {
  return (
    <section className="creative-realm">
      <div className="container">
        <div className="content">
          <h2>Build Momentum Every Day</h2>
          <p>
            Set your own daily active-minutes goal, watch your attributes grow on a balanced RPG
            radar chart, and stay consistent without overwhelming complexity.
          </p>
          <Link to="/features" className="btn btn-secondary">
            See All Features
          </Link>
        </div>
        <div className="image">
          <img src={creativity} alt="Fitness progression overview" width={500} height={500} loading="lazy" decoding="async" />
        </div>
      </div>
    </section>
  );
};

export default CreativeRealm;
