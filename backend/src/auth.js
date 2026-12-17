import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { pool } from './db.js';
import { z } from 'zod';
import { isUuid } from './validation.js';

const PLACEHOLDER_SECRETS = new Set([
  'replace_this_with_a_long_random_secret_at_least_32_characters',
  'replace_with_a_long_random_secret_at_least_32_characters'
]);

const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().transform(value => value.trim().toLowerCase()),
  password: z.string().min(8).max(100)
    .regex(/[a-z]/, 'Use at least one lowercase letter.')
    .regex(/[A-Z]/, 'Use at least one uppercase letter.')
    .regex(/[0-9]/, 'Use at least one number.'),
  termsAccepted: z.literal(true)
});
const loginSchema = z.object({
  email: z.email().transform(value => value.trim().toLowerCase()),
  password: z.string().min(1).max(200)
});

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || PLACEHOLDER_SECRETS.has(secret)) {
    throw Object.assign(new Error('Authentication is not configured. Set a strong JWT_SECRET.'), { status: 503 });
  }
  if (process.env.NODE_ENV === 'production' && secret.length < 32) {
    throw Object.assign(new Error('Authentication secret is too short for production.'), { status: 503 });
  }
  return secret;
}

export function validateRegistration(input) {
  return registerSchema.safeParse(input);
}

const sign = (user) => jwt.sign(
  { sub: user.id, email: user.email },
  getJwtSecret(),
  { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
);

export async function register(req, res) {
  const parsed = validateRegistration(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Please enter a valid name, email and password (at least 8 characters).', errors: parsed.error.flatten() });
  const { name, email, password } = parsed.data;
  try {
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(
      'INSERT INTO users(name,email,password_hash,terms_accepted_at) VALUES($1,$2,$3,NOW()) RETURNING id,name,email,created_at',
      [name, email, hash]
    );
    const user = rows[0];
    res.status(201).json({ token: sign(user), user });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ message: e.message });
    if (e.code === '23505') return res.status(409).json({ message: 'An account with this email already exists.' });
    console.error('Register error:', e.message);
    res.status(500).json({ message: 'Could not create account. Check your database connection.' });
  }
}

export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Enter a valid email and password.' });
  try {
    const { rows } = await pool.query(
      'SELECT id,name,email,password_hash,created_at FROM users WHERE LOWER(email)=LOWER($1)',
      [parsed.data.email]
    );
    const u = rows[0];
    if (!u || !(await bcrypt.compare(parsed.data.password, u.password_hash))) {
      return res.status(401).json({ message: 'Incorrect email or password.' });
    }
    delete u.password_hash;
    res.json({ token: sign(u), user: u });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ message: e.message });
    console.error('Login error:', e.message);
    res.status(500).json({ message: 'Login failed. Check your database connection.' });
  }
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ message: 'Please sign in to continue.' });
  const token = header.slice(7).trim();
  if (!token) return res.status(401).json({ message: 'Please sign in to continue.' });
  try {
    const payload = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    if (!isUuid(payload?.sub)) return res.status(401).json({ message: 'Your session is invalid. Please sign in again.' });
    req.user = payload;
    next();
  } catch (e) {
    if (e.status) return res.status(e.status).json({ message: e.message });
    res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }
}

export async function me(req, res) {
  try {
    const { rows } = await pool.query('SELECT id,name,email,created_at FROM users WHERE id=$1', [req.user.sub]);
    if (!rows[0]) return res.status(404).json({ message: 'User not found.' });
    res.json({ user: rows[0] });
  } catch (e) {
    console.error('Profile lookup error:', e.message);
    res.status(500).json({ message: 'Could not load your profile.' });
  }
}
