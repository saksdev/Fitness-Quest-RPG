import React from 'react';
import { Link } from 'react-router-dom';

const Footer = () => {
  return (
    <footer>
      <div className="footer-content">
        <div className="footer-brand">
          <strong>Fitness Quest RPG</strong>
          <span>Turn real-world fitness into an adventure.</span>
        </div>
        <div className="footer-links">
          <Link to="/">Home</Link>
          <Link to="/features">Features</Link>
          <Link to="/about">About</Link>
          <Link to="/dashboard/support">Support</Link>
          <Link to="/signup">Sign Up</Link>
        </div>
      </div>
      <div className="footer-bottom">
        <p>&copy; {new Date().getFullYear()} Fitness Quest RPG. All rights reserved.</p>
      </div>
    </footer>
  );
};

export default Footer;
