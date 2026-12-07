import React, { useState, useEffect } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import { BeatLoader } from 'react-spinners';

import './Css/auth.css';
import Logo from '../img/nav-logo.svg';
import SignupImg from '../img/Signup-img.webp';

import { FaUserAlt, FaEye, FaEyeSlash } from 'react-icons/fa';
import { MdMarkEmailUnread } from 'react-icons/md';
import { RiLockPasswordFill } from 'react-icons/ri';

import { signupUser } from '../api';

const Signup = ({ isAuthenticated }) => {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const navigate = useNavigate();

  const [isWideScreen, setIsWideScreen] = useState(window.innerWidth > 900);
  useEffect(() => {
    const handleResize = () => setIsWideScreen(window.innerWidth > 900);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const initialValues = {
    username: '',
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  };

  const SignupSchema = Yup.object({
    username: Yup.string()
      .trim()
      .min(2, 'Username must be at least 2 characters')
      .max(25, 'Username must be at most 25 characters')
      .matches(/^[a-zA-Z0-9_.-]+$/, 'Only letters, numbers, _, ., and - are allowed')
      .required('Username is required'),
    name: Yup.string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(30, 'Name must be at most 30 characters')
      .required('Name is required'),
    email: Yup.string().trim().email('Invalid email format').required('Email is required'),
    password: Yup.string()
      .min(8, 'Password must be at least 8 characters')
      .required('Password is required'),
    confirmPassword: Yup.string()
      .required('Please confirm your password')
      .oneOf([Yup.ref('password'), null], 'Your passwords do not match'),
  });

  const { values, errors, touched, handleBlur, handleChange, handleSubmit } = useFormik({
    initialValues,
    validationSchema: SignupSchema,
    onSubmit: async (formValues, action) => {
      setIsSubmitting(true);
      setServerError('');
      let isRedirecting = false;
      try {
        const payload = {
          ...formValues,
          username: formValues.username.trim(),
          name: formValues.name.trim(),
          email: formValues.email.trim().toLowerCase(),
        };
        const response = await signupUser(payload);
        if (response.status === 201) {
          isRedirecting = true;
          toast.success(response.data.message);
          action.resetForm();
          setTimeout(() => navigate('/login'), 1200);
        } else {
          const msg = response.data?.message || 'Unable to create account';
          setServerError(msg);
          toast.error(msg);
        }
      } catch (error) {
        const msg =
          error.response?.data?.message || 'An error occurred. Please try again later.';
        setServerError(msg);
        toast.error(msg);
      } finally {
        if (!isRedirecting) {
          setIsSubmitting(false);
        }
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
              <h2>Sign Up</h2>
              <p className="auth-sub">Create your hero and start leveling up</p>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="login-input">
                <p>
                  <span>Already have an account?</span>
                  <Link to="/login">Login</Link>
                </p>
                <div className="login-input-items">
                  <div>
                    <div className="form-input">
                      <div className="form-icon">
                        <FaUserAlt className="form-icon-img" />
                        <input
                          type="text"
                          placeholder="Username"
                          name="username"
                          value={values.username}
                          onChange={handleChange}
                          onBlur={handleBlur}
                        />
                      </div>
                    </div>
                    {errors.username && touched.username && <p className="Form-error">{errors.username}</p>}
                  </div>
                  <div>
                    <div className="form-input">
                      <div className="form-icon">
                        <FaUserAlt className="form-icon-img" />
                        <input
                          type="text"
                          placeholder="Name"
                          name="name"
                          value={values.name}
                          onChange={handleChange}
                          onBlur={handleBlur}
                        />
                      </div>
                    </div>
                    {errors.name && touched.name && <p className="Form-error">{errors.name}</p>}
                  </div>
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
                  <div>
                    <div className="form-input">
                      <div className="form-icon">
                        <RiLockPasswordFill className="form-icon-img" />
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          placeholder="Confirm Password"
                          name="confirmPassword"
                          value={values.confirmPassword}
                          onChange={handleChange}
                          onBlur={handleBlur}
                        />
                        {showConfirmPassword ? (
                          <FaEye className="Eyechange" onClick={() => setShowConfirmPassword(false)} />
                        ) : (
                          <FaEyeSlash className="Eyechange" onClick={() => setShowConfirmPassword(true)} />
                        )}
                      </div>
                    </div>
                    {errors.confirmPassword && touched.confirmPassword && (
                      <p className="Form-error">{errors.confirmPassword}</p>
                    )}
                  </div>
                </div>
                {serverError && (
                  <p className="Form-error" role="alert">
                    {serverError}
                  </p>
                )}
                <button className="btn btn-primary access-btn" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? <BeatLoader size={7} color="#fff" /> : 'Sign Up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
      {isWideScreen && (
        <div className="auth-image">
          <img src={SignupImg} alt="Signup" decoding="async" />
        </div>
      )}
    </div>
  );
};

export default Signup;
