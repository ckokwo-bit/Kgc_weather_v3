import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { AFRICAN_CITIES } from './src/data/cities.ts';
import {
  analyzePrecipitation,
  generateHealthAlerts,
  getActivityRecommendations,
  getClothingAdvice,
  getContextualAdvice,
  getPeriodOfDay,
  getWeatherDescriptionAndBg,
  HourlyForecastPoint,
} from './server/weatherEngine.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
// Clé de signature JWT en mémoire aléatoire par défaut (jamais de secret littéral en dur)
const JWT_SECRET = (process.env.SECRET_KEY || '').trim() || crypto.randomBytes(32).toString('hex');
const CHALLENGE_SECRET = crypto.createHmac('sha256', JWT_SECRET).update('kgc-admin-challenge').digest('hex');
const JWT_TTL_SECONDS = 12 * 3600; // Expiration maximale de 12 heures
const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;
const KGCAI_MODEL = 'gemini-3.5-flash-lite';
const SESSION_COOKIE_NAME = 'kgc_session';

const PLANNER_COIN_COST = 50;
const CHAT_COIN_COST = 15;
const DAILY_LOGIN_COINS = 5;
const WEATHER_VIEW_COINS = 2;
const SHARE_COINS = 10;
const MAX_SHARES_PER_DAY = 3;
const FACEBOOK_FOLLOW_COINS = 50;
const FACEBOOK_FOLLOW_XP = 35;

function normalizeAdminPrefix(raw: string): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '/kgc-control-9f4a2c';
  const withLead = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  const trimmed = withLead.replace(/\/+$/, '');
  if (trimmed === '/' || trimmed === '/admin' || trimmed === '/yk-admin-dashboard') {
    return '/kgc-control-9f4a2c';
  }
  return trimmed;
}

const ADMIN_PREFIX = normalizeAdminPrefix(process.env.ADMIN_PREFIX || '');
const ENV_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@kgc.weather').trim().toLowerCase();
const ENV_ADMIN_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();

const geminiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
        timeout: 15000,
      },
    })
  : null;

type AccountType = 'FREE' | 'PREMIUM' | 'ADMIN';

interface CoinTransaction {
  id: string;
  user_id: string;
  type: 'gain' | 'spend';
  amount: number;
  source: string;
  label: string;
  created_at: string;
}

interface AdRecord {
  id: number;
  title: string;
  description: string;
  image_url: string;
  link_url: string;
  placement: 'dashboard' | 'landing' | 'all';
  active: boolean;
  clicks: number;
  created_at: string;
}

interface AnnouncementRecord {
  id: number;
  type: string;
  message: string;
  scope: 'all' | 'FREE' | 'PREMIUM';
  target_country: string;
  is_active: boolean;
  created_at: string;
}

interface UserRecord {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  account_type: AccountType;
  xp: number;
  coins: number;
  streak: number;
  current_streak: number;
  best_streak: number;
  streak_start_date: string | null;
  last_connection_date: string | null;
  streak_dates: string[];
  total_days_connected: number;
  unlocked_badges: string[];
  level: number;
  referral_code: string;
  country: string;
  preferences: {
    theme: 'dark' | 'light' | 'auto' | 'contrast';
    language: 'fr' | 'en';
    mode: string;
    unit: 'C' | 'F';
    wind_unit?: 'kmh' | 'mph';
  };
  favorites: Array<{ name: string; country: string; lat: number; lon: number }>;
  chat_used_today: number;
  last_wheel_spin: string | null;
  last_daily_login: string | null;
  last_weather_coin_date: string | null;
  last_share_date: string | null;
  shares_today: number;
  analyses_count: number;
  consecutive_failures: number;
  account_locked_until: number;
  wheel_history: Array<{ date: string; reward: string; amount: number }>;
  coin_history: Array<{ date: string; label: string; delta: number }>;
  transactions: CoinTransaction[];
  completed_missions: string[];
  created_at: string;
}

interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

interface ConversationRecord {
  id: string;
  title: string;
  city: string;
  messages: ConversationMessage[];
  updated_at: string;
}

interface RateLimitState {
  count: number;
  firstAttempt: number;
  blockedUntil: number;
}

interface SlidingRateState {
  count: number;
  windowStart: number;
}

interface StreakMilestone {
  days: number;
  coins: number;
  badgeId?: string;
  badgeName?: string;
}

const STREAK_MILESTONES: StreakMilestone[] = [
  { days: 3, coins: 25 },
  { days: 7, coins: 80 },
  { days: 14, coins: 150 },
  { days: 30, coins: 300 },
  { days: 100, coins: 1000, badgeId: 'b_centenaire', badgeName: 'Flamme Centenaire' },
];

const WHEEL_SEGMENTS = [
  { label: '+10 Coins', type: 'coins', amount: 10, weight: 35 },
  { label: '+20 Coins', type: 'coins', amount: 20, weight: 25 },
  { label: '+50 Coins', type: 'coins', amount: 50, weight: 20 },
  { label: '+100 Coins', type: 'coins', amount: 100, weight: 12 },
  { label: '+200 Coins', type: 'coins', amount: 200, weight: 5 },
  { label: '+500 Coins', type: 'coins', amount: 500, weight: 2 },
  { label: '+1000 Coins', type: 'coins', amount: 1000, weight: 1 },
];

function getTodayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function escapeHtmlServer(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Hachage scrypt avec sel aléatoire par utilisateur
function hashPassword(pwd: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pwd, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(pwd: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(pwd, salt, 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signJwt(payload: Record<string, unknown>): string {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ ...payload, iat: now, exp: now + JWT_TTL_SECONDS })).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifyJwt(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (typeof parsed.exp !== 'number' || parsed.exp <= now) return null;
    return parsed;
  } catch {
    return null;
  }
}

function createChallengeToken(): { question: string; token: string } {
  const a = crypto.randomInt(2, 19);
  const b = crypto.randomInt(2, 19);
  const sum = a + b;
  const exp = Math.floor(Date.now() / 1000) + 600;
  const nonce = crypto.randomBytes(6).toString('hex');
  const payload = Buffer.from(JSON.stringify({ ans: sum, exp, nonce })).toString('base64url');
  const sig = crypto.createHmac('sha256', CHALLENGE_SECRET).update(payload).digest('base64url');
  return { question: `${a} + ${b}`, token: `${payload}.${sig}` };
}

function verifyChallenge(token: unknown, answer: unknown): boolean {
  if (typeof token !== 'string' || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expectedSig = crypto.createHmac('sha256', CHALLENGE_SECRET).update(payload).digest('base64url');
  const sBuf = Buffer.from(sig, 'utf8');
  const eBuf = Buffer.from(expectedSig, 'utf8');
  if (sBuf.length !== eBuf.length || !crypto.timingSafeEqual(sBuf, eBuf)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) return false;
    return Number(answer) === Number(parsed.ans);
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isHttpsRequest(req: express.Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto.includes('https');
}

function setSessionCookie(req: express.Request, res: express.Response, token: string) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${JWT_TTL_SECONDS}`,
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response) {
  const attrs = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

// État applicatif en mémoire
const usersByEmail = new Map<string, UserRecord>();
const usersById = new Map<string, UserRecord>();
const conversationsByUser = new Map<string, ConversationRecord[]>();
const weatherCache = new Map<string, { data: any; expiresAt: number }>();
const feedbackMap = new Map<string, { likes: number; dislikes: number; userVotes: Set<string> }>();
const adminLogs: Array<{ timestamp: string; actor: string; action: string; details: string; ip: string }> = [];
const cookieConsentLogs: Array<{ action: 'accepted' | 'refused'; page: string; timestamp: string; user_id: string | null }> = [];

// Protection brute-force et limitation de débit
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MINUTE_WINDOW_MS = 60 * 1000;
const MAX_LOGIN_ATTEMPTS_PER_MIN = 5;
const MAX_ACCOUNT_FAILURES = 10;
const MAX_API_PER_MIN = 60;
const MAX_CHAT_PER_MIN = 20;

const loginIpWindow = new Map<string, SlidingRateState>();
const adminLoginFailures = new Map<string, RateLimitState>();
const apiIpWindow = new Map<string, SlidingRateState>();
const chatUserWindow = new Map<string, SlidingRateState>();

let adminClaimed = Boolean(ENV_ADMIN_PASSCODE);
let totalAnalysesCount = 0;

let announcements: AnnouncementRecord[] = [
  {
    id: 1,
    type: 'info',
    message: 'KGC Weather V3 : surveillance atmosphérique active sur les métropoles africaines et internationales.',
    scope: 'all',
    target_country: '',
    is_active: true,
    created_at: new Date().toISOString(),
  },
];
let nextAnnouncementId = 2;

let adsStore: AdRecord[] = [];
let nextAdId = 1;

let systemSettings = {
  maintenance_mode: false,
  maintenance_message: '',
  maintenance_until: '',
  free_daily_chat_limit: 5,
  cache_ttl_minutes: 15,
};

const todayInit = getTodayDateStr();
const adminInitDates = Array.from({ length: 7 }, (_, i) => addDays(todayInit, i - 6));

// Initialisation administrateur (aucun mot de passe littéral en dur ; configuration via env ou premier claim)
const adminRecord: UserRecord = {
  id: 'adm01',
  username: 'Administrateur KGC',
  email: ENV_ADMIN_EMAIL,
  passwordHash: ENV_ADMIN_PASSCODE ? hashPassword(ENV_ADMIN_PASSCODE) : '',
  account_type: 'ADMIN',
  xp: 540,
  coins: 1200,
  streak: 14,
  current_streak: 14,
  best_streak: 14,
  streak_start_date: addDays(todayInit, -13),
  last_connection_date: todayInit,
  streak_dates: adminInitDates,
  total_days_connected: 14,
  unlocked_badges: ['b_first', 'b_streak'],
  level: 6,
  referral_code: 'KGC-ADM01',
  country: '',
  preferences: { theme: 'dark', language: 'fr', mode: 'citizen', unit: 'C', wind_unit: 'kmh' },
  favorites: [
    { name: 'Nairobi', country: 'Kenya', lat: -1.2921, lon: 36.8219 },
    { name: 'Kinshasa', country: 'RD Congo', lat: -4.3276, lon: 15.3136 },
  ],
  chat_used_today: 0,
  last_wheel_spin: null,
  last_daily_login: todayInit,
  last_weather_coin_date: null,
  last_share_date: null,
  shares_today: 0,
  analyses_count: 0,
  consecutive_failures: 0,
  account_locked_until: 0,
  wheel_history: [],
  coin_history: [{ date: todayInit, label: 'Initialisation compte', delta: 1200 }],
  transactions: [
    {
      id: `tx_${Date.now().toString(36)}_adm`,
      user_id: 'adm01',
      type: 'gain',
      amount: 1200,
      source: 'init',
      label: 'Initialisation compte',
      created_at: new Date().toISOString(),
    },
  ],
  completed_missions: [],
  created_at: new Date().toISOString(),
};
usersByEmail.set(adminRecord.email, adminRecord);
usersById.set(adminRecord.id, adminRecord);

const AUTHORITATIVE_MISSIONS: Record<string, { title: string; xp: number; coins: number }> = {
  m_weather: { title: 'Consulter le bulletin météo', xp: 15, coins: 5 },
  m_share: { title: 'Partager une prévision', xp: 25, coins: 15 },
  m_planner: { title: 'Analyser une sortie dans le Planificateur', xp: 30, coins: 20 },
};

function getFacebookFollowersCount(): number {
  let count = 0;
  usersById.forEach((u) => {
    if (u.completed_missions.includes('facebook_follow')) count += 1;
  });
  return count;
}

function recordCoinTransaction(
  user: UserRecord,
  type: 'gain' | 'spend',
  amount: number,
  source: string,
  label: string
) {
  const cleanAmount = Math.max(0, Math.round(amount));
  if (type === 'gain') {
    user.coins += cleanAmount;
  } else {
    user.coins = Math.max(0, user.coins - cleanAmount);
  }
  const nowIso = new Date().toISOString();
  const tx: CoinTransaction = {
    id: `tx_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    user_id: user.id,
    type,
    amount: cleanAmount,
    source,
    label,
    created_at: nowIso,
  };
  (user.transactions ||= []).unshift(tx);
  if (user.transactions.length > 100) user.transactions.length = 100;
  (user.coin_history ||= []).unshift({
    date: nowIso.slice(0, 10),
    label,
    delta: type === 'gain' ? cleanAmount : -cleanAmount,
  });
  if (user.coin_history.length > 100) user.coin_history.length = 100;
  return tx;
}

function buildStreakState(user: UserRecord, today = getTodayDateStr()) {
  const yesterday = addDays(today, -1);
  const lastDate = user.last_connection_date || null;
  const checkedInToday = lastDate === today;
  const atRisk = lastDate === yesterday;
  const isBroken = Boolean(lastDate && lastDate < yesterday && user.current_streak > 0);
  const effectiveStreak = isBroken ? 0 : user.current_streak;

  const weekCalendar = Array.from({ length: 7 }, (_, i) => {
    const dateStr = addDays(today, i - 6);
    const dt = new Date(`${dateStr}T12:00:00Z`);
    const shortDay = dt.toLocaleDateString('fr-FR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '');
    return {
      date: dateStr,
      label: shortDay.slice(0, 3),
      connected: user.streak_dates.includes(dateStr),
      is_today: dateStr === today,
    };
  });

  const milestones = STREAK_MILESTONES.map((m) => ({
    days: m.days,
    coins: m.coins,
    badge: m.badgeName || null,
    reached: effectiveStreak >= m.days,
  }));

  const nextMilestone = milestones.find((m) => !m.reached) || milestones[milestones.length - 1];
  const prevThreshold =
    milestones
      .filter((m) => m.reached)
      .reduce((acc, m) => Math.max(acc, m.days), 0) || 0;
  const span = Math.max(1, nextMilestone.days - prevThreshold);
  const progressPct = nextMilestone.reached
    ? 100
    : Math.max(0, Math.min(100, Math.round(((effectiveStreak - prevThreshold) / span) * 100)));

  return {
    current_streak: user.current_streak,
    display_streak: isBroken ? 0 : user.current_streak,
    best_streak: user.best_streak,
    streak_start_date: user.streak_start_date,
    last_connection_date: lastDate,
    total_days_connected: user.total_days_connected,
    checked_in_today: checkedInToday,
    streak_at_risk: atRisk,
    streak_broken: isBroken,
    next_milestone: nextMilestone,
    progress_pct: progressPct,
    milestones,
    week_calendar: weekCalendar,
  };
}

function performStreakCheckIn(user: UserRecord, today = getTodayDateStr()) {
  const yesterday = addDays(today, -1);
  if (user.last_connection_date === today) {
    return {
      already_checked: true,
      broken_reset: false,
      milestone_reached: null as null | { days: number; coins: number; badge: string | null },
      coins_awarded: 0,
      ...buildStreakState(user, today),
    };
  }

  let brokenReset = false;
  if (user.last_connection_date === yesterday) {
    user.current_streak = Math.max(1, user.current_streak + 1);
  } else {
    brokenReset = Boolean(user.last_connection_date && user.current_streak > 0);
    user.current_streak = 1;
    user.streak_start_date = today;
  }

  user.streak = user.current_streak;
  if (user.current_streak > user.best_streak) {
    user.best_streak = user.current_streak;
  }
  user.last_connection_date = today;
  if (!user.streak_dates.includes(today)) {
    user.streak_dates.push(today);
    if (user.streak_dates.length > 120) user.streak_dates.shift();
  }
  user.total_days_connected = Math.max(user.total_days_connected || 0, user.streak_dates.length);

  let coinsAwarded = 0;
  let milestoneReached: null | { days: number; coins: number; badge: string | null } = null;
  const hit = STREAK_MILESTONES.find((m) => m.days === user.current_streak);
  if (hit) {
    coinsAwarded = hit.coins;
    milestoneReached = { days: hit.days, coins: hit.coins, badge: hit.badgeName || null };
    recordCoinTransaction(user, 'gain', hit.coins, 'streak_milestone', `Palier série ${hit.days} jours`);
    if (hit.badgeId && !user.unlocked_badges.includes(hit.badgeId)) {
      user.unlocked_badges.push(hit.badgeId);
    }
  }

  return {
    already_checked: false,
    broken_reset: brokenReset,
    milestone_reached: milestoneReached,
    coins_awarded: coinsAwarded,
    ...buildStreakState(user, today),
  };
}

function sanitizeUser(u: UserRecord) {
  const { passwordHash: _ignored, consecutive_failures: _f, account_locked_until: _l, ...safe } = u;
  const streakInfo = buildStreakState(u);
  const base: Record<string, unknown> = {
    ...safe,
    kgc_coins: u.coins,
    streak: u.current_streak,
    checked_in_today: streakInfo.checked_in_today,
    streak_at_risk: streakInfo.streak_at_risk,
    streak_broken: streakInfo.streak_broken,
    facebook_follow_completed: u.completed_missions.includes('facebook_follow'),
  };
  // Le chemin secret admin n'est exposé qu'aux sessions ADMIN authentifiées
  if (u.account_type === 'ADMIN') {
    base.admin_path = ADMIN_PREFIX;
  }
  return base;
}

function getAuthUser(req: express.Request): UserRecord | null {
  const cookies = parseCookies(req.headers.cookie);
  const auth = req.headers.authorization || '';
  const bearerToken = auth.replace(/^Bearer\s+/i, '').trim();
  const token = cookies[SESSION_COOKIE_NAME] || bearerToken;
  if (!token) return null;
  const decoded = verifyJwt(token);
  if (!decoded || typeof decoded.sub !== 'string') return null;
  const user = usersById.get(decoded.sub) || null;
  if (!user) return null;
  if (decoded.role !== user.account_type) return null;
  return user;
}

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || '127.0.0.1';
}

function checkSlidingLimit(store: Map<string, SlidingRateState>, key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = store.get(key);
  if (!existing || now - existing.windowStart >= windowMs) {
    store.set(key, { count: 1, windowStart: now });
    return false;
  }
  existing.count += 1;
  store.set(key, existing);
  return existing.count > maxRequests;
}

function checkRateLimit(store: Map<string, RateLimitState>, ip: string): { blocked: boolean; retryMinutes: number } {
  const state = store.get(ip);
  if (!state) return { blocked: false, retryMinutes: 0 };
  const now = Date.now();
  if (state.blockedUntil > now) {
    return { blocked: true, retryMinutes: Math.max(1, Math.ceil((state.blockedUntil - now) / 60000)) };
  }
  if (now - state.firstAttempt > RATE_WINDOW_MS) {
    store.delete(ip);
  }
  return { blocked: false, retryMinutes: 0 };
}

function recordLoginFailure(store: Map<string, RateLimitState>, ip: string, contextLabel: string, email: string) {
  const now = Date.now();
  const existing = store.get(ip);
  let state: RateLimitState;
  if (!existing || now - existing.firstAttempt > RATE_WINDOW_MS) {
    state = { count: 1, firstAttempt: now, blockedUntil: 0 };
  } else {
    state = { ...existing, count: existing.count + 1 };
  }
  if (state.count >= MAX_LOGIN_ATTEMPTS_PER_MIN) {
    state.blockedUntil = now + RATE_WINDOW_MS;
    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: email || 'inconnu',
      action: `${contextLabel}_rate_limited`,
      details: `IP bloquée 15 min après ${state.count} échecs`,
      ip,
    });
  }
  store.set(ip, state);
}

function iconKeyFromWmo(code: number, isDay: number): string {
  if (code === 0 || code === 1) return isDay ? 'sun' : 'moon';
  if (code === 2) return isDay ? 'cloud-sun' : 'cloud-moon';
  if (code === 3) return 'cloud';
  if (code === 45 || code === 48) return 'cloud-fog';
  if ([51, 53, 55].includes(code)) return 'cloud-drizzle';
  if ([61, 63, 65, 80, 81, 82].includes(code)) return 'cloud-rain';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'cloud-snow';
  if ([95, 96, 99].includes(code)) return 'cloud-lightning';
  return 'cloud-sun';
}

async function resolveCityCoords(queryCity: string, latParam?: number, lonParam?: number) {
  if (Number.isFinite(latParam) && Number.isFinite(lonParam)) {
    const match = AFRICAN_CITIES.find(
      (c) => Math.abs(c.lat - Number(latParam)) < 0.15 && Math.abs(c.lon - Number(lonParam)) < 0.15
    );
    return {
      name: queryCity || match?.name || 'Localisation',
      country: match?.country || 'Afrique',
      lat: Number(latParam),
      lon: Number(lonParam),
    };
  }

  const trimmed = String(queryCity || '').trim();
  if (!trimmed) {
    return { name: 'Nairobi', country: 'Kenya', lat: -1.2921, lon: 36.8219 };
  }

  const q = trimmed.toLowerCase();
  const exact = AFRICAN_CITIES.find((c) => c.name.toLowerCase() === q);
  if (exact) {
    return { name: exact.name, country: exact.country, lat: exact.lat, lon: exact.lon };
  }
  const partial = AFRICAN_CITIES.find((c) => c.name.toLowerCase().includes(q));
  if (partial) {
    return { name: partial.name, country: partial.country, lat: partial.lat, lon: partial.lon };
  }

  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', trimmed);
  url.searchParams.set('count', '1');
  url.searchParams.set('language', 'fr');
  const resp = await fetch(url.toString());
  if (!resp.ok) {
    throw Object.assign(new Error('Service de géocodage indisponible'), { status: 503 });
  }
  const json: any = await resp.json();
  const first = json.results?.[0];
  if (!first) {
    throw Object.assign(new Error('Ville introuvable'), { status: 404 });
  }
  return {
    name: first.name,
    country: first.country || '',
    lat: first.latitude,
    lon: first.longitude,
  };
}

async function fetchOpenMeteoBundle(city: string, lat: number, lon: number, country: string) {
  const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.data, city, country };
  }

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('longitude', String(lon));
  url.searchParams.set(
    'current',
    [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'precipitation',
      'weather_code',
      'wind_speed_10m',
      'wind_direction_10m',
      'pressure_msl',
      'uv_index',
      'cloud_cover',
      'precipitation_probability',
      'is_day',
      'dewpoint_2m',
    ].join(',')
  );
  url.searchParams.set(
    'hourly',
    [
      'temperature_2m',
      'precipitation_probability',
      'precipitation',
      'weather_code',
      'wind_speed_10m',
      'relative_humidity_2m',
      'pressure_msl',
      'dewpoint_2m',
      'cloud_cover',
    ].join(',')
  );
  url.searchParams.set(
    'daily',
    [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_sum',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'uv_index_max',
      'sunrise',
      'sunset',
    ].join(',')
  );
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '7');

  const resp = await fetch(url.toString());
  if (!resp.ok) throw new Error(`Open-Meteo HTTP ${resp.status}`);
  const raw: any = await resp.json();

  const cur = raw.current || {};
  const hourly = raw.hourly || {};
  const daily = raw.daily || {};

  let currentHour = new Date().getHours();
  if (typeof cur.time === 'string' && cur.time.includes('T')) {
    const h = Number(cur.time.split('T')[1]?.slice(0, 2));
    if (Number.isFinite(h)) currentHour = h;
  }

  const hourlyTimes: string[] = hourly.time || [];
  let startIdx = 0;
  if (typeof cur.time === 'string') {
    const idx = hourlyTimes.findIndex((t) => t.startsWith(cur.time.slice(0, 13)));
    if (idx >= 0) startIdx = idx;
  }

  const slice24 = <T>(arr: T[] | undefined, fallback: T): T[] => {
    if (!Array.isArray(arr)) return Array(24).fill(fallback);
    const out = arr.slice(startIdx, startIdx + 24);
    while (out.length < 24) out.push(arr[out.length] ?? fallback);
    return out;
  };

  const times24 = slice24(hourlyTimes, new Date().toISOString());
  const temps24 = slice24(hourly.temperature_2m, 22);
  const probs24 = slice24(hourly.precipitation_probability, 0);
  const precips24 = slice24(hourly.precipitation, 0);
  const clouds24 = slice24(hourly.cloud_cover, 20);
  const hums24 = slice24(hourly.relative_humidity_2m, 65);
  const press24 = slice24(hourly.pressure_msl, 1013);
  const dews24 = slice24(hourly.dewpoint_2m, 14);
  const winds24 = slice24(hourly.wind_speed_10m, 8);
  const codes24 = slice24(hourly.weather_code, 0);

  const hourlyPoints: HourlyForecastPoint[] = times24.map((t, i) => ({
    hour: new Date(t),
    precipitationProb: Number(probs24[i] ?? 0),
    precipitationMm: Number(precips24[i] ?? 0),
    cloudCover: Number(clouds24[i] ?? 0),
    humidity: Number(hums24[i] ?? 65),
    pressure: Number(press24[i] ?? 1013),
    dewpoint: Number(dews24[i] ?? 14),
    temp: Number(temps24[i] ?? 22),
    windSpeed: Number(winds24[i] ?? 8),
    weatherCode: Number(codes24[i] ?? 0),
    visibility: null,
  }));

  const rainAi = analyzePrecipitation(hourlyPoints);
  const isDay = Number(cur.is_day ?? 1);
  const tempNow = Number(cur.temperature_2m ?? 22);
  const feelsNow = Number(cur.apparent_temperature ?? tempNow);
  const windNow = Number(cur.wind_speed_10m ?? 0);
  const uvNow = Number(cur.uv_index ?? 0);
  const precipNow = Number(cur.precipitation ?? 0);
  const codeNow = Number(cur.weather_code ?? 0);
  const cloudNow = Number(cur.cloud_cover ?? 0);
  const period = getPeriodOfDay(currentHour, isDay);
  const { description, bg_class } = getWeatherDescriptionAndBg(codeNow, isDay, currentHour);
  const combinedRisk = Math.max(rainAi.risk_score, precipNow > 0.1 ? 70 : 0);

  const clothing = getClothingAdvice(tempNow, windNow, precipNow, uvNow, isDay, period, combinedRisk);
  const activities = getActivityRecommendations(tempNow, windNow, precipNow, cloudNow, period, combinedRisk);
  const contextual = getContextualAdvice(tempNow, windNow, precipNow, uvNow, isDay, currentHour, combinedRisk);
  const alerts = generateHealthAlerts(tempNow, windNow, uvNow, codeNow, precipNow);

  const sunriseToday = daily.sunrise?.[0]?.split('T')[1]?.slice(0, 5) || '06:00';
  const sunsetToday = daily.sunset?.[0]?.split('T')[1]?.slice(0, 5) || '18:05';

  const bundle = {
    city,
    country,
    lat,
    lon,
    weather: {
      current: {
        temperature: Math.round(tempNow),
        feels_like: Math.round(feelsNow),
        humidity: Math.round(Number(cur.relative_humidity_2m ?? 60)),
        wind_speed: Math.round(windNow),
        wind_deg: Math.round(Number(cur.wind_direction_10m ?? 45)),
        pressure: Math.round(Number(cur.pressure_msl ?? 1013)),
        uvi: Math.round(uvNow * 10) / 10,
        rain_probability: Math.max(Math.round(Number(cur.precipitation_probability ?? 0)), rainAi.max_prob),
        description,
        icon: iconKeyFromWmo(codeNow, isDay),
        sunrise: sunriseToday,
        sunset: sunsetToday,
        is_day: isDay,
        bg_condition: bg_class,
      },
      hourly: times24.map((t, i) => ({
        time: t,
        hour: t.split('T')[1]?.slice(0, 5) || '00:00',
        temperature: Math.round(Number(temps24[i] ?? tempNow)),
        rain_probability: Math.round(Number(probs24[i] ?? 0)),
        icon: iconKeyFromWmo(Number(codes24[i] ?? 0), isDay),
      })),
      daily: (daily.time || []).slice(0, 7).map((d: string, i: number) => ({
        date: d,
        temp_max: Math.round(Number(daily.temperature_2m_max?.[i] ?? tempNow)),
        temp_min: Math.round(Number(daily.temperature_2m_min?.[i] ?? tempNow - 4)),
        rain_probability: Math.round(Number(daily.precipitation_probability_max?.[i] ?? 0)),
        precipitation_sum: Math.round(Number(daily.precipitation_sum?.[i] ?? 0) * 10) / 10,
        wind_max: Math.round(Number(daily.wind_speed_10m_max?.[i] ?? 0)),
        uv_max: Math.round(Number(daily.uv_index_max?.[i] ?? 0) * 10) / 10,
        icon: iconKeyFromWmo(Number(daily.weather_code?.[i] ?? 0), 1),
        description: getWeatherDescriptionAndBg(Number(daily.weather_code?.[i] ?? 0), 1, 12).description,
      })),
    },
    _full_insights: {
      dynamic_titles: {
        headline:
          rainAi.risk_level === 'high'
            ? `Veille pluie active sur ${city}`
            : tempNow >= 30
              ? `Chaleur marquée sur ${city}`
              : `Équilibre atmosphérique sur ${city}`,
        subheadline: `${description} · Indice de confort ${combinedRisk > 65 ? 'vigilant' : 'favorable'} pour la période ${period.replace('_', ' ')}.`,
      },
      ia_insights: {
        analyse_complete: `${rainAi.message} ${contextual.student} Côté déplacements : ${contextual.rider}`,
        conseil_vestimentaire: `${clothing.text} (${clothing.layers.join(', ')})`,
        activites_recommandees: activities.filter((a) => a.score >= 6).map((a) => `${a.name} (${a.score}/10)`),
        activites_deconseillees: activities.filter((a) => a.score < 6).map((a) => `${a.name} — ${a.reason}`),
        statut_alerte: alerts.length > 0 ? alerts[0] : rainAi.risk_level === 'high' ? 'Vigilance pluie' : 'Situation stable',
        indice_confort: `${Math.max(2, 10 - Math.round(combinedRisk / 14))}/10 — ${combinedRisk > 60 ? 'Vigilance' : 'Confortable'}`,
        conseil_special: contextual.household,
        confidence_score: rainAi.confidence,
      },
    },
  };

  const ttlMs = Math.max(1, Number(systemSettings.cache_ttl_minutes || 15)) * 60 * 1000;
  weatherCache.set(cacheKey, { data: bundle, expiresAt: Date.now() + (ttlMs || WEATHER_CACHE_TTL_MS) });
  return bundle;
}

function renderAdminGateHtml(isFirstRunClaim: boolean, prefix: string): string {
  const safePrefix = escapeHtmlServer(prefix);
  const title = isFirstRunClaim ? 'Initialisation Administrateur' : 'Connexion Administrateur';
  const eyebrow = isFirstRunClaim ? 'Configuration initiale sécurisée' : 'Accès restreint';
  const subtitle = isFirstRunClaim
    ? 'Définissez le mot de passe administrateur (8 caractères min.) pour verrouiller la console.'
    : 'Saisissez vos identifiants et résolvez la vérification de sécurité.';
  const endpoint = isFirstRunClaim ? `${prefix}/api/claim` : `${prefix}/api/login`;
  const btnText = isFirstRunClaim ? 'Activer la console admin' : 'Ouvrir la console';
  const challenge = createChallengeToken();

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title} — KGC Weather V3</title>
    <link rel="icon" type="image/png" sizes="32x32" href="/assets/logo/favicon-32.png" />
    <link rel="stylesheet" href="/css/reset.css" />
    <link rel="stylesheet" href="/css/variables.css" />
    <link rel="stylesheet" href="/css/typography.css" />
    <link rel="stylesheet" href="/css/base.css" />
    <link rel="stylesheet" href="/css/components.css" />
    <link rel="stylesheet" href="/css/utilities.css" />
  </head>
  <body>
    <main class="auth-split relative">
      <section class="auth-split__form-col">
        <div class="auth-split__form-wrap">
          <a href="/index.html?from=trailer" class="navbar__logo kgc-brand inline-block mb-8">
            <img src="/assets/logo/kgc-logo-dark.png" alt="KGC Technologies" class="kgc-brand__logo kgc-brand__logo--dark" />
            <span class="kgc-brand__text">KGC <em>Weather</em></span>
          </a>
          <p class="eyebrow mb-2">${eyebrow}</p>
          <h1 class="mb-4">${title}</h1>
          <p class="text-sm text-muted mb-6">${subtitle}</p>
          <form id="adm-gate-form" class="flex-col gap-4" data-endpoint="${escapeHtmlServer(endpoint)}">
            <div>
              <label for="adm-gate-email" class="text-xs text-muted block mb-2">E-mail administrateur</label>
              <input type="email" id="adm-gate-email" class="input" value="${escapeHtmlServer(ENV_ADMIN_EMAIL)}" required autocomplete="email" />
            </div>
            <div>
              <label for="adm-gate-password" class="text-xs text-muted block mb-2">Mot de passe</label>
              <input type="password" id="adm-gate-password" class="input" placeholder="••••••••" required autocomplete="${isFirstRunClaim ? 'new-password' : 'current-password'}" />
            </div>
            ${
              isFirstRunClaim
                ? `<div>
                    <label for="adm-gate-confirm" class="text-xs text-muted block mb-2">Confirmer le mot de passe</label>
                    <input type="password" id="adm-gate-confirm" class="input" placeholder="••••••••" required autocomplete="new-password" />
                  </div>`
                : ''
            }
            <div>
              <label for="adm-gate-challenge" class="text-xs text-muted block mb-2" id="adm-challenge-label">Vérification anti-bot : combien font ${escapeHtmlServer(challenge.question)} ?</label>
              <input type="hidden" id="adm-gate-challenge-token" value="${escapeHtmlServer(challenge.token)}" />
              <input type="number" id="adm-gate-challenge" class="input" placeholder="Réponse" required inputmode="numeric" />
            </div>
            <div class="field-error" id="adm-gate-error"></div>
            <button type="submit" id="adm-gate-submit" class="btn btn-primary btn-lg w-full mt-2">${btnText}</button>
          </form>
        </div>
      </section>
      <aside class="auth-split__visual-col">
        <img src="/assets/backgrounds/clear-night.jpg" alt="" />
        <blockquote class="auth-split__quote">
          <p class="eyebrow mb-2">Console sécurisée</p>
          <h3>« Supervision atmosphérique et modération plateforme. »</h3>
        </blockquote>
      </aside>
    </main>
    <script src="/js/storage.js"></script>
    <script>
      (function () {
        var form = document.getElementById('adm-gate-form');
        var errEl = document.getElementById('adm-gate-error');
        var btn = document.getElementById('adm-gate-submit');
        if (!form) return;
        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          errEl.textContent = '';
          var email = document.getElementById('adm-gate-email').value.trim();
          var password = document.getElementById('adm-gate-password').value;
          var confirmEl = document.getElementById('adm-gate-confirm');
          var tokenEl = document.getElementById('adm-gate-challenge-token');
          var ansEl = document.getElementById('adm-gate-challenge');
          if (confirmEl && password !== confirmEl.value) {
            errEl.textContent = 'Les mots de passe ne correspondent pas.';
            return;
          }
          btn.disabled = true;
          try {
            var res = await fetch(form.dataset.endpoint, {
              method: 'POST',
              credentials: 'same-origin',
              headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'KGCWeather'
              },
              body: JSON.stringify({
                email: email,
                password: password,
                challenge_token: tokenEl ? tokenEl.value : '',
                challenge_answer: ansEl ? ansEl.value : ''
              })
            });
            var data = await res.json().catch(function () { return {}; });
            if (!res.ok) {
              errEl.textContent = data.message || 'Authentification refusée.';
              if (data.next_challenge && tokenEl) {
                tokenEl.value = data.next_challenge.token;
                var lbl = document.getElementById('adm-challenge-label');
                if (lbl) lbl.textContent = 'Vérification anti-bot : combien font ' + data.next_challenge.question + ' ?';
                if (ansEl) ansEl.value = '';
              }
              btn.disabled = false;
              return;
            }
            if (data.user && window.storage) {
              window.storage.set('current_user', data.user);
            }
            window.location.href = '${safePrefix}';
          } catch (err) {
            errEl.textContent = 'Connexion au serveur impossible.';
            btn.disabled = false;
          }
        });
      })();
    </script>
  </body>
</html>`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  const frontendDir = path.resolve(__dirname, 'kgc-weather-frontend');

  // 1. En-têtes de sécurité sur toutes les réponses
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    if (isHttpsRequest(req)) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-ancestors 'self' https://aistudio.google.com https://*.google.com; base-uri 'self'; form-action 'self';"
    );
    next();
  });

  // 2. Journalisation d'audit automatique sur 401 / 403 / 429
  app.use((req, res, next) => {
    const p = req.path;
    if (p.startsWith('/api/') || p.startsWith('/auth/') || p.startsWith(ADMIN_PREFIX)) {
      res.on('finish', () => {
        if ([401, 403, 429].includes(res.statusCode) && !res.locals.auditLogged) {
          adminLogs.unshift({
            timestamp: new Date().toISOString(),
            actor: getAuthUser(req)?.email || 'anonyme',
            action: `http_${res.statusCode}`,
            details: `${req.method} ${p}`,
            ip: getClientIp(req),
          });
          if (adminLogs.length > 300) adminLogs.length = 300;
        }
      });
    }
    next();
  });

  // 3. Blocage traversal, fichiers sensibles, sources et anciennes routes admin
  const BLOCKED_PATH_PATTERNS = [
    /(^|\/)\./i,
    /\/package(-lock)?\.json$/i,
    /\/tsconfig\.json$/i,
    /\/metadata\.json$/i,
    /\.(ts|tsx|py|db|sqlite|sql|bak|log|env)$/i,
    /^\/(server|src)(\/|$)/i,
    /^\/admin(\.html)?$/i,
    /^\/js\/pages\/admin\.js$/i,
    /^\/yk-admin-dashboard(\/|$)/i,
  ];
  app.use((req, res, next) => {
    const rawUrl = String(req.originalUrl || '');
    const p = req.path;
    if (
      rawUrl.includes('..') ||
      /%2e%2e/i.test(rawUrl) ||
      rawUrl.includes('\\') ||
      BLOCKED_PATH_PATTERNS.some((re) => re.test(p))
    ) {
      return res.status(404).sendFile(path.join(frontendDir, '404.html'));
    }
    return next();
  });

  // 4. Blocage des User-Agents de scanners/scrapers suspects sur les API et la console admin
  const SUSPECT_UA_RE = /(sqlmap|nikto|nmap|masscan|dirbuster|gobuster|wfuzz|hydra|acunetix|nessus|scrapy|httrack|zgrab|libwww-perl)/i;
  app.use((req, res, next) => {
    const p = req.path;
    if (p.startsWith('/api/') || p.startsWith('/auth/') || p.startsWith(ADMIN_PREFIX)) {
      const ua = String(req.headers['user-agent'] || '');
      if (SUSPECT_UA_RE.test(ua)) {
        res.locals.auditLogged = true;
        adminLogs.unshift({
          timestamp: new Date().toISOString(),
          actor: 'scanner',
          action: 'blocked_ua',
          details: `${ua.slice(0, 60)} -> ${p}`,
          ip: getClientIp(req),
        });
        return res.status(403).json({ success: false, message: 'Accès bloqué.' });
      }
    }
    return next();
  });

  // 5. Limitation globale /api/* (60 req/min/IP)
  app.use('/api', (req, res, next) => {
    if (req.path === '/maintenance/status' || req.path === '/ads/active') return next();
    const ip = getClientIp(req);
    if (checkSlidingLimit(apiIpWindow, ip, MAX_API_PER_MIN, MINUTE_WINDOW_MS)) {
      res.locals.auditLogged = true;
      adminLogs.unshift({
        timestamp: new Date().toISOString(),
        actor: getAuthUser(req)?.email || 'anonyme',
        action: 'api_rate_limited',
        details: `Débit > ${MAX_API_PER_MIN}/min sur /api${req.path}`,
        ip,
      });
      return res.status(429).json({ success: false, message: 'Trop de requêtes. Patientez une minute.' });
    }
    return next();
  });

  // 6. Vérification CSRF (Origin/Referer + X-Requested-With) sur les requêtes modificatrices
  app.use((req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();

    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const origin = String(req.headers.origin || '').trim();
    const referer = String(req.headers.referer || '').trim();

    if (origin) {
      try {
        const originHost = new URL(origin).host;
        if (expectedHost && originHost !== expectedHost) {
          return res.status(403).json({ success: false, message: 'Requête cross-origin refusée.' });
        }
      } catch {
        return res.status(403).json({ success: false, message: 'En-tête Origin invalide.' });
      }
    } else if (referer) {
      try {
        const refHost = new URL(referer).host;
        if (expectedHost && refHost !== expectedHost) {
          return res.status(403).json({ success: false, message: 'Requête cross-origin refusée.' });
        }
      } catch {
        return res.status(403).json({ success: false, message: 'En-tête Referer invalide.' });
      }
    }

    const cookies = parseCookies(req.headers.cookie);
    const hasSessionCookie = Boolean(cookies[SESSION_COOKIE_NAME]);
    const hasCustomHeader = req.headers['x-requested-with'] === 'KGCWeather';
    if (hasSessionCookie && !origin && !hasCustomHeader) {
      return res.status(403).json({ success: false, message: 'En-tête de sécurité requis.' });
    }
    return next();
  });

  // 7. Statut public maintenance (toujours accessible)
  app.get('/api/maintenance/status', (_req, res) => {
    return res.json({
      success: true,
      maintenance_mode: systemSettings.maintenance_mode,
      maintenance_message:
        systemSettings.maintenance_message ||
        'KGC Weather V3 est momentanément en maintenance pour optimiser la précision de nos prévisions.',
      maintenance_until: systemSettings.maintenance_until || null,
    });
  });

  // 8. Middleware d'application réelle du mode maintenance
  app.use((req, res, next) => {
    if (!systemSettings.maintenance_mode) return next();

    const p = req.path;
    if (
      p === ADMIN_PREFIX ||
      p.startsWith(`${ADMIN_PREFIX}/`) ||
      p.startsWith('/css/') ||
      p.startsWith('/assets/') ||
      p.startsWith('/js/') ||
      p === '/manifest.json' ||
      p === '/sw.js' ||
      p === '/offline.html' ||
      p === '/auth/logout' ||
      p === '/api/auth/me' ||
      p === '/api/maintenance/status' ||
      p === '/maintenance.html'
    ) {
      return next();
    }

    const currentUser = getAuthUser(req);
    if (currentUser?.account_type === 'ADMIN') {
      return next();
    }

    if (p.startsWith('/api/') || p.startsWith('/auth/')) {
      return res.status(503).json({
        success: false,
        maintenance: true,
        maintenance_until: systemSettings.maintenance_until || null,
        message: systemSettings.maintenance_message || 'KGC Weather V3 est momentanément en maintenance.',
      });
    }

    return res.status(503).sendFile(path.join(frontendDir, 'maintenance.html'));
  });

  // ========================================
  // ROUTES D'AUTHENTIFICATION (V3)
  // ========================================
  app.post('/auth/register', (req, res) => {
    const { username, email, password, referral, country } = req.body || {};
    const cleanName = String(username || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');

    if (cleanName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanPass.length < 6 || cleanPass.length > 128) {
      return res.status(400).json({ success: false, message: 'Nom, e-mail valide et mot de passe (6+ car.) requis.' });
    }
    if (usersByEmail.has(cleanEmail)) {
      return res.status(409).json({ success: false, message: 'Un compte existe déjà avec cet e-mail.' });
    }

    const id = `u${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
    const cleanReferral = String(referral || '').trim().toUpperCase();
    const todayStr = getTodayDateStr();
    const nowIso = new Date().toISOString();
    let referrer: UserRecord | undefined;
    if (cleanReferral) {
      referrer = Array.from(usersById.values()).find((u) => u.referral_code.toUpperCase() === cleanReferral);
    }

    const newUser: UserRecord = {
      id,
      username: cleanName.slice(0, 40),
      email: cleanEmail,
      passwordHash: hashPassword(cleanPass),
      account_type: 'FREE',
      xp: cleanReferral ? 50 : 20,
      coins: 0,
      streak: 1,
      current_streak: 1,
      best_streak: 1,
      streak_start_date: todayStr,
      last_connection_date: todayStr,
      streak_dates: [todayStr],
      total_days_connected: 1,
      unlocked_badges: ['b_first'],
      level: 1,
      referral_code: `KGC-${id.slice(-4).toUpperCase()}`,
      country: String(country || '').trim().slice(0, 60),
      preferences: { theme: 'dark', language: 'fr', mode: 'citizen', unit: 'C', wind_unit: 'kmh' },
      favorites: [{ name: 'Nairobi', country: 'Kenya', lat: -1.2921, lon: 36.8219 }],
      chat_used_today: 0,
      last_wheel_spin: null,
      last_daily_login: todayStr,
      last_weather_coin_date: null,
      last_share_date: null,
      shares_today: 0,
      analyses_count: 0,
      consecutive_failures: 0,
      account_locked_until: 0,
      wheel_history: [],
      coin_history: [],
      transactions: [],
      completed_missions: [],
      created_at: nowIso,
    };

    recordCoinTransaction(newUser, 'gain', 100, 'welcome_bonus', 'Bonus bienvenue');
    if (cleanReferral) {
      recordCoinTransaction(newUser, 'gain', 100, 'referral_bonus', 'Bonus parrainage filleul');
    }
    if (referrer) {
      recordCoinTransaction(referrer, 'gain', 500, 'referral_reward', `Parrainage actif (${cleanName.slice(0, 40)})`);
    }

    usersByEmail.set(cleanEmail, newUser);
    usersById.set(id, newUser);
    adminLogs.unshift({
      timestamp: nowIso,
      actor: cleanEmail,
      action: 'user_register',
      details: `Nouveau compte ${newUser.username}`,
      ip: getClientIp(req),
    });

    const token = signJwt({ sub: newUser.id, role: newUser.account_type });
    setSessionCookie(req, res, token);
    return res.json({ success: true, user: sanitizeUser(newUser) });
  });

  app.post('/auth/login', (req, res) => {
    const ip = getClientIp(req);
    if (checkSlidingLimit(loginIpWindow, ip, MAX_LOGIN_ATTEMPTS_PER_MIN, MINUTE_WINDOW_MS)) {
      res.locals.auditLogged = true;
      adminLogs.unshift({
        timestamp: new Date().toISOString(),
        actor: String(req.body?.email || 'inconnu').slice(0, 80),
        action: 'login_rate_limited',
        details: 'Plus de 5 tentatives/minute par IP',
        ip,
      });
      return res.status(429).json({
        success: false,
        message: 'Trop de tentatives de connexion. Réessayez dans une minute.',
      });
    }

    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    const user = usersByEmail.get(cleanEmail);

    if (user && user.account_locked_until > Date.now()) {
      const waitMin = Math.max(1, Math.ceil((user.account_locked_until - Date.now()) / 60000));
      res.locals.auditLogged = true;
      return res.status(429).json({
        success: false,
        message: `Compte temporairement verrouillé (${waitMin} min) après trop d'échecs.`,
      });
    }

    if (!user || !user.passwordHash || !verifyPassword(cleanPass, user.passwordHash)) {
      if (user) {
        user.consecutive_failures = (user.consecutive_failures || 0) + 1;
        if (user.consecutive_failures >= MAX_ACCOUNT_FAILURES) {
          user.account_locked_until = Date.now() + RATE_WINDOW_MS;
          adminLogs.unshift({
            timestamp: new Date().toISOString(),
            actor: cleanEmail,
            action: 'account_locked',
            details: `Compte verrouillé 15 min après ${user.consecutive_failures} échecs consécutifs`,
            ip,
          });
        }
      }
      if (user?.account_type === 'ADMIN') {
        adminLogs.unshift({
          timestamp: new Date().toISOString(),
          actor: cleanEmail || 'inconnu',
          action: 'admin_login_failed',
          details: 'Tentative échouée sur /auth/login',
          ip,
        });
      }
      res.locals.auditLogged = true;
      return res.status(401).json({ success: false, message: 'E-mail ou mot de passe incorrect.' });
    }

    user.consecutive_failures = 0;
    user.account_locked_until = 0;

    if (user.account_type === 'ADMIN') {
      adminLogs.unshift({
        timestamp: new Date().toISOString(),
        actor: user.email,
        action: 'admin_login_success',
        details: 'Connexion administrateur réussie',
        ip,
      });
    }

    const token = signJwt({ sub: user.id, role: user.account_type });
    setSessionCookie(req, res, token);
    return res.json({ success: true, user: sanitizeUser(user) });
  });

  app.post('/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    return res.json({ success: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Non authentifié' });
    return res.json({ success: true, user: sanitizeUser(user) });
  });

  // ========================================
  // MÉTÉO & APIs PUBLIQUES
  // ========================================
  app.get('/api/weather', async (req, res) => {
    const user = getAuthUser(req);
    const cityQ = req.query.city !== undefined ? String(req.query.city).trim().slice(0, 80) : 'Nairobi';
    const lang = String(req.query.language || 'fr').toLowerCase() === 'en' ? 'en' : 'fr';
    const latQ = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    const lonQ = req.query.lon !== undefined ? Number(req.query.lon) : undefined;

    try {
      const target = await resolveCityCoords(cityQ, latQ, lonQ);
      const bundle = await fetchOpenMeteoBundle(target.name, target.lat, target.lon, target.country);
      const cur = bundle.weather.current;
      totalAnalysesCount += 1;

      const localizedTitles =
        lang === 'en'
          ? {
              headline: `${bundle.city}: ${cur.temperature}° and ${String(cur.description || '').toLowerCase()}`,
              subheadline: `Humidity ${cur.humidity}%, rain risk ${cur.rain_probability}%, wind ${cur.wind_speed} km/h.`,
            }
          : bundle._full_insights.dynamic_titles;

      const localizedInsights =
        lang === 'en'
          ? {
              ...bundle._full_insights.ia_insights,
              statut_alerte: cur.rain_probability >= 55 ? 'Rain watch' : 'Stable conditions',
              analyse_complete:
                `In ${bundle.city}, current temperature is ${cur.temperature}°C (feels like ${cur.feels_like}°C) with ${cur.humidity}% humidity. ` +
                `Precipitation risk stands at ${cur.rain_probability}% with winds around ${cur.wind_speed} km/h.`,
              conseil_vestimentaire:
                cur.temperature >= 27
                  ? 'Wear light breathable cotton or linen layers.'
                  : cur.temperature <= 17
                    ? 'Bring a light jacket for the cooler air.'
                    : 'Comfortable mid-season clothing is ideal today.',
              conseil_special:
                cur.rain_probability >= 40
                  ? 'Keep a compact umbrella handy for passing showers.'
                  : 'Conditions remain favorable for outdoor plans.',
            }
          : bundle._full_insights.ia_insights;

      return res.json({
        success: true,
        language: lang,
        city: bundle.city,
        country: bundle.country,
        lat: bundle.lat,
        lon: bundle.lon,
        weather: bundle.weather,
        dynamic_titles: user ? localizedTitles : null,
        ia_insights: user ? localizedInsights : null,
      });
    } catch (err: any) {
      if (Number(err?.status) === 404) {
        return res.status(404).json({
          success: false,
          message: lang === 'en' ? 'City not found' : 'Ville introuvable',
        });
      }
      return res.status(503).json({
        success: false,
        message: lang === 'en' ? 'Weather service temporarily unavailable' : 'Service météo temporairement indisponible',
      });
    }
  });

  app.get('/api/geolocate', async (req, res) => {
    const ip = getClientIp(req);
    const isPrivate =
      ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip.startsWith('192.168.') || ip.startsWith('10.');
    try {
      const targetUrl = isPrivate ? 'http://ip-api.com/json/' : `http://ip-api.com/json/${encodeURIComponent(ip)}`;
      const resp = await fetch(targetUrl);
      if (resp.ok) {
        const d: any = await resp.json();
        if (d.status === 'success' && d.city) {
          return res.json({ success: true, city: d.city, country: d.country || '', lat: d.lat, lon: d.lon });
        }
      }
    } catch {
      // Repli Nairobi ci-dessous
    }
    return res.json({ success: true, city: 'Nairobi', country: 'Kenya', lat: -1.2921, lon: 36.8219 });
  });

  app.get('/api/featured-cities', async (_req, res) => {
    const featured = AFRICAN_CITIES.slice(0, 6);
    const results = await Promise.all(
      featured.map(async (c) => {
        try {
          const b = await fetchOpenMeteoBundle(c.name, c.lat, c.lon, c.country);
          return {
            name: c.name,
            country: c.country,
            temperature: b.weather.current.temperature,
            description: b.weather.current.description,
            icon: b.weather.current.icon,
          };
        } catch {
          return { name: c.name, country: c.country, temperature: '--', description: 'Indisponible', icon: 'cloud' };
        }
      })
    );
    return res.json({ success: true, cities: results });
  });

  app.get('/api/news', (req, res) => {
    const user = getAuthUser(req);
    const reqCountry = String(req.query.country || user?.country || '').trim().toLowerCase();
    const userTier = user ? user.account_type : 'FREE';

    const filtered = announcements.filter((a) => {
      if (!a.is_active) return false;
      if (a.scope === 'FREE' && userTier !== 'FREE') return false;
      if (a.scope === 'PREMIUM' && userTier !== 'PREMIUM' && userTier !== 'ADMIN') return false;
      if (a.target_country && reqCountry && a.target_country.toLowerCase() !== reqCountry) return false;
      if (a.target_country && !reqCountry) return false;
      return true;
    });

    return res.json({
      success: true,
      announcements: filtered,
      dispatches: [
        { id: 1, region: 'Bassin du Kivu', title: 'Brises lacustres modérées et matinées claires sur le bassin.', date: '2026-12-08' },
        { id: 2, region: 'Afrique de l’Ouest', title: 'Alizés atlantiques rafraîchissants le long du littoral sénégalais.', date: '2026-12-08' },
        { id: 3, region: 'Hauts Plateaux', title: 'Amplitude thermique marquée entre l’aube et midi sur Nairobi et Kigali.', date: '2026-12-08' },
      ],
    });
  });

  app.get('/api/ads/active', (req, res) => {
    const page = String(req.query.page || 'all').toLowerCase();
    const active = adsStore.filter((ad) => ad.active && (ad.placement === 'all' || ad.placement === page));
    return res.json({ success: true, ads: active.slice(0, 3) });
  });

  app.post('/api/ads/:id/click', (req, res) => {
    const id = Number(req.params.id);
    const ad = adsStore.find((item) => item.id === id);
    if (!ad) return res.status(404).json({ success: false, message: 'Publicité introuvable' });
    ad.clicks += 1;
    return res.json({ success: true, clicks: ad.clicks });
  });

  app.get('/api/weather/background', (req, res) => {
    const cond = String(req.query.condition || 'clear-day');
    const allowed = ['clear-day', 'clear-night', 'clouds', 'rain', 'storm', 'fog', 'snow', 'dawn-dusk'];
    const safe = allowed.includes(cond) ? cond : 'clear-day';
    return res.json({ success: true, condition: safe, url: `/assets/backgrounds/${safe}.jpg` });
  });

  // Planificateur d'événements (-50 coins par utilisation, membres connectés)
  app.post('/api/event/planner', async (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Connectez-vous pour évaluer un créneau dans le planificateur.',
      });
    }

    if (user.coins < PLANNER_COIN_COST) {
      return res.status(402).json({
        success: false,
        error: 'insufficient_coins',
        required: PLANNER_COIN_COST,
        coins: user.coins,
        kgc_coins: user.coins,
        message: `Solde insuffisant : ${PLANNER_COIN_COST} KGC Coins requis.`,
      });
    }

    const { city = 'Nairobi', date, event_type = 'Sortie extérieure' } = req.body || {};
    const cleanCity = String(city).trim().slice(0, 80);
    const cleanType = String(event_type).trim().slice(0, 80);

    try {
      const target = await resolveCityCoords(cleanCity);
      const bundle = await fetchOpenMeteoBundle(target.name, target.lat, target.lon, target.country);
      const day = bundle.weather.daily.find((d: any) => d.date === date) || bundle.weather.daily[0];
      const rainProb = day?.rain_probability ?? 20;
      const windMax = day?.wind_max ?? 12;

      let risk_level: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
      let score = 9;
      if (rainProb >= 65 || windMax >= 38) {
        risk_level = 'HIGH';
        score = 3;
      } else if (rainProb >= 35 || windMax >= 25) {
        risk_level = 'MEDIUM';
        score = 6;
      }

      // Débit uniquement après succès météo complet
      recordCoinTransaction(user, 'spend', PLANNER_COIN_COST, 'planner', `Planificateur · ${bundle.city}`);
      user.analyses_count += 1;
      totalAnalysesCount += 1;

      return res.json({
        success: true,
        locked: false,
        cost: PLANNER_COIN_COST,
        coins: user.coins,
        kgc_coins: user.coins,
        city: bundle.city,
        date: day?.date,
        event_type: cleanType,
        risk_level,
        score,
        temperature_range: `${day?.temp_min}° — ${day?.temp_max}°`,
        rain_probability: rainProb,
        recommendations: [
          rainProb >= 40
            ? 'Prévoir une solution de repli couverte ou des parapluies.'
            : 'Conditions sèches favorables à l’installation extérieure.',
          windMax >= 25
            ? 'Sécuriser tentes, bâches et supports légers contre le vent.'
            : 'Vent modéré sans contrainte logistique.',
          `Températures attendues entre ${day?.temp_min}°C et ${day?.temp_max}°C.`,
        ],
        conseil_special:
          risk_level === 'HIGH'
            ? `Vigilance élevée pour « ${cleanType} » à ${bundle.city} : privilégiez un créneau abrité.`
            : `Créneau favorable pour « ${cleanType} » à ${bundle.city}.`,
      });
    } catch (err: any) {
      if (Number(err?.status) === 404) {
        return res.status(404).json({ success: false, message: 'Ville introuvable' });
      }
      return res.status(503).json({ success: false, message: 'Analyse impossible actuellement.' });
    }
  });

  // Retours bulletin
  app.post('/api/feedback', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Connexion requise pour voter.' });
    const { city = 'Nairobi', type } = req.body || {};
    const key = String(city).toLowerCase().slice(0, 80);
    if (!feedbackMap.has(key)) feedbackMap.set(key, { likes: 12, dislikes: 1, userVotes: new Set() });
    const entry = feedbackMap.get(key)!;
    if (type === 'like') entry.likes += 1;
    if (type === 'dislike') entry.dislikes += 1;
    entry.userVotes.add(user.id);
    return res.json({ success: true, likes: entry.likes, dislikes: entry.dislikes });
  });

  app.get('/api/feedback/stats', (req, res) => {
    const key = String(req.query.city || 'Nairobi').toLowerCase().slice(0, 80);
    const entry = feedbackMap.get(key) || { likes: 12, dislikes: 1, userVotes: new Set() };
    return res.json({ success: true, likes: entry.likes, dislikes: entry.dislikes });
  });

  app.get('/api/feedback/check', (req, res) => {
    const user = getAuthUser(req);
    const key = String(req.query.city || 'Nairobi').toLowerCase().slice(0, 80);
    const entry = feedbackMap.get(key);
    return res.json({ success: true, voted: Boolean(user && entry?.userVotes.has(user.id)) });
  });

  // ========================================
  // SÉRIES (STREAKS TYPE DUOLINGO)
  // ========================================
  app.get('/api/streak', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    return res.json({
      success: true,
      coins: user.coins,
      kgc_coins: user.coins,
      ...buildStreakState(user),
    });
  });

  app.post('/api/streak/check', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    const result = performStreakCheckIn(user);
    return res.json({
      success: true,
      coins: user.coins,
      kgc_coins: user.coins,
      unlocked_badges: user.unlocked_badges,
      ...result,
    });
  });

  // ========================================
  // ROUTES UTILISATEUR PROTÉGÉES / CHAT / COINS / ROUE
  // ========================================
  app.get('/api/chat/quota', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    const limit = user.account_type === 'FREE' ? systemSettings.free_daily_chat_limit : 9999;
    const remaining = Math.max(0, limit - user.chat_used_today);
    const conversations = conversationsByUser.get(user.id) || [];
    return res.json({
      success: true,
      plan: user.account_type,
      limit,
      used: user.chat_used_today,
      remaining,
      coins: user.coins,
      kgc_coins: user.coins,
      chat_coin_cost: CHAT_COIN_COST,
      conversations: conversations.map((c) => ({
        id: c.id,
        title: c.title,
        city: c.city,
        updated_at: c.updated_at,
        messages: c.messages,
      })),
    });
  });

  app.post('/api/chat/send', async (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });

    if (checkSlidingLimit(chatUserWindow, user.id, MAX_CHAT_PER_MIN, MINUTE_WINDOW_MS)) {
      res.locals.auditLogged = true;
      adminLogs.unshift({
        timestamp: new Date().toISOString(),
        actor: user.email,
        action: 'chat_rate_limited',
        details: `Débit chat > ${MAX_CHAT_PER_MIN}/min`,
        ip: getClientIp(req),
      });
      return res.status(429).json({ success: false, message: 'Trop de messages envoyés en une minute.' });
    }

    const { message, city = 'Nairobi', conversation_id, language = 'fr', pay_with_coins = false } = req.body || {};
    const lang = String(language).toLowerCase() === 'en' ? 'en' : 'fr';

    const limit = user.account_type === 'FREE' ? systemSettings.free_daily_chat_limit : 9999;
    const beyondFreeLimit = user.account_type === 'FREE' && user.chat_used_today >= limit;

    if (beyondFreeLimit) {
      if (!pay_with_coins) {
        return res.status(402).json({
          success: false,
          error: 'quota_paywall',
          paywall: true,
          cost: CHAT_COIN_COST,
          coins: user.coins,
          kgc_coins: user.coins,
          message:
            lang === 'en'
              ? `Daily limit reached (${limit}/${limit}). Continue for ${CHAT_COIN_COST} coins?`
              : `Limite atteinte (${limit}/${limit}). Continuer avec ${CHAT_COIN_COST} coins ?`,
        });
      }
      if (user.coins < CHAT_COIN_COST) {
        return res.status(402).json({
          success: false,
          error: 'insufficient_coins',
          required: CHAT_COIN_COST,
          coins: user.coins,
          kgc_coins: user.coins,
          message:
            lang === 'en'
              ? `Insufficient balance (${CHAT_COIN_COST} coins required).`
              : `Solde insuffisant (${CHAT_COIN_COST} coins requis).`,
        });
      }
    }

    const cleanMsg = String(message || '').trim().slice(0, 1500);
    if (!cleanMsg) {
      return res.status(400).json({
        success: false,
        message: lang === 'en' ? 'Empty message.' : 'Message vide.',
      });
    }

    try {
      const target = await resolveCityCoords(String(city).slice(0, 80));
      const bundle = await fetchOpenMeteoBundle(target.name, target.lat, target.lon, target.country);
      const cur = bundle.weather.current;
      const outlook = bundle.weather.daily
        .slice(0, 4)
        .map((d: any) => `${d.date}: ${d.temp_min}°C-${d.temp_max}°C, pluie/rain ${d.rain_probability}%`)
        .join(' | ');

      if (!geminiClient) {
        return res.status(503).json({
          success: false,
          error: 'missing_api_key',
          message:
            lang === 'en'
              ? 'AI service is not configured. Please check GEMINI_API_KEY in Settings > Secrets.'
              : 'Service IA non configuré. Vérifiez GEMINI_API_KEY dans Settings > Secrets.',
        });
      }

      const list = conversationsByUser.get(user.id) || [];
      let conv = list.find((c) => c.id === conversation_id);
      const historyLines = conv
        ? conv.messages
            .slice(-6)
            .map((m) => `${m.role === 'user' ? 'User' : 'KGCAI'}: ${m.content}`)
            .join('\n')
        : '';

      const systemInstruction =
        lang === 'en'
          ? [
              `You are KGCAI, the warm, human weather advisor for KGC Weather V3.`,
              `Reply naturally in English in 2 to 4 concise sentences unless the user asks for details.`,
              `Do not repeat a canned template; adapt strictly to the user's question and the live weather context below.`,
              `Live weather for ${bundle.city} (${bundle.country}):`,
              `- Temperature: ${cur.temperature}°C (feels like ${cur.feels_like}°C)`,
              `- Condition: ${cur.description}`,
              `- Humidity: ${cur.humidity}% | Wind: ${cur.wind_speed} km/h | UV: ${cur.uvi} | Rain chance: ${cur.rain_probability}%`,
              `- 4-day outlook: ${outlook}`,
            ].join('\n')
          : [
              `Tu es KGCAI, le conseiller météo chaleureux et humain de KGC Weather V3.`,
              `Réponds naturellement en français en 2 à 4 phrases concises (sauf si l'utilisateur demande plus de détails).`,
              `Ne récite jamais un texte figé : adapte-toi précisément à la question posée et aux données météo en direct ci-dessous.`,
              `Météo en direct à ${bundle.city} (${bundle.country}) :`,
              `- Température : ${cur.temperature}°C (ressenti ${cur.feels_like}°C)`,
              `- Conditions : ${cur.description}`,
              `- Humidité : ${cur.humidity}% | Vent : ${cur.wind_speed} km/h | UV : ${cur.uvi} | Risque de pluie : ${cur.rain_probability}%`,
              `- Tendance 4 jours : ${outlook}`,
            ].join('\n');

      const promptContents = historyLines ? `${historyLines}\nUser: ${cleanMsg}` : cleanMsg;

      const aiResponse = await geminiClient.models.generateContent({
        model: KGCAI_MODEL,
        contents: promptContents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });

      const reply = String(aiResponse.text || '').trim();
      if (!reply) {
        return res.status(502).json({
          success: false,
          error: 'empty_model_response',
          message:
            lang === 'en'
              ? 'The AI model returned an empty response. Please try again.'
              : 'Le modèle IA a renvoyé une réponse vide. Réessayez.',
        });
      }

      // Débit uniquement après réponse valide de Gemini
      let coinsSpent = 0;
      if (beyondFreeLimit && pay_with_coins) {
        recordCoinTransaction(user, 'spend', CHAT_COIN_COST, 'chat_paid', 'Message KGCAI supplémentaire');
        coinsSpent = CHAT_COIN_COST;
      }
      user.chat_used_today += 1;

      if (!conv) {
        conv = {
          id: `conv_${Date.now().toString(36)}`,
          title: cleanMsg.slice(0, 36),
          city: bundle.city,
          messages: [],
          updated_at: new Date().toISOString(),
        };
        list.unshift(conv);
        conversationsByUser.set(user.id, list);
      }
      const now = new Date().toISOString();
      conv.messages.push({ role: 'user', content: cleanMsg, timestamp: now });
      conv.messages.push({ role: 'assistant', content: reply, timestamp: now });
      conv.updated_at = now;

      return res.json({
        success: true,
        conversation_id: conv.id,
        reply,
        source: 'gemini',
        model: KGCAI_MODEL,
        language: lang,
        coins: user.coins,
        kgc_coins: user.coins,
        coins_spent: coinsSpent,
        quota: {
          plan: user.account_type,
          limit,
          used: user.chat_used_today,
          remaining: Math.max(0, limit - user.chat_used_today),
          chat_coin_cost: CHAT_COIN_COST,
        },
      });
    } catch (err: any) {
      const status = Number(err?.status) || 503;
      return res.status(status >= 400 && status < 600 ? status : 503).json({
        success: false,
        error: 'llm_error',
        message:
          lang === 'en'
            ? `Unable to reach the AI model right now (${status}).`
            : `Impossible de joindre le modèle IA pour le moment (${status}).`,
      });
    }
  });

  app.get('/api/coins/balance', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    return res.json({
      success: true,
      coins: user.coins,
      kgc_coins: user.coins,
      history: (user.coin_history || []).slice(0, 20),
    });
  });

  app.get('/api/coins/transactions', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    return res.json({
      success: true,
      coins: user.coins,
      kgc_coins: user.coins,
      transactions: (user.transactions || []).slice(0, 50),
    });
  });

  app.post('/api/coins/spend', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    const rawAmount = Number(req.body?.amount);
    if (!Number.isInteger(rawAmount) || rawAmount <= 0 || rawAmount > 10000) {
      return res.status(400).json({ success: false, message: 'Montant invalide.' });
    }
    const actionLabel = String(req.body?.action || 'Action KGC').slice(0, 60);
    if (user.coins < rawAmount) {
      return res.status(402).json({
        success: false,
        error: 'insufficient_coins',
        message: 'Solde insuffisant — Gagnez des coins',
        coins: user.coins,
        kgc_coins: user.coins,
      });
    }
    recordCoinTransaction(user, 'spend', rawAmount, 'manual_spend', actionLabel);
    return res.json({
      success: true,
      spent: rawAmount,
      coins: user.coins,
      kgc_coins: user.coins,
      history: (user.coin_history || []).slice(0, 20),
    });
  });

  app.post('/api/coins/daily-login', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    const today = getTodayDateStr();
    if (user.last_daily_login === today) {
      return res.json({
        success: true,
        awarded: 0,
        coins: user.coins,
        kgc_coins: user.coins,
        streak: user.current_streak,
      });
    }
    user.last_daily_login = today;
    recordCoinTransaction(user, 'gain', DAILY_LOGIN_COINS, 'daily_login', 'Connexion quotidienne');
    return res.json({
      success: true,
      awarded: DAILY_LOGIN_COINS,
      coins: user.coins,
      kgc_coins: user.coins,
      streak: user.current_streak,
    });
  });

  app.post('/api/coins/weather-view', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    const today = getTodayDateStr();
    if (user.last_weather_coin_date === today) {
      return res.json({ success: true, awarded: 0, coins: user.coins, kgc_coins: user.coins });
    }
    user.last_weather_coin_date = today;
    recordCoinTransaction(user, 'gain', WEATHER_VIEW_COINS, 'weather_view', 'Consultation bulletin météo');
    return res.json({ success: true, awarded: WEATHER_VIEW_COINS, coins: user.coins, kgc_coins: user.coins });
  });

  app.post('/api/coins/share', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    const today = getTodayDateStr();
    if (user.last_share_date !== today) {
      user.last_share_date = today;
      user.shares_today = 0;
    }
    if (user.shares_today >= MAX_SHARES_PER_DAY) {
      return res.json({
        success: true,
        awarded: 0,
        shares_today: user.shares_today,
        remaining_today: 0,
        coins: user.coins,
        kgc_coins: user.coins,
        message: 'Limite de 3 partages récompensés atteinte pour aujourd’hui.',
      });
    }
    user.shares_today += 1;
    recordCoinTransaction(user, 'gain', SHARE_COINS, 'share', `Partage météo (${user.shares_today}/${MAX_SHARES_PER_DAY})`);
    return res.json({
      success: true,
      awarded: SHARE_COINS,
      shares_today: user.shares_today,
      remaining_today: Math.max(0, MAX_SHARES_PER_DAY - user.shares_today),
      coins: user.coins,
      kgc_coins: user.coins,
    });
  });

  app.get('/api/gamification/stats', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });

    const level = Math.floor(user.xp / 100) + 1;
    user.level = level;
    const streakState = buildStreakState(user);
    const missions = Object.entries(AUTHORITATIVE_MISSIONS).map(([id, def]) => ({
      id,
      title: def.title,
      xp: def.xp,
      coins: def.coins,
      completed: user.completed_missions.includes(id),
    }));
    const badges = [
      { id: 'b_first', name: 'Premier Regard', desc: 'Compte activé sur KGC V3', unlocked: true },
      {
        id: 'b_streak',
        name: 'Vigie Régulière',
        desc: 'Série de 7 jours actifs',
        unlocked: user.best_streak >= 7 || user.current_streak >= 7 || user.unlocked_badges.includes('b_streak'),
      },
      { id: 'b_coins', name: 'Trésor Atmosphérique', desc: 'Cumuler 300 KGC Coins', unlocked: user.coins >= 300 },
      { id: 'b_master', name: 'Maître du Climat', desc: 'Atteindre 500 XP', unlocked: user.xp >= 500 },
      {
        id: 'b_centenaire',
        name: 'Flamme Centenaire',
        desc: 'Série de 100 jours consécutifs',
        unlocked: user.unlocked_badges.includes('b_centenaire') || user.best_streak >= 100,
      },
    ];
    return res.json({
      success: true,
      streak: user.current_streak,
      current_streak: user.current_streak,
      best_streak: user.best_streak,
      streak_state: streakState,
      level,
      xp: user.xp,
      xp_in_level: user.xp % 100,
      next_level_xp: 100,
      coins: user.coins,
      kgc_coins: user.coins,
      referral_code: user.referral_code,
      coin_history: (user.coin_history || []).slice(0, 20),
      transactions: (user.transactions || []).slice(0, 20),
      missions,
      badges,
    });
  });

  app.post('/api/gamification/claim', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    const missionId = String(req.body?.mission_id || '').trim();
    const def = AUTHORITATIVE_MISSIONS[missionId];
    if (!def) {
      return res.status(400).json({ success: false, message: 'Mission inconnue.' });
    }
    if (!user.completed_missions.includes(missionId)) {
      user.completed_missions.push(missionId);
      user.xp += def.xp;
      user.level = Math.floor(user.xp / 100) + 1;
      recordCoinTransaction(user, 'gain', def.coins, 'mission', `Mission validée (${def.title})`);
    }
    return res.json({ success: true, xp: user.xp, coins: user.coins, kgc_coins: user.coins, level: user.level });
  });

  // Statut et validation de la mission spéciale Facebook (+50 coins, unique)
  app.get('/api/missions/status', (req, res) => {
    const user = getAuthUser(req);
    const fbCompleted = Boolean(user && user.completed_missions.includes('facebook_follow'));
    const followersCount = getFacebookFollowersCount();
    const specialMission = {
      id: 'facebook_follow',
      title: 'Suivre KGC sur Facebook',
      description: 'Rejoignez la communauté KGC',
      reward: FACEBOOK_FOLLOW_COINS,
      xp: FACEBOOK_FOLLOW_XP,
      type: 'one_time',
      completed: fbCompleted,
      followers_count: followersCount,
    };

    const dailyMissions = Object.entries(AUTHORITATIVE_MISSIONS).map(([id, def]) => ({
      id,
      title: def.title,
      xp: def.xp,
      coins: def.coins,
      type: 'daily',
      completed: Boolean(user && user.completed_missions.includes(id)),
    }));

    return res.json({
      success: true,
      authenticated: Boolean(user),
      facebook_follow_completed: fbCompleted,
      facebook_followers_count: followersCount,
      reward: FACEBOOK_FOLLOW_COINS,
      xp: FACEBOOK_FOLLOW_XP,
      missions: [specialMission, ...dailyMissions],
    });
  });

  app.post('/api/missions/complete-facebook', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });

    if (user.completed_missions.includes('facebook_follow')) {
      return res.json({
        success: true,
        already_completed: true,
        awarded: 0,
        coins: user.coins,
        kgc_coins: user.coins,
        xp: user.xp,
        level: user.level,
        facebook_follow_completed: true,
        facebook_followers_count: getFacebookFollowersCount(),
        message: 'Mission Facebook déjà accomplie.',
      });
    }

    user.completed_missions.push('facebook_follow');
    user.xp += FACEBOOK_FOLLOW_XP;
    user.level = Math.floor(user.xp / 100) + 1;
    recordCoinTransaction(user, 'gain', FACEBOOK_FOLLOW_COINS, 'facebook_follow', 'Mission Facebook — Suivre KGC');

    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: user.email,
      action: 'mission_facebook_completed',
      details: `+${FACEBOOK_FOLLOW_COINS} KGC Coins crédités`,
      ip: getClientIp(req),
    });

    return res.json({
      success: true,
      already_completed: false,
      awarded: FACEBOOK_FOLLOW_COINS,
      xp_awarded: FACEBOOK_FOLLOW_XP,
      coins: user.coins,
      kgc_coins: user.coins,
      xp: user.xp,
      level: user.level,
      facebook_follow_completed: true,
      facebook_followers_count: getFacebookFollowersCount(),
    });
  });

  // Enregistrement du consentement cookies (audit léger sans données sensibles)
  app.post('/api/cookies/consent', (req, res) => {
    const user = getAuthUser(req);
    const rawAction = req.body?.action === 'accepted' ? 'accepted' : 'refused';
    const rawPage = String(req.body?.page || '/').slice(0, 120);
    const ts = new Date().toISOString();
    cookieConsentLogs.unshift({
      action: rawAction,
      page: rawPage,
      timestamp: ts,
      user_id: user ? user.id : null,
    });
    if (cookieConsentLogs.length > 500) cookieConsentLogs.length = 500;
    return res.json({ success: true, action: rawAction, timestamp: ts });
  });

  app.get('/api/wheel/can-spin', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    const today = getTodayDateStr();
    const canSpin = user.last_wheel_spin !== today;
    return res.json({
      success: true,
      can_spin: canSpin,
      history: user.wheel_history,
      coins: user.coins,
      kgc_coins: user.coins,
    });
  });

  app.post('/api/wheel/spin', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    const today = getTodayDateStr();
    if (user.last_wheel_spin === today) {
      return res.status(429).json({ success: false, message: 'Déjà tourné aujourd’hui' });
    }

    // Tirage pondéré strict : 10(35%), 20(25%), 50(20%), 100(12%), 200(5%), 500(2%), 1000(1%)
    const roll = crypto.randomInt(0, 100);
    let cumulative = 0;
    let index = 0;
    for (let i = 0; i < WHEEL_SEGMENTS.length; i += 1) {
      cumulative += WHEEL_SEGMENTS[i].weight;
      if (roll < cumulative) {
        index = i;
        break;
      }
    }

    const chosen = WHEEL_SEGMENTS[index];
    recordCoinTransaction(user, 'gain', chosen.amount, 'wheel', `Roue de la fortune (${chosen.label})`);
    user.xp += 15;
    user.level = Math.floor(user.xp / 100) + 1;
    user.last_wheel_spin = today;
    user.wheel_history.unshift({ date: today, reward: chosen.label, amount: chosen.amount });

    return res.json({
      success: true,
      segment_index: index,
      reward: {
        type: chosen.type,
        value: chosen.amount,
        amount: chosen.amount,
        label: chosen.label,
        message: chosen.label,
        is_jackpot: chosen.amount === 1000,
      },
      xp: user.xp,
      coins: user.coins,
      kgc_coins: user.coins,
      history: user.wheel_history,
    });
  });

  app.get('/api/user/profile', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    return res.json({ success: true, user: sanitizeUser(user) });
  });

  function handleUpdateSettings(req: express.Request, res: express.Response) {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    const { preferences, favorites } = req.body || {};

    if (preferences && typeof preferences === 'object') {
      const allowedThemes = ['dark', 'light', 'auto', 'contrast'];
      if (allowedThemes.includes(preferences.theme)) user.preferences.theme = preferences.theme;
      if (preferences.language === 'fr' || preferences.language === 'en') user.preferences.language = preferences.language;
      if (preferences.unit === 'C' || preferences.unit === 'F') user.preferences.unit = preferences.unit;
      if (preferences.wind_unit === 'kmh' || preferences.wind_unit === 'mph') user.preferences.wind_unit = preferences.wind_unit;
      if (typeof preferences.mode === 'string' && preferences.mode.trim()) {
        user.preferences.mode = preferences.mode.trim().slice(0, 30);
      }
    }

    if (Array.isArray(favorites)) {
      user.favorites = favorites
        .slice(0, 20)
        .filter((f) => f && typeof f.name === 'string' && f.name.trim())
        .map((f) => ({
          name: String(f.name).trim().slice(0, 60),
          country: String(f.country || '').trim().slice(0, 60),
          lat: Number.isFinite(Number(f.lat)) ? Number(f.lat) : 0,
          lon: Number.isFinite(Number(f.lon)) ? Number(f.lon) : 0,
        }));
    }

    return res.json({ success: true, user: sanitizeUser(user) });
  }

  app.put('/api/user/settings', handleUpdateSettings);
  app.post('/api/user/settings', handleUpdateSettings);

  app.delete('/api/user/profile', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    if (user.account_type === 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Le compte administrateur ne peut pas être supprimé ici.' });
    }
    usersByEmail.delete(user.email);
    usersById.delete(user.id);
    clearSessionCookie(req, res);
    return res.json({ success: true });
  });

  // ========================================
  // ESPACE ADMIN SÉCURISÉ (URL SECRÈTE)
  // ========================================
  function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'Authentification requise' });
    if (user.account_type !== 'ADMIN') return res.status(403).json({ success: false, message: 'Accès administrateur requis' });
    (req as any).adminUser = user;
    return next();
  }

  app.get([ADMIN_PREFIX, `${ADMIN_PREFIX}/`], (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = getAuthUser(req);
    if (user && user.account_type !== 'ADMIN') {
      return res.status(404).sendFile(path.join(frontendDir, '404.html'));
    }
    if (!user) {
      const needsClaim = !ENV_ADMIN_PASSCODE && !adminClaimed;
      return res.status(200).type('html').send(renderAdminGateHtml(needsClaim, ADMIN_PREFIX));
    }

    const rawAdminHtml = fs.readFileSync(path.join(frontendDir, 'admin.html'), 'utf8');
    const rendered = rawAdminHtml
      .replace('<meta name="kgc-admin-base" content="" />', `<meta name="kgc-admin-base" content="${escapeHtmlServer(ADMIN_PREFIX)}" />`)
      .replace('<!-- ADMIN_SCRIPT_TAG -->', `<script src="${escapeHtmlServer(ADMIN_PREFIX)}/assets/admin.js"></script>`);
    return res.status(200).type('html').send(rendered);
  });

  app.get(`${ADMIN_PREFIX}/assets/admin.js`, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = getAuthUser(req);
    if (!user || user.account_type !== 'ADMIN') {
      return res.status(404).sendFile(path.join(frontendDir, '404.html'));
    }
    return res.type('application/javascript').sendFile(path.join(frontendDir, 'js/pages/admin.js'));
  });

  app.get(`${ADMIN_PREFIX}/api/challenge`, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ success: true, ...createChallengeToken() });
  });

  app.post(`${ADMIN_PREFIX}/api/claim`, (req, res) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(adminLoginFailures, ip);
    if (rate.blocked) {
      return res.status(429).json({ success: false, message: `Trop de tentatives. Réessayez dans ${rate.retryMinutes} min.` });
    }
    if (ENV_ADMIN_PASSCODE || adminClaimed) {
      return res.status(403).json({ success: false, message: 'Le compte administrateur est déjà configuré.' });
    }
    const { email, password, challenge_token, challenge_answer } = req.body || {};
    if (!verifyChallenge(challenge_token, challenge_answer)) {
      recordLoginFailure(adminLoginFailures, ip, 'admin_claim', String(email || ''));
      return res.status(400).json({
        success: false,
        message: 'Vérification anti-bot incorrecte.',
        next_challenge: createChallengeToken(),
      });
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanPass.length < 8 || cleanPass.length > 128) {
      recordLoginFailure(adminLoginFailures, ip, 'admin_claim', cleanEmail);
      return res.status(400).json({
        success: false,
        message: 'E-mail valide et mot de passe de 8 caractères minimum requis.',
        next_challenge: createChallengeToken(),
      });
    }

    usersByEmail.delete(adminRecord.email);
    adminRecord.email = cleanEmail;
    adminRecord.passwordHash = hashPassword(cleanPass);
    usersByEmail.set(cleanEmail, adminRecord);
    adminClaimed = true;
    adminLoginFailures.delete(ip);

    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: cleanEmail,
      action: 'admin_claim',
      details: 'Configuration initiale du compte administrateur',
      ip,
    });

    const token = signJwt({ sub: adminRecord.id, role: adminRecord.account_type });
    setSessionCookie(req, res, token);
    return res.json({ success: true, user: sanitizeUser(adminRecord) });
  });

  app.post(`${ADMIN_PREFIX}/api/login`, (req, res) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(adminLoginFailures, ip);
    if (rate.blocked) {
      return res.status(429).json({ success: false, message: `IP temporairement bloquée (${rate.retryMinutes} min).` });
    }

    const { email, password, challenge_token, challenge_answer } = req.body || {};
    if (!verifyChallenge(challenge_token, challenge_answer)) {
      recordLoginFailure(adminLoginFailures, ip, 'admin_login', String(email || ''));
      return res.status(400).json({
        success: false,
        message: 'Vérification anti-bot incorrecte.',
        next_challenge: createChallengeToken(),
      });
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    const target = usersByEmail.get(cleanEmail);

    if (!target || target.account_type !== 'ADMIN' || !target.passwordHash || !verifyPassword(cleanPass, target.passwordHash)) {
      recordLoginFailure(adminLoginFailures, ip, 'admin_login', cleanEmail);
      adminLogs.unshift({
        timestamp: new Date().toISOString(),
        actor: cleanEmail || 'inconnu',
        action: 'admin_login_failed',
        details: 'Échec authentification portail admin',
        ip,
      });
      res.locals.auditLogged = true;
      return res.status(401).json({
        success: false,
        message: 'Identifiants administrateur invalides.',
        next_challenge: createChallengeToken(),
      });
    }

    adminLoginFailures.delete(ip);
    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: target.email,
      action: 'admin_login_success',
      details: 'Connexion portail admin réussie',
      ip,
    });

    const token = signJwt({ sub: target.id, role: target.account_type });
    setSessionCookie(req, res, token);
    return res.json({ success: true, user: sanitizeUser(target) });
  });

  app.get(`${ADMIN_PREFIX}/api/overview`, requireAdmin, (_req, res) => {
    let totalMessages = 0;
    conversationsByUser.forEach((convs) => {
      convs.forEach((c) => {
        totalMessages += Array.isArray(c.messages) ? c.messages.length : 0;
      });
    });

    return res.json({
      success: true,
      stats: {
        users_count: usersById.size,
        messages_count: totalMessages,
        analyses_count: totalAnalysesCount,
        active_announcements: announcements.filter((a) => a.is_active).length,
        active_ads: adsStore.filter((a) => a.active).length,
        cache_entries: weatherCache.size,
        logs_count: adminLogs.length,
      },
      users: Array.from(usersById.values()).map(sanitizeUser),
      announcements,
      ads: adsStore,
      settings: systemSettings,
      logs: adminLogs.slice(0, 80),
    });
  });

  app.put(`${ADMIN_PREFIX}/api/users/:id`, requireAdmin, (req, res) => {
    const target = usersById.get(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'Utilisateur introuvable' });
    const { account_type } = req.body || {};
    if (!['FREE', 'PREMIUM', 'ADMIN'].includes(account_type)) {
      return res.status(400).json({ success: false, message: 'Rôle invalide' });
    }
    const adminCount = Array.from(usersById.values()).filter((u) => u.account_type === 'ADMIN').length;
    if (target.account_type === 'ADMIN' && account_type !== 'ADMIN' && adminCount <= 1) {
      return res.status(400).json({ success: false, message: 'Impossible de rétrograder le dernier administrateur.' });
    }
    target.account_type = account_type;
    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: (req as any).adminUser.email,
      action: 'update_role',
      details: `${target.email} -> ${account_type}`,
      ip: getClientIp(req),
    });
    return res.json({ success: true, user: sanitizeUser(target) });
  });

  app.post(`${ADMIN_PREFIX}/api/announcements`, requireAdmin, (req, res) => {
    const { type = 'info', message, scope = 'all', target_country = '' } = req.body || {};
    const cleanMsg = String(message || '').trim().slice(0, 300);
    if (!cleanMsg) return res.status(400).json({ success: false, message: 'Message requis' });
    const safeType = ['info', 'alert', 'maintenance'].includes(String(type)) ? String(type) : 'info';
    const safeScope: 'all' | 'FREE' | 'PREMIUM' = ['all', 'FREE', 'PREMIUM'].includes(String(scope))
      ? (String(scope) as 'all' | 'FREE' | 'PREMIUM')
      : 'all';
    const safeCountry = String(target_country || '').trim().slice(0, 60);

    const created: AnnouncementRecord = {
      id: nextAnnouncementId++,
      type: safeType,
      message: cleanMsg,
      scope: safeScope,
      target_country: safeCountry,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    announcements.unshift(created);
    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: (req as any).adminUser.email,
      action: 'create_announcement',
      details: `${safeScope}${safeCountry ? `/${safeCountry}` : ''}: ${created.message.slice(0, 60)}`,
      ip: getClientIp(req),
    });
    return res.json({ success: true, announcement: created });
  });

  app.put(`${ADMIN_PREFIX}/api/announcements/:id`, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const target = announcements.find((a) => a.id === id);
    if (!target) return res.status(404).json({ success: false, message: 'Annonce introuvable' });
    const { type, message, is_active, scope, target_country } = req.body || {};
    if (type && ['info', 'alert', 'maintenance'].includes(String(type))) target.type = String(type);
    if (message !== undefined) target.message = String(message).trim().slice(0, 300);
    if (typeof is_active === 'boolean') target.is_active = is_active;
    if (scope && ['all', 'FREE', 'PREMIUM'].includes(String(scope))) {
      target.scope = String(scope) as 'all' | 'FREE' | 'PREMIUM';
    }
    if (target_country !== undefined) {
      target.target_country = String(target_country || '').trim().slice(0, 60);
    }
    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: (req as any).adminUser.email,
      action: 'update_announcement',
      details: `${target.id}: ${target.message.slice(0, 60)}`,
      ip: getClientIp(req),
    });
    return res.json({ success: true, announcement: target });
  });

  app.delete(`${ADMIN_PREFIX}/api/announcements/:id`, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    announcements = announcements.filter((a) => a.id !== id);
    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: (req as any).adminUser.email,
      action: 'delete_announcement',
      details: `Annonce #${id} supprimée`,
      ip: getClientIp(req),
    });
    return res.json({ success: true });
  });

  // Publicités CRUD Admin
  app.get(`${ADMIN_PREFIX}/api/ads`, requireAdmin, (_req, res) => {
    return res.json({ success: true, ads: adsStore });
  });

  app.post(`${ADMIN_PREFIX}/api/ads`, requireAdmin, (req, res) => {
    const { title, description = '', image_url = '', link_url = '', placement = 'dashboard', active = true } = req.body || {};
    const cleanTitle = String(title || '').trim().slice(0, 80);
    if (!cleanTitle) return res.status(400).json({ success: false, message: 'Titre requis' });
    const safePlacement: 'dashboard' | 'landing' | 'all' = ['dashboard', 'landing', 'all'].includes(String(placement))
      ? (String(placement) as 'dashboard' | 'landing' | 'all')
      : 'dashboard';
    const created: AdRecord = {
      id: nextAdId++,
      title: cleanTitle,
      description: String(description || '').trim().slice(0, 180),
      image_url: String(image_url || '').trim().slice(0, 300),
      link_url: String(link_url || '').trim().slice(0, 300),
      placement: safePlacement,
      active: Boolean(active),
      clicks: 0,
      created_at: new Date().toISOString(),
    };
    adsStore.unshift(created);
    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: (req as any).adminUser.email,
      action: 'create_ad',
      details: `${created.title} (${created.placement})`,
      ip: getClientIp(req),
    });
    return res.json({ success: true, ad: created });
  });

  app.put(`${ADMIN_PREFIX}/api/ads/:id`, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const target = adsStore.find((a) => a.id === id);
    if (!target) return res.status(404).json({ success: false, message: 'Publicité introuvable' });
    const { title, description, image_url, link_url, placement, active } = req.body || {};
    if (title !== undefined) target.title = String(title).trim().slice(0, 80);
    if (description !== undefined) target.description = String(description).trim().slice(0, 180);
    if (image_url !== undefined) target.image_url = String(image_url).trim().slice(0, 300);
    if (link_url !== undefined) target.link_url = String(link_url).trim().slice(0, 300);
    if (placement && ['dashboard', 'landing', 'all'].includes(String(placement))) {
      target.placement = String(placement) as 'dashboard' | 'landing' | 'all';
    }
    if (typeof active === 'boolean') target.active = active;
    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: (req as any).adminUser.email,
      action: 'update_ad',
      details: `Publicité #${target.id} (${target.active ? 'active' : 'inactive'})`,
      ip: getClientIp(req),
    });
    return res.json({ success: true, ad: target });
  });

  app.delete(`${ADMIN_PREFIX}/api/ads/:id`, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    adsStore = adsStore.filter((a) => a.id !== id);
    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: (req as any).adminUser.email,
      action: 'delete_ad',
      details: `Publicité #${id} supprimée`,
      ip: getClientIp(req),
    });
    return res.json({ success: true });
  });

  app.put(`${ADMIN_PREFIX}/api/settings`, requireAdmin, (req, res) => {
    const body = req.body || {};
    if (typeof body.maintenance_mode === 'boolean') {
      systemSettings.maintenance_mode = body.maintenance_mode;
    }
    if (typeof body.maintenance_message === 'string') {
      systemSettings.maintenance_message = body.maintenance_message.trim().slice(0, 240);
    }
    if (typeof body.maintenance_until === 'string') {
      systemSettings.maintenance_until = body.maintenance_until.trim().slice(0, 40);
    }
    const chatLimit = Number(body.free_daily_chat_limit);
    if (Number.isInteger(chatLimit) && chatLimit >= 1 && chatLimit <= 100) {
      systemSettings.free_daily_chat_limit = chatLimit;
    }
    const ttl = Number(body.cache_ttl_minutes);
    if (Number.isInteger(ttl) && ttl >= 1 && ttl <= 120) {
      systemSettings.cache_ttl_minutes = ttl;
    }

    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: (req as any).adminUser.email,
      action: 'update_settings',
      details: `maintenance=${systemSettings.maintenance_mode}, chat_limit=${systemSettings.free_daily_chat_limit}, ttl=${systemSettings.cache_ttl_minutes}m`,
      ip: getClientIp(req),
    });
    return res.json({ success: true, settings: systemSettings });
  });

  app.delete(`${ADMIN_PREFIX}/api/cache`, requireAdmin, (req, res) => {
    weatherCache.clear();
    adminLogs.unshift({
      timestamp: new Date().toISOString(),
      actor: (req as any).adminUser.email,
      action: 'clear_cache',
      details: 'Cache météo vidé',
      ip: getClientIp(req),
    });
    return res.json({ success: true });
  });

  // ========================================
  // SERVIR LE FRONTEND STATIQUE SUR /
  // ========================================
  app.use(express.static(frontendDir, { extensions: ['html'], dotfiles: 'deny' }));

  app.use((_req, res) => {
    res.status(404).sendFile(path.join(frontendDir, '404.html'));
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KGC Weather V3 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
