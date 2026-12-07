import React, { useState, useEffect } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import { BeatLoader } from 'react-spinners';

import './Css/auth.css';
import Logo from '../img/nav-logo.svg';
import LoginImg from '../img/Login-img.webp';

import { MdMarkEmailUnread } from 'react-icons/md';
import { RiLockPasswordFill } from 'react-icons/ri';
import { FaEye, FaEyeSlash } from 'react-icons/fa';

import { loginUser } from '../api';

const Login = ({ setIsAuthenticated, isAuthenticated }) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const [isWideScreen, setIsWideScreen] = useState(window.innerWidth > 900);
  useEffect(() => {
    const handleResize = () => setIsWideScreen(window.innerWidth > 900);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const initialValues = {
    email: '',
    password: '',
  };

  const LoginSchema = Yup.object({
    email: Yup.string().email('Invalid email format').required('Email is required'),
    password: Yup.string().required('Password is required'),
  });

  const { values, errors, touched, handleBlur, handleChange, handleSubmit } = useFormik({
    initialValues,
    validationSchema: LoginSchema,
    onSubmit: async (formValues, { resetForm }) => {
      setIsSubmitting(true);
      try {
        const response = await loginUser(formValues);
        if (response.status === 200) {
          toast.success(response.data.message, { duration: 1500 });
          setIsAuthenticated(true);
          resetForm();
          navigate('/dashboard');
        } else {
          toast.error(response.data.message);
        }
      } catch (error) {
        toast.error(error.response?.data?.message || 'An error occurred. Please try again later.');
      } finally {
        setIsSubmitting(false);
      }
    },
  });

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="auth-container">
      <div className="auth-form-container">
        <div className="auth-form">
          <div className="auth-nav">
            <Link to="/" className="auth-brand-link">
              <img src={Logo} alt="Fitness Quest" className="auth-logo" width={38} height={38} />
              <div className="auth-brand-text">
                <span className="auth-brand-title">Fitness Quest</span>
                <span className="auth-brand-tag">RPG Edition</span>
              </div>
            </Link>
            <div className="nav-links"><Link to="/">Home</Link></div>
          </div>
          <div className="auth">
            <div>
              <h2>Sign In</h2>
              <p className="auth-sub">Continue your fitness adventure</p>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="login-input">
                <p>
                  <span>Don&apos;t have an account?</span>
                  <Link to="/signup">Register</Link>
                </p>
                <div className="login-input-items">
                  <div>
                    <div className="form-input">
                      <div className="form-icon">
                        <MdMarkEmailUnread className="form-icon-img" />
                        <input
                          type="email"
                          placeholder="Email"
                          name="email"
                          value={values.email}
                          onChange={handleChange}
                          onBlur={handleBlur}
                        />
                      </div>
                    </div>
                    {errors.email && touched.email && <p className="Form-error">{errors.email}</p>}
                  </div>
                  <div>
                    <div className="form-input">
                      <div className="form-icon">
                        <RiLockPasswordFill className="form-icon-img" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="Password"
                          name="password"
                          value={values.password}
                          onChange={handleChange}
                          onBlur={handleBlur}
                        />
                        {showPassword ? (
                          <FaEye className="Eyechange" onClick={() => setShowPassword(false)} />
                        ) : (
                          <FaEyeSlash className="Eyechange" onClick={() => setShowPassword(true)} />
                        )}
                      </div>
                    </div>
                    {errors.password && touched.password && <p className="Form-error">{errors.password}</p>}
                  </div>
                </div>
                <span className="forgot-password">
                  <Link to="/forgot-password">Forgot Password?</Link>
                </span>
                <button className="btn btn-primary access-btn" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? <BeatLoader size={7} color="#fff" /> : 'Access My Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
      {isWideScreen && (
        <div className="auth-image">
          <img src={LoginImg} alt="Login" decoding="async" />
        </div>
      )}
    </div>
  );
};

export default Login;
