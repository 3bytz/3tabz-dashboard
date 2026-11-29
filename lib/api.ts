import axios, { type AxiosResponse } from 'axios'
const BASE = '/api'

function getCsrf(): string {
  if (typeof document === 'undefined') return ''
  const m = document.cookie.match(/(?:^|;\s*)(?:__Host-)?3tabz_csrf=([^;]*)/)
  return m ? decodeURIComponent(m[1]) : ''
}

export interface ApiError extends Error { status: number; code?: string }

export interface OverviewStats {
  totalUsers: number; activeUsers7d: number; activeUsers30d: number
  newSignupsToday: number; newSignupsWeek: number; totalSubscriptions: number
  conversionRate: number; totalMedications: number; totalDosesLogged: number
  churnRate30d: number; mrr: number; arr: number
}
export interface SignupDay    { date: string; signups: number }
export interface ActiveMonth  { month: string; users: number }
export interface RevenueMonth { month: string; mrr: number }

export interface User {
  id: string; name: string; email: string; plan: 'free' | 'pro'
  collections: number; medications: number; joined: string
  lastActive: string; status: 'active' | 'inactive' | 'banned'
  country: string; platform: 'ios' | 'android'
  pushToken?: string; pushTokenStatus?: string
}
export interface UserActivity { action: string; at: string }

export interface Subscription {
  id: string; userId: string; userName: string; email: string
  platform: 'apple' | 'google' | 'admin'; status: 'active' | 'cancelled' | 'expired' | 'trial'
  productId: string; started: string; expires: string; revenue: number; autoRenew: boolean
}

export interface Broadcast {
  id: string; title: string; body: string; type: string; target: string
  sentAt: string; scheduledAt?: string; recipients: number
  delivered: number; opened: number; ctr: number
}

export interface AIUsageStats {
  totalRequests: number; requestsToday: number; requestsThisMonth: number
  estimatedCostMonth: number; estimatedCostTotal: number
  errorRate: number; avgResponseMs: number
  topEndpoints: { endpoint: string; calls: number; costUsd: number }[]
  topMedications: string[]
  dailyRequests: { date: string; requests: number }[]
}

export type ServiceStatus = 'operational' | 'degraded' | 'outage'
export interface AppHealth {
  apiStatus: ServiceStatus; dbStatus: ServiceStatus
  redisStatus: ServiceStatus; pushStatus: ServiceStatus
  p50ResponseMs: number; p95ResponseMs: number; p99ResponseMs: number
  errorRatePct: number; activePushTokens: number
  iosTokens: number; androidTokens: number; failedPushes24h: number
  cronJobs: { name: string; schedule: string; lastRun: string; status: 'success' | 'failed' | 'running'; durationMs: number }[]
  responseTimeSeries: { time: string; p50: number; p95: number }[]
  versionDistribution: { version: string; count: number; pct: number }[]
}

export interface ErrorByEndpoint { endpoint: string; requests: number; errors: number; errorPct: number }

export interface FlaggedSuggestion {
  id: string; userId: string; userName: string; suggestionText: string
  category: string; flaggedAt: string; reason: string
  status: 'pending' | 'reviewed' | 'dismissed'
}

export interface DataExportRequest {
  id: string; userId: string; userName: string; email: string
  requestedAt: string; status: 'pending' | 'dispatched'; notes: string
}

export interface DeletionRequest {
  id: string; userId: string; userName: string; email: string
  requestedAt: string; deletionDue: string
  status: 'pending' | 'overdue' | 'completed'; daysLeft: number
}

export interface AdminUser {
  id: string; name: string; email: string
  role: 'super_admin' | 'admin' | 'support'; you?: boolean
}

export interface AppSettings {
  flags: {
    maintenanceMode: boolean; aiEnabled: boolean; occurrenceAlerts: boolean
    newRegistrations: boolean; proUpgrades: boolean; dataExports: boolean
  }
  broadcastLimits: { maxPerDay: number; batchSize: number; batchDelayMs: number; undoSecs: number }
  ipAllowlist: { enabled: boolean; ips: string[] }
  billing?: { webCheckoutStorefronts: string[] }
  cronJobs: { id: string; name: string; schedule: string; enabled: boolean }[]
}

export interface AuditEntry {
  id: string; at: string; admin: string; role: string; method: string; route: string
  targetId?: string | null; action: string; status: number; ip?: string | null; fields?: string[]
}
export interface NotificationTypePerformance {
  type: string; sent: number; opened: number; openRatePct: number
  suppressedPref: number; suppressedQuiet: number; suppressedCap: number; noTokens: number
}
export interface MealTemplate {
  id: string; name: string; slots: string[]; energy: 'light' | 'medium' | 'hearty'
  costNaira: number[]; tags: string[]; allergens: string[]; ingredients: string[]
  regions?: string[]; diet?: string[]; note?: string
}


/* ───────────── Growth: vouchers, reviews, campaigns, community ───────────── */
export type VoucherKind = 'pro_days' | 'percent_off'
export interface Voucher {
  id: string; code: string; kind: VoucherKind; proDays: number | null; percentOff: number | null
  maxRedemptions: number | null; redeemedCount: number; newUsersOnly: boolean
  startsAt: string | null; expiresAt: string | null; active: boolean; campaign: string | null; note: string | null
  batchId: string | null; createdBy: string | null; createdAt: string; state: 'live' | 'disabled' | 'expired' | 'used_up'
}
export interface VoucherCreate {
  code?: string; prefix?: string; count?: number; kind: VoucherKind; proDays?: number; percentOff?: number
  maxRedemptions?: number | null; newUsersOnly?: boolean; expiresAt?: string | null; campaign?: string | null; note?: string | null
}
export interface VoucherStats {
  totalCodes: number; liveCodes: number; totalRedemptions: number
  byCampaign: { campaign: string; redemptions: number; uniqueUsers: number; convertedToPaid: number; conversionPct: number; firstRedeemedAt: string; lastRedeemedAt: string }[]
}
export interface GrowthOverview {
  totalUsers: number; signups30d: number; active7d: number; proNow: number; compedNow: number; payingNow: number
  paidConversionPct: number; churnedSubs30d: number; signupsBySource30d: { source: string; signups: number }[]
}
export interface Review {
  id: string; email: string; rating: number; title: string | null; body: string; displayName: string; context: string | null
  consentToPublish: boolean; status: 'pending' | 'approved' | 'rejected' | 'hidden'; featured: boolean
  platform: string | null; country: string | null; authorWasPro: boolean; rejectReason: string | null; moderatedBy: string | null
  createdAt: string; updatedAt: string
}
export type CampaignSegment = 'all_users' | 'free_users' | 'pro_users' | 'lapsed_pro' | 'inactive_users' | 'new_users' | 'never_activated' | 'leads' | 'leads_and_users'
export interface CampaignAudience {
  segment: CampaignSegment; basis: 'consented_only' | 'soft_opt_in'
  inactiveDays?: number; newWithinDays?: number; countries?: string[]; leadTags?: string[]
}
export interface Campaign {
  id: string; name: string; subject: string; preheader: string | null; heading: string; body: string
  ctaLabel: string | null; ctaUrl: string | null; includeAppLinks: boolean; voucherCode: string | null
  audience: CampaignAudience; status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'cancelled' | 'failed'
  scheduledAt: string | null; startedAt: string | null; finishedAt: string | null
  stats: { targeted: number; sent: number; failed: number; skippedSuppressed: number; skippedNoConsent: number; unsubscribed: number }
  lastError: string | null; createdBy: string; createdAt: string; updatedAt: string
}
export type CampaignInput = Pick<Campaign, 'name' | 'subject' | 'heading' | 'body' | 'audience'> &
  Partial<Pick<Campaign, 'preheader' | 'ctaLabel' | 'ctaUrl' | 'includeAppLinks' | 'voucherCode'>>
export interface Contact {
  id: string; email: string; name: string | null; tags: string[]; source: string; lawfulBasis: string
  status: string; lastEmailedAt: string | null; createdAt: string
}
export interface CommunityStats { members: number; posts7d: number; replies7d: number; openReports: number; needsReview: number; crisisOpen: number }
export interface CommunityQueueItem {
  targetType: 'post' | 'reply'; targetId: string; reportCount?: number; reasons?: string[]; notes?: string[]
  content: {
    title: string | null; body: string; authorHandle: string; anonymousToMembers: boolean; group: string | null
    status: string; flags: { crisis: boolean; emergency: boolean; dosing: boolean }; reportCount: number; createdAt: string; postId: string
  } | null
}
export interface CommunityGroupAdmin {
  id: string; slug: string; name: string; description: string; icon: string; color: string; rules: string[]
  isActive: boolean; sortOrder: number; memberCount: number; postCount: number
}

const http = axios.create({
  baseURL: BASE,
  withCredentials: true,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
  // Always resolve so we can turn every status into a typed ApiError below.
  validateStatus: () => true,
})

interface ReqOptions { method?: string; body?: string | object; headers?: Record<string, string> }

async function req<T>(path: string, options?: ReqOptions): Promise<T> {
  const method = (options?.method ?? 'GET').toUpperCase()
  const headers: Record<string, string> = { ...(options?.headers ?? {}) }
  if (method !== 'GET') headers['X-CSRF-Token'] = getCsrf()

  let res: AxiosResponse
  try {
    res = await http.request({
      url: path,
      method,
      headers,
      data: typeof options?.body === 'string' ? options.body : options?.body,
    })
  } catch (e: any) {
    const err = new Error(e?.code === 'ECONNABORTED' ? 'The request timed out. Please try again.' : 'Network error — check your connection.') as ApiError
    err.status = 0
    throw err
  }

  if (res.status === 401) {
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = '/login'
    }
    const err = new Error('Session expired — please sign in again') as ApiError
    err.status = 401
    throw err
  }

  if (res.status < 200 || res.status >= 300) {
    const body: any = res.data ?? {}
    const msg = Array.isArray(body?.message) ? body.message.join('. ') : body?.message
    const err = new Error(msg ?? body?.error ?? `API error ${res.status}`) as ApiError
    err.status = res.status
    err.code = body?.code
    throw err
  }

  if (res.status === 204) return undefined as unknown as T
  const json: any = res.data
  return (json?.data ?? json) as T
}

export const api = {

  login: (email: string, password: string) =>
    req<{ totpRequired: boolean; totpSetupRequired: boolean; signedIn: boolean }>('/session/login', {
      method: 'POST', body: JSON.stringify({ email, password }),
    }),
  verifyTotp: (code: string) =>
    req<{ signedIn: boolean }>('/session/totp', { method: 'POST', body: JSON.stringify({ code }) }),
  startTotpSetup: () =>
    req<{ secret: string; qr: string }>('/session/totp-setup', { method: 'POST' }),
  enableTotp: (code: string) =>
    req<{ signedIn: boolean }>('/session/totp-enable', { method: 'POST', body: JSON.stringify({ code }) }),
  adminLogout: () => req('/session/logout', { method: 'POST' }),
  me: () => req<{ id: string; email: string; role: AdminUser['role']; name: string }>('/session/me'),
  setupAccount: (inviteToken: string, password: string) =>
    req('/session/setup-account', { method: 'POST', body: JSON.stringify({ inviteToken, password }) }),

  getOverviewStats:    () => req<OverviewStats>('/admin/stats/overview'),
  getSignupsByDay:     () => req<SignupDay[]>('/admin/stats/signups-by-day'),
  getActiveUsersTrend: () => req<ActiveMonth[]>('/admin/stats/active-users-trend'),
  getRevenueByMonth:   () => req<RevenueMonth[]>('/admin/stats/revenue-by-month'),

  getUsers: (params?: { plan?: string; status?: string; search?: string }) => {
    const qs = new URLSearchParams(
      Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => Boolean(v)))
    ).toString()
    return req<User[]>(`/admin/users${qs ? `?${qs}` : ''}`)
  },
  getUserById:          (id: string)                      => req<User>(`/admin/users/${id}`),
  getUserActivity:      (id: string)                      => req<UserActivity[]>(`/admin/users/${id}/activity`),
  getUserSubscriptions: (id: string)                      => req<Subscription[]>(`/admin/users/${id}/subscriptions`),
  updateUser:           (id: string, body: Partial<User>) => req<User>(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  banUser:              (id: string)                      => req<void>(`/admin/users/${id}/ban`,            { method: 'POST' }),
  unbanUser:            (id: string)                      => req<void>(`/admin/users/${id}/unban`,          { method: 'POST' }),
  deleteUser:           (id: string)                      => req<void>(`/admin/users/${id}`,                { method: 'DELETE' }),
  grantPro:             (id: string)                      => req<void>(`/admin/users/${id}/grant-pro`,      { method: 'POST' }),
  resetPassword:        (id: string)                      => req<void>(`/admin/users/${id}/reset-password`, { method: 'POST' }),

  getSubscriptions: (params?: { status?: string; platform?: string }) => {
    const qs = new URLSearchParams(
      Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => Boolean(v)))
    ).toString()
    return req<Subscription[]>(`/admin/subscriptions${qs ? `?${qs}` : ''}`)
  },
  revokeSubscription: (id: string) =>
    req<void>(`/admin/subscriptions/${id}/revoke`, { method: 'POST' }),
  grantSubscription: (userId: string, days = 30) =>
    req<Subscription>('/admin/subscriptions/grant', { method: 'POST', body: JSON.stringify({ userId, days }) }),

  getBroadcasts: () => req<Broadcast[]>('/admin/notifications/broadcasts'),
  sendBroadcast: (payload: { title: string; body: string; target: string; type: string; deepLink?: string; scheduledAt?: string }) =>
    req<Broadcast>('/admin/notifications/broadcast', {
      method: 'POST',
      body: JSON.stringify({ ...payload, targetAudience: payload.target }),
    }),
  cancelBroadcast: (id: string) =>
    req<void>(`/admin/notifications/broadcasts/${id}/cancel`, { method: 'POST' }),

  getAIUsageStats: () => req<AIUsageStats>('/admin/ai/usage'),

  getAppHealth:        () => req<AppHealth>('/admin/health'),
  getErrorsByEndpoint: () => req<ErrorByEndpoint[]>('/admin/health/errors-by-endpoint'),

  getFlaggedSuggestions: () =>
    req<FlaggedSuggestion[]>('/admin/content/flagged-suggestions'),
  updateFlaggedSuggestion: (id: string, status: 'reviewed' | 'dismissed') =>
    req<FlaggedSuggestion>(`/admin/content/flagged-suggestions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  getDataExportRequests: () =>
    req<DataExportRequest[]>('/admin/content/data-exports'),
  markExportDispatched: (id: string) =>
    req<DataExportRequest>(`/admin/content/data-exports/${id}/dispatch`, { method: 'POST' }),
  getDeletionRequests: () =>
    req<DeletionRequest[]>('/admin/content/deletion-requests'),
  executeDeletion: (id: string) =>
    req<void>(`/admin/content/deletion-requests/${id}/execute`, { method: 'POST' }),

  getSettings:           () => req<AppSettings>('/admin/settings'),
  updateFeatureFlags:    (flags: AppSettings['flags'])            => req<void>('/admin/settings/flags',            { method: 'PATCH', body: JSON.stringify(flags)  }),
  updateBroadcastLimits: (limits: AppSettings['broadcastLimits']) => req<void>('/admin/settings/broadcast-limits', { method: 'PATCH', body: JSON.stringify(limits) }),
  updateIpAllowlist:     (allowlist: AppSettings['ipAllowlist'])  => req<void>('/admin/settings/ip-allowlist',     { method: 'PATCH', body: JSON.stringify(allowlist) }),
  updateBillingSettings: (billing: { webCheckoutStorefronts: string[] }) => req<void>('/admin/settings/billing', { method: 'PATCH', body: JSON.stringify(billing) }),
  updateCronSchedules:   (jobs: AppSettings['cronJobs'])          => req<void>('/admin/settings/cron-schedules',   { method: 'PATCH', body: JSON.stringify({ jobs }) }),

  getAdmins:   () => req<AdminUser[]>('/admin/settings/admins'),
  inviteAdmin: (email: string, fullName: string, role: string) =>
    req<AdminUser>('/admin/settings/admins/invite', { method: 'POST', body: JSON.stringify({ email, fullName, role }) }),
  revokeAdmin: (id: string) =>
    req<void>(`/admin/settings/admins/${id}`, { method: 'DELETE' }),
  getReferralStats: (): Promise<{
    totalReferrals: number; completedReferrals: number;
    rewardedReferrals: number; pendingReferrals: number; conversionRate: number;
  }> => req('/admin/stats/referrals'),

  getRecentReferrals: (limit = 50): Promise<any[]> =>
    req(`/admin/referrals/recent?limit=${limit}`),

  getAuditLog: (page = 1, limit = 50) =>
    req<AuditEntry[]>(`/admin/audit-log?page=${page}&limit=${limit}`),

  getNotificationPerformance: (days = 14) =>
    req<NotificationTypePerformance[]>(`/admin/notifications/performance?days=${days}`),

  getMealTemplates: () => req<{ items: MealTemplate[]; usingBuiltIn: boolean }>('/admin/content/meal-templates'),
  updateMealTemplates: (items: MealTemplate[]) =>
    req<{ updated: boolean; count: number }>('/admin/content/meal-templates', { method: 'PATCH', body: JSON.stringify({ items }) }),


  /* growth */
  getGrowthOverview: () => req<GrowthOverview>('/admin/growth/overview'),
  compUser: (id: string, days: number, reason?: string) =>
    req<{ compedUntil: string }>(`/admin/growth/users/${id}/comp`, { method: 'POST', body: { days, reason } }),
  endCompUser: (id: string) => req<{ ended: boolean; stillPro: boolean }>(`/admin/growth/users/${id}/comp`, { method: 'DELETE' }),

  getVouchers: (params?: { search?: string; state?: string; campaign?: string; batchId?: string; page?: number }) => {
    const qs = new URLSearchParams(Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))).toString()
    return req<{ items: Voucher[]; total: number; page: number; limit: number }>(`/admin/growth/vouchers${qs ? `?${qs}` : ''}`)
  },
  getVoucherStats: () => req<VoucherStats>('/admin/growth/vouchers/stats'),
  createVoucher: (body: VoucherCreate) => req<{ created: number; batchId: string | null; vouchers: Voucher[] }>('/admin/growth/vouchers', { method: 'POST', body }),
  updateVoucher: (id: string, body: Partial<Pick<Voucher, 'active' | 'expiresAt' | 'maxRedemptions' | 'note' | 'campaign'>>) =>
    req<Voucher>(`/admin/growth/vouchers/${id}`, { method: 'PATCH', body }),
  getVoucherRedemptions: (id: string) => req<{ at: string; channel: string; userId: string; email: string; consumedAt: string | null }[]>(`/admin/growth/vouchers/${id}/redemptions`),
  disableVoucherBatch: (batchId: string) => req<{ disabled: number }>(`/admin/growth/vouchers/batches/${batchId}/disable`, { method: 'POST' }),
  exportVoucherBatch: (batchId: string) => req<{ csv: string }>(`/admin/growth/vouchers/batches/${batchId}/csv`),

  getReviews: (status?: string) => req<{ items: Review[]; total: number; counts: Record<string, number> }>(`/admin/growth/testimonials${status ? `?status=${status}` : ''}`),
  moderateReview: (id: string, action: 'approve' | 'reject' | 'hide' | 'feature' | 'unfeature', reason?: string) =>
    req<{ id: string; status: string; featured: boolean }>(`/admin/growth/testimonials/${id}/moderate`, { method: 'POST', body: { action, reason } }),

  getCampaigns: () => req<Campaign[]>('/admin/growth/campaigns'),
  getCampaign: (id: string) => req<Campaign>(`/admin/growth/campaigns/${id}`),
  previewAudience: (audience: CampaignAudience) =>
    req<{ users: number; usersWithoutConsent: number; leads: number; total: number }>('/admin/growth/campaigns/audience-preview', { method: 'POST', body: audience }),
  createCampaign: (body: CampaignInput) => req<Campaign>('/admin/growth/campaigns', { method: 'POST', body }),
  updateCampaign: (id: string, body: Partial<CampaignInput>) => req<Campaign>(`/admin/growth/campaigns/${id}`, { method: 'PATCH', body }),
  deleteCampaign: (id: string) => req<void>(`/admin/growth/campaigns/${id}`, { method: 'DELETE' }),
  previewCampaign: (id: string) => req<{ subject: string; html: string; text: string }>(`/admin/growth/campaigns/${id}/preview`),
  testCampaign: (id: string, to: string) => req<{ sent: boolean }>(`/admin/growth/campaigns/${id}/test`, { method: 'POST', body: { to } }),
  scheduleCampaign: (id: string, at?: string | null) => req<Campaign>(`/admin/growth/campaigns/${id}/schedule`, { method: 'POST', body: { at: at ?? null } }),
  cancelCampaign: (id: string) => req<Campaign>(`/admin/growth/campaigns/${id}/cancel`, { method: 'POST' }),

  getContacts: (params?: { search?: string; tag?: string; status?: string; page?: number }) => {
    const qs = new URLSearchParams(Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))).toString()
    return req<{ items: Contact[]; total: number; tags: string[] }>(`/admin/growth/contacts${qs ? `?${qs}` : ''}`)
  },
  importContacts: (body: { rows: { email: string; name?: string | null }[]; source: string; lawfulBasis: 'consent' | 'legitimate_interest'; tags?: string[]; attest: boolean }) =>
    req<{ received: number; valid: number; invalid: number; inserted: number; alreadyInList: number; suppressed: number; existingUsers: number }>('/admin/growth/contacts/import', { method: 'POST', body }),
  deleteContact: (id: string) => req<void>(`/admin/growth/contacts/${id}`, { method: 'DELETE' }),
  suppressEmail: (email: string) => req<void>('/admin/growth/suppressions', { method: 'POST', body: { email } }),

  /* community */
  getCommunityStats: () => req<CommunityStats>('/admin/community/stats'),
  getCommunityQueue: (kind: 'review' | 'reports') => req<CommunityQueueItem[]>(`/admin/community/queue?kind=${kind}`),
  moderateCommunity: (type: 'post' | 'reply', id: string, action: 'approve' | 'hide' | 'remove' | 'restore' | 'pin' | 'unpin') =>
    req<{ id: string; status: string }>(`/admin/community/${type}/${id}/moderate`, { method: 'POST', body: { action } }),
  banCommunityAuthor: (type: 'post' | 'reply', id: string, days: number, reason: string) =>
    req<{ bannedUntil: string }>(`/admin/community/${type}/${id}/ban-author`, { method: 'POST', body: { days, reason } }),
  getCommunityGroups: () => req<CommunityGroupAdmin[]>('/admin/community/groups'),
  saveCommunityGroup: (body: Omit<CommunityGroupAdmin, 'id' | 'memberCount' | 'postCount'>) =>
    req<CommunityGroupAdmin[]>('/admin/community/groups', { method: 'POST', body }),

}