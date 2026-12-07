import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Navbar from './Navbar';
import { BsTwitterX } from 'react-icons/bs';
import { CiShare1 } from 'react-icons/ci';
import { FiCopy, FiExternalLink, FiShare2 } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { LoadingState, ErrorState } from './StateFeedback';
import '../Css/Dashboard/MyProfile.css';

import { getProfile, uploadProfilePicture } from '../../api';

function Profile({ handleLogout }) {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showShareOptions, setShowShareOptions] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const navigate = useNavigate();

  const fetchProfile = async () => {
    try {
      setIsLoading(true);
      const response = await getProfile();
      setProfile(response.data);
      setError(null);
    } catch (err) {
      console.error('Failed to fetch profile:', err);
      setError('Failed to load profile. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleCopyLink = () => {
    const profileUrl = `${window.location.origin}/profile/${profile.username}`;
    if (navigator.clipboard) {
      navigator.clipboard
        .writeText(profileUrl)
        .then(() => toast.success('Profile link copied!'))
        .catch(() => toast.error('Failed to copy link.'));
    }
  };

  const handleNativeShare = async () => {
    const profileUrl = `${window.location.origin}/profile/${profile.username}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${profile.name} (@${profile.username}) — Fitness Quest RPG`,
          text: `Level ${profile.level} Hero on Fitness Quest RPG!`,
          url: profileUrl,
        });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    handleCopyLink();
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    setSelectedFile(file);
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setPreviewUrl(reader.result);
      reader.readAsDataURL(file);
    } else {
      setPreviewUrl(null);
    }
  };

  const handleUploadClick = async () => {
    if (!selectedFile) return;
    setIsUploading(true);
    const formData = new FormData();
    formData.append('profilePicture', selectedFile);
    try {
      const response = await uploadProfilePicture(formData);
      setProfile((prev) => ({ ...prev, profilePicture: response.data.profilePicture }));
      setSelectedFile(null);
      setPreviewUrl(null);
      toast.success('Profile picture uploaded!');
    } catch {
      toast.error('Failed to upload profile picture.');
    } finally {
      setIsUploading(false);
    }
  };

  if (isLoading) return <div className="profile"><LoadingState message="Loading profile..." /></div>;
  if (error) return <div className="profile"><ErrorState message={error} onRetry={fetchProfile} /></div>;

  return (
    <div className="profile">
      <Navbar userData={profile} userName={profile.name} handleLogout={handleLogout} />
      <div className="profile-container">
        <div className="profile-details">
          <div>
            <div className="profile-name"><span>{profile.name}</span></div>
            <div className="profile-username"><span>@{profile.username}</span></div>
          </div>
          <div className="profile-stats">
            {profile.bio && <div className="profile-bio"><span>{profile.bio}</span></div>}
            <div className="profile-info">
              <div className="profile-info-item"><p>XP</p><span>{profile.XP}</span></div>
              <div className="profile-info-item"><p>Coins</p><span>{profile.coins ?? profile.Points}</span></div>
              <div className="profile-info-item"><p>Level</p><span>{profile.level}</span></div>
            </div>
            <div className="profile-buttons">
              <button className="rpg-btn rpg-btn-primary" onClick={() => navigate('/dashboard/setting')}>
                Edit Profile
              </button>
              {profile.twitterUrl && (
                <button
                  className="rpg-btn rpg-btn-secondary"
                  onClick={() => window.open(profile.twitterUrl, '_blank', 'noopener,noreferrer')}
                  aria-label="Visit Twitter profile"
                >
                  <BsTwitterX />
                </button>
              )}
              <button
                className="rpg-btn rpg-btn-ghost"
                onClick={() => setShowShareOptions((s) => !s)}
                aria-label="Share profile"
              >
                <CiShare1 /> Share
              </button>
              {showShareOptions && (
                <div className="share-options">
                  <div className="share-url-preview" title={`${window.location.origin}/profile/${profile.username}`}>
                    {`${window.location.origin}/profile/${profile.username}`}
                  </div>
                  <div className="share-actions-row">
                    <button className="rpg-btn rpg-btn-secondary rpg-btn-sm" onClick={handleCopyLink}>
                      <FiCopy /> Copy Public Link
                    </button>
                    <Link
                      to={`/profile/${profile.username}`}
                      className="rpg-btn rpg-btn-primary rpg-btn-sm"
                    >
                      <FiExternalLink /> View Public Card
                    </Link>
                    <button className="rpg-btn rpg-btn-ghost rpg-btn-sm" onClick={handleNativeShare}>
                      <FiShare2 /> Share
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="profile-picture">
          {profile.profilePicture ? (
            <img src={profile.profilePicture} alt="Profile" />
          ) : (
            <>
              <div
                className="drop-zone"
                onClick={() => document.querySelector('.drop-zone__input').click()}
              >
                {previewUrl ? (
                  <div className="drop-zone__thumb" style={{ backgroundImage: `url(${previewUrl})` }} />
                ) : (
                  <span className="drop-zone__prompt">Click to upload avatar</span>
                )}
                <input className="drop-zone__input" type="file" accept="image/*" onChange={handleFileChange} />
              </div>
              <button
                className="rpg-btn rpg-btn-primary"
                onClick={handleUploadClick}
                disabled={!selectedFile || isUploading}
              >
                {isUploading ? 'Uploading...' : 'Upload'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default Profile;
