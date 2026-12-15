export function searchFilter(columns: string[], value: string) {
  const escaped = value.trim().replace(/[\\%_]/g, '\\$&').replace(/"/g, '\\"');
  return columns.map((column) => `${column}.ilike."%${escaped}%"`).join(',');
}

export function canClaimDonation(status: string, expiry: string, verified: boolean, now = Date.now()) {
  return verified && status === 'available' && new Date(expiry).getTime() > now;
}

export function notificationData(raw: unknown): Record<string, unknown> {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

export function validUsername(value: string) {
  return /^[a-z0-9_]{3,24}$/.test(value);
}

export function firstUnreadMessage(
  messages: { id: string; sender_id: string; created_at: string }[],
  userId: string,
  since: string | null,
) {
  if (!since) return null;
  return messages.find(message => message.sender_id !== userId && Date.parse(message.created_at) >= Date.parse(since))?.id ?? null;
}

export function freshness(expiry: string, now = Date.now()) {
  const remaining = Math.max(0, new Date(expiry).getTime() - now);
  const minutes = Math.ceil(remaining / 60_000);
  return {
    remaining,
    label: !minutes ? 'Waktu habis' : `${Math.floor(minutes / 60)} jam ${minutes % 60} menit`,
    urgent: remaining < 3_600_000,
    ratio: Math.max(0, Math.min(1, remaining / 86_400_000)),
  };
}
