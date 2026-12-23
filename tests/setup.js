// Never deliver test registrations using a developer's .env.
process.env.REGISTRATION_TO_EMAIL = '';
process.env.RESEND_API_KEY = '';
process.env.NOTIFICATION_RESEND_API_KEY = '';
process.env.PASSWORD_HASH = process.env.PASSWORD_HASH || 'test-secret';
