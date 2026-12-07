import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import '../Css/Dashboard/Sidebar.css';
import Logo from '../../img/nav-logo.svg';
import { IoLogOutOutline, IoSettingsOutline } from 'react-icons/io5';
import { BiSolidDashboard } from 'react-icons/bi';
import { FaRunning, FaScroll, FaRobot, FaShieldAlt, FaHeadset, FaKey } from 'react-icons/fa';

const Sidebar = ({ handleLogout, unreadSupportCount = 0, userData = null }) => {
  const location = useLocation();
  const isAdminUser = userData?.role === 'admin';

  const primaryItems = [
    { icon: <BiSolidDashboard />, text: 'Home', link: '/dashboard' },
    { icon: <FaRunning />, text: 'Activities', link: '/dashboard/activities' },
    { icon: <FaScroll />, text: 'Quests', link: '/dashboard/quests' },
    { icon: <FaRobot />, text: 'AI Companion', link: '/dashboard/ai-companion' },
    { icon: <FaShieldAlt />, text: 'Hero', link: '/dashboard/hero' },
  ];

  const isActive = (link) => {
    if (link === '/dashboard') {
      return location.pathname === '/dashboard' || location.pathname === '/dashboard/';
    }
    return location.pathname.startsWith(link);
  };

  return (
    <aside className="sidebar" aria-label="Dashboard Navigation">
      <div className="head">
        <Link to="/dashboard" className="user-img">
          <img src={Logo} alt="Fitness Quest RPG" width={38} height={38} />
          <div className="sidebar-brand-group">
            <span className="sidebar-brand-text">Fitness Quest</span>
            <span className="sidebar-brand-tag">RPG Edition</span>
          </div>
        </Link>
      </div>

      <nav className="menu">
        <div className="sidebar-section-label">Adventure</div>
        <ul>
          {primaryItems.map((item) => (
            <li key={item.link} className={isActive(item.link) ? 'active' : ''}>
              <Link to={item.link}>
                <span className="sidebar-icon">{item.icon}</span>
                <span className="text">{item.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="sidebar-footer menu">
        <div className="sidebar-section-label">Account</div>
        <ul>
          <li className={isActive('/dashboard/support') ? 'active' : ''}>
            <Link to="/dashboard/support">
              <span className="sidebar-icon"><FaHeadset /></span>
              <span className="text" style={{ flex: 1 }}>Support</span>
              {unreadSupportCount > 0 && (
                <span className="sidebar-badge">{unreadSupportCount}</span>
              )}
            </Link>
          </li>
          {isAdminUser && (
            <li className={isActive('/dashboard/admin-config') ? 'active' : ''}>
              <Link to="/dashboard/admin-config">
                <span className="sidebar-icon"><FaKey /></span>
                <span className="text">Admin Keys</span>
              </Link>
            </li>
          )}
          <li className={isActive('/dashboard/setting') ? 'active' : ''}>
            <Link to="/dashboard/setting">
              <span className="sidebar-icon"><IoSettingsOutline /></span>
              <span className="text">Settings</span>
            </Link>
          </li>
          <li className="logout-menu">
            <button
              type="button"
              className="logout"
              onClick={handleLogout}
            >
              <span className="sidebar-icon"><IoLogOutOutline /></span>
              <span className="text">Logout</span>
            </button>
          </li>
        </ul>
      </div>
    </aside>
  );
};

export default Sidebar;
