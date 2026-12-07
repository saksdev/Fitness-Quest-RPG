const express = require('express');
const router = express.Router();
const multer = require('multer');
const cloudinary = require('../config/cloudinaryConfig');
const User = require('../models/User');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Only JPEG, PNG, WebP, and GIF images are allowed'));
    }
    cb(null, true);
  },
});

router.post('/upload-picture', (req, res) => {
  upload.single('profilePicture')(req, res, (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({
        success: false,
        message: uploadErr.message || 'Invalid image upload',
      });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const stream = cloudinary.uploader.upload_stream(
      { resource_type: 'image' },
      async (error, result) => {
        if (error) {
          return res.status(500).json({
            success: false,
            message: 'Upload to Cloudinary failed',
          });
        }

        try {
          const user = await User.findById(req.userId);
          if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
          }

          user.profilePicture = result.secure_url;
          user.updatedAt = new Date();
          await user.save();

          return res.json({
            success: true,
            message: 'Profile picture uploaded successfully',
            profilePicture: user.profilePicture,
          });
        } catch (dbErr) {
          console.error('Error saving profile picture:', dbErr);
          return res.status(500).json({ success: false, message: 'Server error' });
        }
      }
    );

    stream.end(req.file.buffer);
  });
});

module.exports = router;
