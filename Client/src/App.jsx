import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { checkAuth } from './api';
import './App.css';

import HomePage from './Component/Pages/HomePage';
import ProtectedRoute from './Component/Tools/ProtectedRoute';
import RouteErrorBoundary from './Component/Tools/RouteErrorBoundary';
import LoadingImg from './img/Loading.svg';

const Signup = lazy(() => import('./Component/Signup'));
const Login = lazy(() => import('./Component/Login'));
const Features = lazy(() => import('./Component/Pages/Features'));
const About = lazy(() => import('./Component/Pages/About'));
const NotFound = lazy(() => import('./Component/Pages/NotFound'));
const Dashboard = lazy(() => import('./Component/UserDashboard'));
const ForgotPassword = lazy(() => import('./Component/ForgotPassword'));
const ResetPassword = lazy(() => import('./Component/ResetPassword'));
const PublicProfile = lazy(() => import('./Component/PublicProfile'));

function AppLoader() {
  return (
    <div className="loading" role="status" aria-label="Loading application">
      <img src={LoadingImg} alt="Loading..." width={68} height={68} />
    </div>
  );
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const checkUserAuth = async () => {
      try {
        const response = await checkAuth({ signal: controller.signal });
        if (response.status === 200) {
          setIsAuthenticated(true);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setIsAuthenticated(false);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    checkUserAuth();
    return () => controller.abort();
  }, []);

  if (isLoading) {
    return <AppLoader />;
  }

  return (
    <>
      <Toaster position="top-right" reverseOrder={false} />
      <RouteErrorBoundary>
        <Suspense fallback={<AppLoader />}>
          <Routes>
            <Route path="/" element={<HomePage isAuthenticated={isAuthenticated} />} />
            <Route path="/signup" element={<Signup isAuthenticated={isAuthenticated} />} />
            <Route
              path="/login"
              element={<Login setIsAuthenticated={setIsAuthenticated} isAuthenticated={isAuthenticated} />}
            />
            <Route path="/features" element={<Features isAuthenticated={isAuthenticated} />} />
            <Route path="/about" element={<About isAuthenticated={isAuthenticated} />} />
            <Route
              path="/dashboard/*"
              element={
                <ProtectedRoute isAuthenticated={isAuthenticated}>
                  <Dashboard setIsAuthenticated={setIsAuthenticated} />
                </ProtectedRoute>
              }
            />
            <Route path="/profile/:username" element={<PublicProfile />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password/:token" element={<ResetPassword />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
    </>
  );
}

export default App;
