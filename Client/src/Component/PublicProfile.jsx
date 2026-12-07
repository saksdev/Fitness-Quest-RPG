import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import LoadingImg from '../img/Loading.svg';
import DefaultAvatar from '../img/proifle-icon.webp';
import { BsTwitterX } from 'react-icons/bs';
import Navigation from './MainNavbar';
import { getPublicProfile } from '../api';
import './Css/PublicProfile.css';

function PublicProfile() {
  const { username } = useParams();

  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchPublicProfile = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await getPublicProfile(username);
      if (response.data.success) {
        setProfile(response.data.data);
        setError(null);
      } else {
        throw new Error(response.data.message || 'Failed to fetch profile');
      }
    } catch (err) {
      if (err.response) {
        setError(err.response.data.message || 'Failed to load public profile');
      } else if (err.request) {
        setError('No response from server');
      } else {
        setError('Error setting up the request');
      }
    } finally {
      setIsLoading(false);
    }
  }, [username]);

  useEffect(() => {
    fetchPublicProfile();
  }, [fetchPublicProfile]);

  const handleTwitterClick = () => {
    if (profile?.twitter) {
      window.open(profile.twitter, '_blank', 'noopener,noreferrer');
    }
  };

  if (isLoading) {
    return (
      <div className="loading">
        <img src={LoadingImg} alt="Loading..." />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <>
        <Navigation />
        <div className="public-profile public-profile--empty">
          <div className="public-profile__error-card">
            <h2>Hero Not Found</h2>
            <p>{error || 'Profile not found'}</p>
            <Link to="/" className="btn btn-primary">Return Home</Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Navigation />
      <div className="public-profile">
        <div className="public-profile__container">
          <div className="public-profile__details">
            <div>
              <div className="public-profile__name">
                <span>{profile.name}</span>
                <p>@{profile.username}</p>
              </div>
              {profile.description && (
                <span className="public-profile__rank">{profile.description}</span>
              )}
            </div>
            {profile.bio && (
              <div className="public-profile__bio">
                <span>{profile.bio}</span>
              </div>
            )}
            <div className="public-profile__info">
              <div className="public-profile__info-item">
                <p>Total XP</p>
                <span>{profile.XP}</span>
              </div>
              <div className="public-profile__info-item">
                <p>Hero Level</p>
                <span>{profile.level}</span>
              </div>
            </div>
            {profile.twitter && (
              <div className="public-profile__btn">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleTwitterClick}
                  aria-label="Visit Twitter profile"
                >
                  <BsTwitterX /> Profile
                </button>
              </div>
            )}
          </div>
          <div className="public-profile__picture">
            <img src={profile.profilePicture || DefaultAvatar} alt={`${profile.name} avatar`} />
          </div>
        </div>
      </div>
    </>
  );
}

export default PublicProfile;
