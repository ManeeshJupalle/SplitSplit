import { User, Otp } from '../models/index.js';
import { generateToken } from '../middleware/auth.js';
import { body, validationResult } from 'express-validator';
import { generateOTP, sendOTPEmail, sendWelcomeEmail } from '../services/emailService.js';
import { Op } from 'sequelize';

// Validation rules
export const signupValidation = [
  body('phoneNumber')
    .trim()
    .notEmpty().withMessage('Phone number is required')
    .isLength({ min: 3 }).withMessage('Phone number must be at least 3 characters'),
  body('password')
    .isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Invalid email format')
];

export const verifyOtpValidation = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Invalid email format'),
  body('otp')
    .trim()
    .notEmpty().withMessage('OTP is required')
    .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
];

export const resendOtpValidation = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Invalid email format')
];

export const loginValidation = [
  body('phoneNumber')
    .trim()
    .notEmpty().withMessage('Phone number is required'),
  body('password')
    .notEmpty().withMessage('Password is required')
];

// Signup - Creates unverified user and sends OTP
export async function signup(req, res) {
  try {
    // Validate input
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { phoneNumber, password, name, email } = req.body;

    // Check if phone number already exists
    const existingPhone = await User.findOne({ where: { phoneNumber } });
    if (existingPhone) {
      if (existingPhone.isVerified) {
        return res.status(400).json({ error: 'Phone number already registered' });
      } else {
        // User exists but not verified - delete old user to allow re-registration
        await existingPhone.destroy();
      }
    }

    // Check if email already exists
    const existingEmail = await User.findOne({ where: { email } });
    if (existingEmail) {
      if (existingEmail.isVerified) {
        return res.status(400).json({ error: 'Email already registered' });
      } else {
        // User exists but not verified - delete old user to allow re-registration
        await existingEmail.destroy();
      }
    }

    // Create unverified user (password will be hashed by model hook)
    const user = await User.create({
      phoneNumber,
      passwordHash: password, // Will be hashed by beforeCreate hook
      name,
      email,
      isVerified: false
    });

    // Generate OTP
    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Delete any existing OTPs for this email
    await Otp.destroy({
      where: {
        email,
        purpose: 'signup'
      }
    });

    // Create new OTP record
    await Otp.create({
      email,
      otp,
      purpose: 'signup',
      expiresAt,
      verified: false,
      attempts: 0
    });

    // Send OTP email
    await sendOTPEmail(email, otp, name);

    res.status(201).json({
      message: 'Registration initiated. Please verify your email with the OTP sent.',
      requiresVerification: true,
      email: email
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
}

// Login - Checks verification status
export async function login(req, res) {
  try {
    // Validate input
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { phoneNumber, password } = req.body;

    // Find user
    const user = await User.findOne({ where: { phoneNumber } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid phone number or password' });
    }

    // Validate password
    const isValid = await user.validatePassword(password);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid phone number or password' });
    }

    // Check if user is verified
    if (!user.isVerified) {
      return res.status(403).json({
        error: 'Email not verified. Please verify your email first.',
        requiresVerification: true,
        email: user.email
      });
    }

    // Generate token
    const token = generateToken(user.id);

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        phoneNumber: user.phoneNumber,
        name: user.name,
        email: user.email,
        isVerified: user.isVerified
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
}

// Get current user
export async function me(req, res) {
  try {
    res.json({
      user: {
        id: req.user.id,
        phoneNumber: req.user.phoneNumber,
        name: req.user.name,
        email: req.user.email
      }
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to get user' });
  }
}

// Update profile
export async function updateProfile(req, res) {
  try {
    const { name, email } = req.body;
    const userId = req.user.id;

    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    await user.update({ name, email });

    res.json({
      message: 'Profile updated successfully',
      user: {
        id: user.id,
        phoneNumber: user.phoneNumber,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
}

// Change password
export async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.id;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new passwords are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }

    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Verify current password
    const isValid = await user.validatePassword(currentPassword);
    if (!isValid) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    // Update password (will be hashed by model hook)
    user.passwordHash = newPassword;
    await user.save();

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
}

// Verify OTP and activate account
export async function verifyOTP(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, otp } = req.body;

    // Find the OTP record
    const otpRecord = await Otp.findOne({
      where: {
        email,
        purpose: 'signup',
        verified: false
      },
      order: [['created_at', 'DESC']]
    });

    if (!otpRecord) {
      return res.status(400).json({ error: 'No pending verification found. Please sign up again.' });
    }

    // Check if max attempts reached
    if (otpRecord.maxAttemptsReached()) {
      return res.status(400).json({ error: 'Too many failed attempts. Please request a new OTP.' });
    }

    // Check if OTP is expired
    if (otpRecord.isExpired()) {
      return res.status(400).json({ error: 'OTP has expired. Please request a new one.' });
    }

    // Verify OTP
    if (otpRecord.otp !== otp) {
      // Increment attempts
      await otpRecord.update({ attempts: otpRecord.attempts + 1 });
      const attemptsLeft = 5 - otpRecord.attempts;
      return res.status(400).json({
        error: `Invalid OTP. ${attemptsLeft} attempt${attemptsLeft !== 1 ? 's' : ''} remaining.`
      });
    }

    // OTP is valid - mark as verified
    await otpRecord.update({ verified: true });

    // Find and verify the user
    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res.status(404).json({ error: 'User not found. Please sign up again.' });
    }

    // Activate the user account
    await user.update({
      isVerified: true,
      verifiedAt: new Date()
    });

    // Generate token for automatic login
    const token = generateToken(user.id);

    // Send welcome email (non-blocking)
    sendWelcomeEmail(email, user.name).catch(err => {
      console.error('Failed to send welcome email:', err);
    });

    res.json({
      message: 'Email verified successfully. Welcome to SplitSplit!',
      token,
      user: {
        id: user.id,
        phoneNumber: user.phoneNumber,
        name: user.name,
        email: user.email,
        isVerified: true
      }
    });
  } catch (error) {
    console.error('Verify OTP error:', error);
    res.status(500).json({ error: 'Failed to verify OTP' });
  }
}

// Resend OTP
export async function resendOTP(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email } = req.body;

    // Find the user
    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res.status(404).json({ error: 'No account found with this email.' });
    }

    // Check if already verified
    if (user.isVerified) {
      return res.status(400).json({ error: 'Email is already verified. Please login.' });
    }

    // Check for rate limiting - don't allow resend within 1 minute
    const recentOtp = await Otp.findOne({
      where: {
        email,
        purpose: 'signup',
        created_at: {
          [Op.gte]: new Date(Date.now() - 60 * 1000) // Within last minute
        }
      }
    });

    if (recentOtp) {
      return res.status(429).json({
        error: 'Please wait at least 1 minute before requesting a new OTP.'
      });
    }

    // Delete old OTPs
    await Otp.destroy({
      where: {
        email,
        purpose: 'signup'
      }
    });

    // Generate new OTP
    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Create new OTP record
    await Otp.create({
      email,
      otp,
      purpose: 'signup',
      expiresAt,
      verified: false,
      attempts: 0
    });

    // Send OTP email
    await sendOTPEmail(email, otp, user.name);

    res.json({
      message: 'A new OTP has been sent to your email.',
      email
    });
  } catch (error) {
    console.error('Resend OTP error:', error);
    res.status(500).json({ error: 'Failed to resend OTP' });
  }
}
