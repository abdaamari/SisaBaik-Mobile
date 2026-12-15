export type DonationStatus = 'available' | 'claimed' | 'delivered' | 'cancelled';

export type Donation = {
  id: string;
  food_name: string;
  category: string;
  quantity: number;
  unit: string;
  status: DonationStatus;
  expiry_time: string;
  pickup_address: string;
  description: string | null;
  image_url?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  created_at: string;
};

export const DONATION_CATEGORIES = [
  'Makanan Berat',
  'Roti/Kue',
  'Minuman',
  'Buah/Sayur',
  'Lainnya',
] as const;

export const DONATION_UNITS = ['porsi', 'buah', 'gelas', 'potong', 'kg', 'ons'] as const;

export const STATUS_LABEL: Record<DonationStatus, string> = {
  available: 'Tersedia',
  claimed: 'Diklaim',
  delivered: 'Disalurkan',
  cancelled: 'Dibatalkan',
};

export function hoursUntilExpiry(expiryTime: string) {
  return Math.max(0, (new Date(expiryTime).getTime() - Date.now()) / 3_600_000);
}
