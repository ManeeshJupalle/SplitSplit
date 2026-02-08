import nodemailer from 'nodemailer';

// Create transporter - uses Gmail by default
// For production, use a proper email service like SendGrid, Mailgun, or AWS SES
const createTransporter = () => {
  // Check if SMTP credentials are configured
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }

  // Fallback to Gmail (requires app password)
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD
      }
    });
  }

  // Development mode - log emails to console
  console.warn('Email service not configured. Emails will be logged to console.');
  return null;
};

let transporter = null;

// Generate 6-digit OTP
export function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Send OTP email
export async function sendOTPEmail(email, otp, name) {
  const subject = 'SplitSplit - Verify Your Email';
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
        .otp-box { background: white; border: 2px dashed #667eea; padding: 20px; text-align: center; margin: 20px 0; border-radius: 10px; }
        .otp-code { font-size: 36px; font-weight: bold; color: #667eea; letter-spacing: 8px; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>SplitSplit</h1>
          <p>Split expenses with friends, easily!</p>
        </div>
        <div class="content">
          <h2>Hello ${name}!</h2>
          <p>Thank you for signing up for SplitSplit. To complete your registration, please use the verification code below:</p>
          <div class="otp-box">
            <div class="otp-code">${otp}</div>
          </div>
          <p><strong>This code will expire in 10 minutes.</strong></p>
          <p>If you didn't request this code, please ignore this email.</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} SplitSplit. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  // Initialize transporter if not already done
  if (!transporter) {
    transporter = createTransporter();
  }

  // If no transporter (dev mode), log to console
  if (!transporter) {
    console.log('\n' + '='.repeat(50));
    console.log('🔐 DEVELOPMENT MODE - OTP EMAIL');
    console.log('='.repeat(50));
    console.log(`📧 To: ${email}`);
    console.log(`👤 Name: ${name}`);
    console.log(`\n🔑 OTP CODE: ${otp}`);
    console.log(`\n⏰ Expires in: 10 minutes`);
    console.log('='.repeat(50) + '\n');
    return { success: true, development: true };
  }

  try {
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || '"SplitSplit" <noreply@splitsplit.com>',
      to: email,
      subject,
      html
    });

    console.log('OTP email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Failed to send OTP email:', error);
    throw error;
  }
}

// Send welcome email after verification
export async function sendWelcomeEmail(email, name) {
  const subject = 'Welcome to SplitSplit!';
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
        .feature { padding: 10px 0; border-bottom: 1px solid #eee; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Welcome to SplitSplit!</h1>
        </div>
        <div class="content">
          <h2>Hi ${name}!</h2>
          <p>Your email has been verified and your account is now active.</p>
          <p>Here's what you can do with SplitSplit:</p>
          <div class="feature">Create groups with friends and family</div>
          <div class="feature">Track shared expenses easily</div>
          <div class="feature">Split bills fairly with smart calculations</div>
          <div class="feature">Settle debts with one tap</div>
          <div class="feature">Upload receipts and let AI extract items</div>
          <p style="margin-top: 20px;">Start splitting expenses today!</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} SplitSplit. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  if (!transporter) {
    transporter = createTransporter();
  }

  if (!transporter) {
    console.log('\n' + '='.repeat(50));
    console.log('🎉 DEVELOPMENT MODE - WELCOME EMAIL');
    console.log('='.repeat(50));
    console.log(`📧 To: ${email}`);
    console.log(`👤 Name: ${name}`);
    console.log(`\n✅ Account verified and activated!`);
    console.log('='.repeat(50) + '\n');
    return { success: true, development: true };
  }

  try {
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || '"SplitSplit" <noreply@splitsplit.com>',
      to: email,
      subject,
      html
    });

    console.log('Welcome email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Failed to send welcome email:', error);
    // Don't throw - welcome email is not critical
    return { success: false, error: error.message };
  }
}

export default {
  generateOTP,
  sendOTPEmail,
  sendWelcomeEmail
};
