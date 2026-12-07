const User = require('../models/User');
const bcrypt = require('bcrypt');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{2,25}$/;

const signup = async (req, res) => {
  const { username, name, email, password, confirmPassword } = req.body || {};

  const cleanUsername = String(username || '').trim();
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (!cleanUsername || !cleanName || !cleanEmail || !password) {
    return res.status(400).json({ message: 'All fields are required' });
  }

  if (!USERNAME_REGEX.test(cleanUsername)) {
    return res.status(400).json({
      message: 'Username must be 2-25 characters (letters, numbers, _, ., -)',
    });
  }

  if (cleanName.length < 2 || cleanName.length > 30) {
    return res.status(400).json({ message: 'Name must be between 2 and 30 characters' });
  }

  if (!EMAIL_REGEX.test(cleanEmail)) {
    return res.status(400).json({ message: 'Invalid email format' });
  }

  if (String(password).length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters' });
  }

  if (confirmPassword !== undefined && password !== confirmPassword) {
    return res.status(400).json({ message: 'Passwords do not match' });
  }

  try {
    const existingUser = await User.findOne({
      $or: [{ email: cleanEmail }, { username: cleanUsername }],
    });
    if (existingUser) {
      return res.status(400).json({ message: 'Email or username already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({
      username: cleanUsername,
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword,
    });

    await newUser.save();

    return res.status(201).json({ message: 'Account created successfully' });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(400).json({ message: 'Email or username already exists' });
    }
    console.error('Signup Error:', err);
    return res.status(500).json({ message: 'An error occurred. Please try again later.' });
  }
};

module.exports = { signup };
