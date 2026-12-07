import React, { useEffect, useState, useCallback, lazy, Suspense } from 'react';
import { useNavigate, Routes, Route, useLocation } from 'react-router-dom';

import './Css/Dashboard/Dashboard.css';
import Loading from '../img/Loading.svg';

import Sidebar from './Dashboard/Sidebar';
import Navbar from './Dashboard/Navbar';
import RouteErrorBoundary from './Tools/RouteErrorBoundary';
import { LoadingState } from './Dashboard/StateFeedback';

import {
  fetchDashboardData,
  logoutUser,
  listSupportTickets,
  adminListSupportTickets,
} from '../api';

const DashboardHome = lazy(() => import('./Dashboard/DashboardHome'));
const Activities = lazy(() => import('./Dashboard/Activities'));
const Quests = lazy(() => import('./Dashboard/Quests'));
const AiCompanion = lazy(() => import('./Dashboard/AiCompanion'));
const Hero = lazy(() => import('./Dashboard/Hero'));
const SupportChat = lazy(() => import('./Dashboard/SupportChat'));
const MyProfile = lazy(() => import('./Dashboard/MyProfile'));
const Setting = lazy(() => import('./Dashboard/Setting'));
const AdminIntegrations = lazy(() => import('./Dashboard/AdminIntegrations'));

const Dashboard = ({ setIsAuthenticated }) => {
  const [userData, setUserData] = useState(null);
  const [unreadSupportCount, setUnreadSupportCount] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();

  const refreshUnreadSupport = useCallback(async (role) => {
    try {
      const res =
        role === 'admin'
          ? await adminListSupportTickets()
          : await listSupportTickets();
      setUnreadSupportCount(Number(res.data?.unreadCount) || 0);
    } catch {
      // Non-blocking: ignore unread badge errors so dashboard navigation never breaks
    }
  }, []);

  const refreshUserData = useCallback(async () => {
    try {
      const response = await fetchDashboardData();
      if (response.status === 200) {
        setUserData(response.data);
        setIsAuthenticated(true);
        refreshUnreadSupport(response.data?.role);
      } else {
        setIsAuthenticated(false);
        navigate('/login');
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
      setIsAuthenticated(false);
      navigate('/login');
    }
  }, [navigate, setIsAuthenticated, refreshUnreadSupport]);

  useEffect(() => {
    refreshUserData();
  }, [refreshUserData]);

  // Periodically sync unread support badge when tab is visible
  useEffect(() => {
    if (!userData) return undefined;
    let timerId = null;

    const tick = () => {
      if (!document.hidden) {
        refreshUnreadSupport(userData.role);
      }
    };

    const start = () => {
      if (timerId === null && !document.hidden) {
        timerId = setInterval(tick, 30000);
      }
    };
    const stop = () => {
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else {
        tick();
        start();
      }
    };

    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [userData, refreshUnreadSupport]);

  const handleLogout = useCallback(async () => {
    try {
      const response = await logoutUser();
      if (response.status === 200) {
        setIsAuthenticated(false);
        navigate('/login');
      }
    } catch (error) {
      if (error.response?.status === 401) {
        setIsAuthenticated(false);
        navigate('/login');
      } else {
        console.error('Logout failed:', error.message);
      }
    }
  }, [navigate, setIsAuthenticated]);

  if (!userData) {
    return (
      <div className="Loading">
        <img src={Loading} alt="Loading..." width={56} height={56} />
      </div>
    );
  }

  const showSidebarAndNavbar = location.pathname !== '/dashboard/profile';

  return (
    <div className={`dashboard ${!showSidebarAndNavbar ? 'no-sidebar' : ''}`}>
      {showSidebarAndNavbar && (
        <Sidebar
          handleLogout={handleLogout}
          unreadSupportCount={unreadSupportCount}
          userData={userData}
        />
      )}
      <div className={`main-content ${!showSidebarAndNavbar ? 'full-width' : ''}`}>
        {showSidebarAndNavbar && (
          <Navbar
            userData={userData}
            userName={userData.name}
            handleLogout={handleLogout}
            unreadSupportCount={unreadSupportCount}
          />
        )}
        <RouteErrorBoundary>
          <Suspense
            fallback={
              <div className="rpg-page">
                <LoadingState message="Loading section..." />
              </div>
            }
          >
            <Routes>
              <Route path="/" element={<DashboardHome onProgressionChange={refreshUserData} />} />
              <Route path="activities" element={<Activities onProgressionChange={refreshUserData} />} />
              <Route path="quests" element={<Quests onProgressionChange={refreshUserData} />} />
              <Route path="ai-companion" element={<AiCompanion />} />
              <Route path="hero" element={<Hero />} />
              <Route
                path="support"
                element={
                  <SupportChat
                    userData={userData}
                    onUnreadCountChange={setUnreadSupportCount}
                  />
                }
              />
              <Route path="profile" element={<MyProfile handleLogout={handleLogout} />} />
              <Route path="reward" element={<Quests onProgressionChange={refreshUserData} />} />
              <Route path="setting" element={<Setting onUserUpdated={refreshUserData} />} />
              <Route path="admin-config" element={<AdminIntegrations userData={userData} />} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </div>
    </div>
  );
};

export default Dashboard;
