
UPDATE auth.users
SET email_confirmed_at = COALESCE(email_confirmed_at, now())
WHERE email IN ('jecfeitosajunior2@icloud.com', 'pngomes1@gmail.com');
