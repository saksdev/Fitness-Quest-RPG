import React, { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { HiOutlineLogout } from 'react-icons/hi';
import { MdAccountCircle } from 'react-icons/md';
import { FaCoins, FaBolt, FaShieldAlt, FaHeadset, FaChevronDown } from 'react-icons/fa';
import { IoSettingsOutline } from 'react-icons/io5';

import '../Css/Dashboard/Navbar.css';
import logo from '../../img/nav-logo.svg';

const ROUTE_TITLES = [
  { match: '/dashboard/activities', label: 'Activities' },
  { match: '/dashboard/quests', label: 'Quests & Raid' },
  { match: '/dashboard/reward', label: 'Quests & Raid' },
  { match: '/dashboard/ai-companion', label: 'AI Companion' },
  { match: '/dashboard/hero', label: 'Hero Sheet' },
  { match: '/dashboard/support', label: 'Support Chat' },
  { match: '/dashboard/setting', label: 'Settings' },
  { match: '/dashboard/admin-config', label: 'Admin Keys' },
  { match: '/dashboard/profile', label: 'Hero Card' },
];

const Navbar = ({ userData, userName, handleLogout, unreadSupportCount = 0 }) => {
  const [dropdownVisible, setDropdownVisible] = useState(false);
  const dropdownRef = useRef(null);
  const avatarRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  const displayName = userData?.name || userName || 'Adventurer';
  const level = userData?.level ?? 1;
  const xp = userData?.XP ?? 0;
  const coins = userData?.coins ?? userData?.Points ?? 0;
  const avatarUrl = userData?.profilePicture || '';

  const toggleDropdown = () => {
    setDropdownVisible((prev) => !prev);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target) &&
        avatarRef.current &&
        !avatarRef.current.contains(event.target)
      ) {
        setDropdownVisible(false);
      }
    };

    const handleEsc = (event) => {
      if (event.key === 'Escape') {
        setDropdownVisible(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  useEffect(() => {
    setDropdownVisible(false);
  }, [location.pathname]);

  const isProfilePage = location.pathname === '/dashboard/profile';
  const currentSection =
    ROUTE_TITLES.find((r) => location.pathname.startsWith(r.match))?.label || 'Command Center';

  return (
    <header className="app-container">
      <div className="app-header">
        <div className="header-left">
          {isProfilePage ? (
            <button type="button" onClick={() => navigate(-1)} className="rpg-btn rpg-btn-ghost rpg-btn-sm">
              Back
            </button>
          ) : (
            <div className="header-left-group">
              <span className="header-route-label">{currentSection}</span>
              <div className="header-stats-strip">
                <span className="rpg-badge purple">
                  <FaShieldAlt /> Lv {level}
                </span>
                <span className="rpg-badge muted">
                  <FaBolt /> {xp} XP
                </span>
                <span className="rpg-badge gold">
                  <FaCoins /> {coins} Coins
                </span>
              </div>
            </div>
          )}
        </div>

        {isProfilePage && (
          <div className="header-center">
            <img
              src={logo}
              onClick={() => navigate('/dashboard')}
              alt="Fitness Quest"
              width={36}
              height={36}
              className="header-logo"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') navigate('/dashboard');
              }}
            />
          </div>
        )}

        <div className="header-right">
          <div className="profile-btn">
            <div
              className="profile-trigger"
              onClick={toggleDropdown}
              ref={avatarRef}
              aria-haspopup="true"
              aria-expanded={dropdownVisible}
              aria-label={
                unreadSupportCount > 0
                  ? `User menu (${unreadSupportCount} unread support message${unreadSupportCount === 1 ? '' : 's'})`
                  : 'User menu'
              }
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleDropdown();
                }
              }}
            >
              <span className="profile-username">
                <span className="profile-username-text">Hero: </span>
                {displayName}
              </span>
              <div
                className="header__avatar"
                style={avatarUrl ? { backgroundImage: `url(${avatarUrl})` } : undefined}
              >
                {unreadSupportCount > 0 && (
                  <span
                    className="navbar-unread-dot"
                    aria-label="Unread support messages"
                    title={`${unreadSupportCount} unread support message${unreadSupportCount === 1 ? '' : 's'}`}
                  />
                )}
              </div>
              <FaChevronDown className={`profile-chevron ${dropdownVisible ? 'open' : ''}`} />
            </div>

            {dropdownVisible && (
              <div className="dropdown" ref={dropdownRef}>
                <div className="dropdown__header">
                  <strong>{displayName}</strong>
                  <span>Level {level} Adventurer</span>
                </div>
                <ul className="dropdown__list">
                  <li className="dropdown__list-item">
                    <Link to="/dashboard/hero" className="dropdown__link">
                      <span className="dropdown__icon"><FaShieldAlt /></span>
                      <span>Hero Profile</span>
                    </Link>
                  </li>
                  <li className="dropdown__list-item">
                    <Link to="/dashboard/profile" className="dropdown__link">
                      <span className="dropdown__icon"><MdAccountCircle /></span>
                      <span>Share Profile</span>
                    </Link>
                  </li>
                  <li className="dropdown__list-item">
                    <Link to="/dashboard/support" className="dropdown__link">
                      <span className="dropdown__icon"><FaHeadset /></span>
                      <span style={{ flex: 1 }}>Support Chat</span>
                      {unreadSupportCount > 0 && (
                        <span className="rpg-badge gold" style={{ padding: '0.1rem 0.45rem', fontSize: '0.7rem' }}>
                          {unreadSupportCount}
                        </span>
                      )}
                    </Link>
                  </li>
                  <li className="dropdown__list-item">
                    <Link to="/dashboard/setting" className="dropdown__link">
                      <span className="dropdown__icon"><IoSettingsOutline /></span>
                      <span>Settings</span>
                    </Link>
                  </li>
                  <li
                    className="dropdown__list-item logout-item"
                    onClick={handleLogout}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && handleLogout) handleLogout();
                    }}
                  >
                    <span className="dropdown__icon"><HiOutlineLogout /></span>
                    <span>Log Out</span>
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
