import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import Navigation from './MainNavbar';
import { forgotPassword } from '../api';
import './Css/auth.css';

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const response = await forgotPassword(email);
      toast.success(response.data?.data || 'Password reset email sent');
      setEmail('');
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
          <h2>Forgot Password</h2>
          <p className="auth-sub">Enter your email and we will send you a password reset link.</p>
          <form onSubmit={handleSubmit}>
            <div className="forgot-input">
              <label htmlFor="email">Email</label>
              <input
                type="email"
                id="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={isLoading}>
              {isLoading ? 'Sending...' : 'Send Reset Link'}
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

export default ForgotPassword;
