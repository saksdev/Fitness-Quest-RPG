import React, { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import Navigation from './MainNavbar';
import { resetPassword } from '../api';
import './Css/auth.css';

function ResetPassword() {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { token } = useParams();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      return toast.error('Password must be at least 8 characters');
    }
    if (newPassword !== confirmPassword) {
      return toast.error('Passwords do not match');
    }
    setIsLoading(true);
    try {
      const response = await resetPassword(token, newPassword);
      toast.success(response.data?.message || 'Password reset successful');
      navigate('/login');
    } catch (error) {
      toast.error(error.response?.data?.message || 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <Navigation />
      <div className="auth-standalone-wrapper">
        <div className="forgotPassword auth-card">
          <h2>Reset Password</h2>
          <p className="auth-sub">Choose a new password of at least 8 characters.</p>
          <form onSubmit={handleSubmit}>
            <div className="forgot-input">
              <label htmlFor="newPassword">New Password</label>
              <input
                type="password"
                id="newPassword"
                minLength={8}
                placeholder="At least 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div className="forgot-input">
              <label htmlFor="confirmPassword">Confirm Password</label>
              <input
                type="password"
                id="confirmPassword"
                minLength={8}
                placeholder="Repeat new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={isLoading}>
              {isLoading ? 'Resetting...' : 'Reset Password'}
            </button>
          </form>
          <div className="auth-footer-link">
            <Link to="/login">Back to Sign In</Link>
          </div>
        </div>
      </div>
    </>
  );
}

export default ResetPassword;
