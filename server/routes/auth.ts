import express from 'express';
import { z } from 'zod';
import { getSystemCapabilities } from '../config/env.ts';
import {
  AuthenticatedRequest,
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signSessionToken,
} from '../services/auth.ts';
import {
  ensureUserProvisioned,
  getDb,
  recordAuditLog,
  saveDb,
} from '../services/database.ts';

const router = express.Router();

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  fullName: z.string().min(1).max(120).optional(),
});

const profileUpdateSchema = z.object({
  fullName: z.string().min(1).max(120).optional(),
  timezone: z.string().min(1).max(80).optional(),
  language: z.string().min(2).max(20).optional(),
});

const preferencesUpdateSchema = z.object({
  theme: z.enum(['dark', 'midnight', 'light']).optional(),
  defaultModel: z.string().min(1).max(80).optional(),
  requireApprovalForExternal: z.boolean().optional(),
  memoryEnabled: z.boolean().optional(),
  notificationsEnabled: z.boolean().optional(),
  sidebarCollapsed: z.boolean().optional(),
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
  }
  const profile = ensureUserProvisioned(parsed.data.email, parsed.data.fullName);
  const token = signSessionToken(profile);
  setSessionCookie(res, token, req);
  recordAuditLog(profile.id, 'AUTH_LOGIN', 'profile', profile.id, `Signed in as ${profile.email}`);

  const db = getDb();
  const preferences = db.preferences.find((p) => p.userId === profile.id) || null;
  res.json({
    profile,
    preferences,
    token,
    capabilities: getSystemCapabilities(),
  });
});

router.post('/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user) {
    recordAuditLog(req.user.id, 'AUTH_LOGOUT', 'profile', req.user.id, 'User signed out');
  }
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

router.get('/session', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const profile = req.user!;
  const preferences = db.preferences.find((p) => p.userId === profile.id) || null;
  const token = signSessionToken(profile);
  res.json({
    profile,
    preferences,
    token,
    capabilities: getSystemCapabilities(),
  });
});

router.patch('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data.' });
  }
  const db = getDb();
  const profile = db.profiles.find((p) => p.id === req.user!.id);
  if (!profile) {
    return res.status(404).json({ error: 'Profile not found.' });
  }
  if (parsed.data.fullName !== undefined) profile.fullName = parsed.data.fullName;
  if (parsed.data.timezone !== undefined) profile.timezone = parsed.data.timezone;
  if (parsed.data.language !== undefined) profile.language = parsed.data.language;
  profile.updatedAt = new Date().toISOString();
  saveDb();
  recordAuditLog(profile.id, 'PROFILE_UPDATED', 'profile', profile.id, 'Updated profile settings');
  res.json({ profile });
});

router.patch('/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = preferencesUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid preference fields.' });
  }
  const db = getDb();
  const prefs = db.preferences.find((p) => p.userId === req.user!.id);
  if (!prefs) {
    return res.status(404).json({ error: 'Preferences not found.' });
  }
  Object.assign(prefs, parsed.data, { updatedAt: new Date().toISOString() });
  saveDb();
  res.json({ preferences: prefs });
});

export default router;
