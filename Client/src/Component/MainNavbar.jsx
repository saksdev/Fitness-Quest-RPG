import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MdCancel } from 'react-icons/md';
import Logo from '../img/nav-logo.svg';
import '../Component/Css/Navigation.css';

const ResponsiveNavbar = ({ isAuthenticated = false }) => {
  const [isVisible, setIsVisible] = useState(true);
  const [isChecked, setIsChecked] = useState(false);
  const [isWideScreen, setIsWideScreen] = useState(window.innerWidth >= 768);

  useEffect(() => {
    const handleResize = () => setIsWideScreen(window.innerWidth >= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const closeDrawer = () => setIsChecked(false);

  return (
    <header>
      {isVisible && (
        <div className="notification">
          <p>We are now in Beta!</p>
          <span
            role="button"
            tabIndex={0}
            aria-label="Dismiss announcement"
            onClick={() => setIsVisible(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setIsVisible(false);
            }}
          >
            <MdCancel />
          </span>
        </div>
      )}
      <div className="navbar">
        <div className="navbar-brand">
          <Link to="/" onClick={closeDrawer}>
            <img src={Logo} alt="Fitness Quest RPG" width={36} height={36} />
            <div className="navbar-brand-text">
              <span className="navbar-brand-title">Fitness Quest</span>
              <span className="navbar-brand-tag">RPG Edition</span>
            </div>
          </Link>
        </div>
        {isWideScreen ? (
          <div className="navbar-menu">
            <ul className="navbar-links">
              <li><Link to="/">Home</Link></li>
              <li><Link to="/features">Features</Link></li>
              <li><Link to="/about">About</Link></li>
              <li><Link to="/dashboard/support">Support</Link></li>
            </ul>
            <div className="navbar-auth">
              {isAuthenticated ? (
                <Link to="/dashboard" className="btn btn-primary">
                  Open Dashboard
                </Link>
              ) : (
                <>
                  <Link to="/login" className="btn btn-secondary">
                    Log In
                  </Link>
                  <Link to="/signup" className="btn btn-primary">
                    Sign Up
                  </Link>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="navbar-menu-2">
            <input
              className="hidden"
              id="drawer-input"
              type="checkbox"
              checked={isChecked}
              onChange={() => setIsChecked((c) => !c)}
            />
            <label htmlFor="drawer-input" className="drawer-open" aria-label="Toggle navigation menu">
              <span></span>
            </label>
            {isChecked && (
              <div className="nav-links-2">
                <Link to="/" onClick={closeDrawer}>Home</Link>
                <Link to="/features" onClick={closeDrawer}>Features</Link>
                <Link to="/about" onClick={closeDrawer}>About</Link>
                <Link to="/dashboard/support" onClick={closeDrawer}>Support</Link>
                {isAuthenticated ? (
                  <Link to="/dashboard" className="btn btn-primary" onClick={closeDrawer}>
                    Open Dashboard
                  </Link>
                ) : (
                  <>
                    <Link to="/login" className="btn btn-secondary" onClick={closeDrawer}>
                      Log In
                    </Link>
                    <Link to="/signup" className="btn btn-primary" onClick={closeDrawer}>
                      Sign Up
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};

export default ResponsiveNavbar;
