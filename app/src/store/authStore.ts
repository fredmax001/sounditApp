import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { queryCache } from '@/lib/queryCache';

// Local type definitions (no Supabase dependency)
interface User {
  id: string;
  email?: string | null;
  phone?: string | null;
  aud?: string;
  role?: string;
  confirmed_at?: string;
  created_at?: string;
  last_sign_in_at?: string | null;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
  identities?: unknown[];
  updated_at?: string;
  verification_badge?: boolean;
}

interface Session {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  user: User;
}

// ============================================
// NETWORK UTILITIES
// ============================================
async function fetchWithErrorHandling(url: string, options: RequestInit = {}) {
  try {
    const response = await fetch(url, {
      credentials: options.credentials || 'include',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    // Check for network errors
    if (!response.ok) {
      const contentType = response.headers.get('content-type');
      let errorData;
      try {
        if (contentType?.includes('application/json')) {
          errorData = await response.json();
        } else {
          errorData = { detail: await response.text() };
        }
      } catch {
        errorData = { detail: `HTTP ${response.status}: ${response.statusText}` };
      }

      // Backend wraps errors as { error: { message, code, ... } } (post-security hardening)
      // Fallback to legacy { detail } and { message } formats for compatibility
      const errorMessage = errorData?.error?.message ||
        errorData.detail ||
        errorData.message ||
        `HTTP ${response.status}: ${response.statusText}`;

      const error = new Error(errorMessage);
      (error as Error & { status?: number }).status = response.status;
      throw error;
    }

    return response;
  } catch (error: unknown) {
    // Handle network errors
    if (error instanceof TypeError) {
      if ((error as TypeError).message.includes('Failed to fetch')) {
        throw new Error(
          'Network error: Unable to reach server. Please check if the backend is running at ' +
          (import.meta.env.VITE_API_URL || 'https://sounditent.com') +
          ' and that CORS is enabled.'
        );
      }
      throw new Error(`Network error: ${(error as TypeError).message}`);
    }
    throw error;
  }
}

// ============================================
// TYPES
// ============================================
export type UserRole = 'user' | 'business' | 'artist' | 'admin' | 'super_admin' | 'moderator' | 'vendor';
export type BusinessType = 'club' | 'bar' | 'lounge' | 'restaurant' | 'organizer' | 'venue' | 'other';
export type ArtistType = 'Artist' | 'DJ' | 'MC' | 'Dancer' | 'Photographer' | 'dj' | 'singer' | 'rapper' | 'band' | 'producer' | 'instrumentalist' | 'other';

export interface City {
  id: string;
  name: string;
  name_cn?: string;
  latitude?: number;
  longitude?: number;
}

export interface Profile {
  id: string;
  email: string;
  phone: string | null;
  role: 'user' | 'organizer' | 'admin' | 'super_admin' | 'dj' | 'vendor';
  role_type: UserRole;
  status: 'active' | 'inactive' | 'suspended' | 'pending_verification';
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  background_url?: string | null;
  bio: string | null;
  city_id: string | null;
  city: City | null;
  country: string | null;
  is_email_verified: boolean;
  is_phone_verified: boolean;
  is_id_verified: boolean;
  is_verified: boolean;
  verification_status: 'unverified' | 'pending' | 'verified' | 'rejected';
  verification_badge?: boolean;
  followers_count: number;
  following_count: number;
  created_at: string;
  last_login: string | null;
  instagram?: string;
  twitter?: string;
  wechat_id?: string;
  website?: string;
  staff_id?: number | null;
  staff_role?: string | null;
  staff_permissions?: Record<string, boolean> | null;
  business_name?: string | null;
}

export interface BusinessProfile {
  id: string;
  user_id: string;
  business_name: string;
  business_type: BusinessType;
  business_email: string;
  business_phone: string;
  city_id: string;
  city: City | null;
  address: string;
  description: string;
  website?: string;
  services: string[];
  logo_url: string;
  banner_url: string;
  gallery_images: string[];
  photo_album_url?: string;
  is_verified: boolean;
  verification_status: string;
  total_events: number;
  total_sales: number;
  rating: number;
}



export interface MusicLink {
  platform: string;
  title: string;
  url: string;
}

export interface ArtistProfile {
  id: string;
  user_id: string;
  stage_name: string;
  artist_type: ArtistType;
  genres: string[];
  bio: string;
  soundcloud_url?: string;
  spotify_url?: string;
  apple_music_url?: string;
  youtube_url?: string;
  audiomack_url?: string;
  hearthis_url?: string;
  instagram?: string;
  is_verified: boolean;
  follower_count: number;
  rating: number;
  // Role-specific media
  dj_mix_url?: string;
  dj_mix_title?: string;
  dj_mix_duration?: number;
  dance_video_url?: string;
  dance_video_title?: string;
  dance_video_duration?: number;
  wechat_qr_url?: string;
  alipay_qr_url?: string;
  wechat_pay_url?: string;
  alipay_pay_url?: string;
  payment_instructions?: string;
  music_links?: MusicLink[];
}

export interface AuthState {
  user: User | null;
  profile: Profile | null;
  businessProfile: BusinessProfile | null;
  artistProfile: ArtistProfile | null;
  session: Session | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  selectedCity: string | null;
  cities: City[];
  permissions: string[];
  initialize: () => Promise<void>;
  fetchCities: () => Promise<void>;
  loginWithEmail: (email: string, password: string, preloadedLoginData?: unknown) => Promise<Profile | undefined>;
  registerWithEmail: (data: RegisterData) => Promise<void>;
  sendOTP: (phone: string) => Promise<{ success: boolean; message: string }>;
  verifyOTP: (phone: string, code: string) => Promise<boolean>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<Profile>) => Promise<void>;
  uploadAvatar: (file: File) => Promise<string>;
  uploadBanner: (file: File) => Promise<string>;
  uploadGalleryImage: (file: File) => Promise<string>;
  setSelectedCity: (city: string) => void;
  detectCityByLocation: () => Promise<void>;
  refreshSession: () => Promise<void>;
  createBusinessProfile: (data: BusinessProfileData) => Promise<void>;
  updateBusinessProfile: (data: Partial<BusinessProfile>) => Promise<void>;
  createArtistProfile: (data: ArtistProfileData) => Promise<void>;
  updateArtistProfile: (data: Partial<ArtistProfile>) => Promise<void>;
  fetchBusinessProfile: () => Promise<void>;
  fetchArtistProfile: () => Promise<void>;
  isAdmin: () => boolean;
  isSuperAdmin: () => boolean;
  hasPermission: (permission: string) => boolean;
  fetchPermissions: () => Promise<void>;
  setProfile: (profile: Profile) => void;
}

interface RegisterData {
  email: string;
  password: string;
  first_name?: string;
  last_name?: string;
  username?: string;
  city_id?: string;
  phone?: string;
  role_type?: UserRole | 'artist_dj' | 'business' | 'vendor' | 'user';
  business_name?: string;
  business_type?: string;
  artist_type?: string;
  vendor_type?: string;
}

interface BusinessProfileData {
  business_name: string;
  business_type: BusinessType;
  city_id: string;
  description?: string;
  services?: string[];
  address?: string;
  business_email?: string;
  business_phone?: string;
}

interface ArtistProfileData {
  stage_name: string;
  artist_type: ArtistType;
  genres: string[];
  bio?: string;
}

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

// Client-side image normalizer: converts HEIC/HEIF & huge 48MP phone photos to fast, EXIF-correct JPEGs
async function optimizeImageForUpload(file: File, maxDimension = 1024, quality = 0.86): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return file;
  if (file.type === 'image/gif' || /\.gif$/i.test(file.name)) return file;
  try {
    let sourceWidth = 0;
    let sourceHeight = 0;
    let drawSource: CanvasImageSource;
    let cleanup: () => void = () => {};

    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        sourceWidth = bitmap.width;
        sourceHeight = bitmap.height;
        drawSource = bitmap;
        cleanup = () => bitmap.close();
      } catch {
        // Fallback to HTMLImageElement below
        drawSource = null as unknown as CanvasImageSource;
      }
    } else {
      drawSource = null as unknown as CanvasImageSource;
    }

    if (!drawSource) {
      const objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });
      sourceWidth = img.naturalWidth || img.width;
      sourceHeight = img.naturalHeight || img.height;
      drawSource = img;
      cleanup = () => URL.revokeObjectURL(objectUrl);
    }

    if (!sourceWidth || !sourceHeight) {
      cleanup();
      return file;
    }

    const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
    const targetW = Math.max(1, Math.round(sourceWidth * scale));
    const targetH = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      cleanup();
      return file;
    }
    ctx.drawImage(drawSource, 0, 0, targetW, targetH);
    cleanup();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    );
    if (!blob || blob.size === 0) return file;

    const baseName = (file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return file;
  }
}

function extractApiErrorMessage(errorData: any, fallback: string): string {
  return errorData?.detail || errorData?.error?.message || errorData?.message || fallback;
}

// Guard against concurrent refresh-token requests that can race and 401 the user out
let isRefreshingSession = false;

// ============================================
// AUTH STORE - PRODUCTION VERSION
// ============================================
export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      profile: null,
      businessProfile: null,
      artistProfile: null,
      session: null,
      token: null,
      isAuthenticated: false,
      isLoading: true,
      selectedCity: 'all',
      cities: [],
      permissions: [],

      // Initialize auth state
      initialize: async () => {
        try {
          // Load cities in background without blocking auth startup
          void get().fetchCities();

          // Check for stored token first
          const token = localStorage.getItem('auth-token');

          if (!token) {
            set({ isLoading: false });
            const { selectedCity } = get();
            if (!selectedCity) {
              void get().detectCityByLocation();
            }
            return;
          }

          // If persisted profile is already hydrated, unblock UI immediately and revalidate in background
          if (get().isAuthenticated && get().profile) {
            set({ isLoading: false });
          }

          if (token) {
            // Validate token and get user profile
            try {
              const response = await fetch(`${API_BASE_URL}/auth/me`, {
                headers: {
                  'Authorization': `Bearer ${token}`,
                },
              });

              // Guard against race condition if user logged in while /auth/me was in flight
              if (localStorage.getItem('auth-token') !== token) {
                return;
              }

              if (response.ok) {
                const backendUser = await response.json();

                // Map Role - handle both uppercase (enum) and lowercase formats
                // Must match loginWithEmail logic exactly
                let roleType: UserRole = 'user';
                let role: 'user' | 'organizer' | 'admin' | 'dj' | 'vendor' = 'user';

                const backendRoleRaw = backendUser.role || '';
                const backendRole = backendRoleRaw.toLowerCase ? backendRoleRaw.toLowerCase() : String(backendRoleRaw).toLowerCase();

                // BUSINESS and ORGANIZER roles are treated the same (unified as Business)
                if (backendRole === 'business' || backendRole === 'organizer') {
                  roleType = 'business';
                  role = 'organizer';
                } else if (backendRole === 'artist' || backendRole === 'dj') {
                  roleType = 'artist';
                  role = 'dj';
                } else if (backendRole === 'super_admin') {
                  roleType = 'super_admin';
                  role = 'admin';
                } else if (backendRole === 'admin') {
                  roleType = 'admin';
                  role = 'admin';
                } else if (backendRole === 'vendor') {
                  // Legacy vendor role turned into standard user
                  roleType = 'user';
                  role = 'user';
                }

                const city = get().cities.find(c =>
                  c.id.toLowerCase() === (backendUser.preferred_city || '').toLowerCase()
                ) || null;

                const profile: Profile = {
                  id: String(backendUser.id),
                  email: backendUser.email || '',
                  phone: backendUser.phone,
                  role: role,
                  role_type: roleType as UserRole,
                  status: 'active',
                  first_name: backendUser.first_name,
                  last_name: backendUser.last_name,
                  display_name: `${backendUser.first_name || ''} ${backendUser.last_name || ''}`.trim(),
                  username: backendUser.username || null,
                  avatar_url: backendUser.avatar_url || backendUser.vendor_profile?.logo_url || null,
                  banner_url: backendUser.background_url || backendUser.vendor_profile?.banner_url || null,
                  background_url: backendUser.background_url || backendUser.vendor_profile?.banner_url || null,
                  bio: backendUser.bio,
                  city_id: backendUser.preferred_city,
                  city: city,
                  country: 'China',
                  is_email_verified: backendUser.is_verified,
                  is_phone_verified: !!backendUser.phone,
                  is_id_verified: backendUser.is_verified,
                  is_verified: backendUser.is_verified,
                  verification_badge: backendUser.verification_badge,
                  verification_status: (backendUser.is_verified ? 'verified' : 'unverified') as Profile['verification_status'],
                  followers_count: backendUser.followers_count || 0,
                  following_count: backendUser.following_count || 0,
                  created_at: backendUser.created_at,
                  last_login: backendUser.last_login,
                  instagram: backendUser.instagram,
                  twitter: backendUser.twitter,
                  wechat_id: backendUser.wechat_id,
                  staff_id: backendUser.staff_id ?? null,
                  staff_role: backendUser.staff_role ?? null,
                  staff_permissions: backendUser.staff_permissions ?? null,
                  business_name: backendUser.business_name ?? null,
                };

                const session: Session = {
                  access_token: token,
                  token_type: 'bearer',
                  expires_in: 3600 * 24,
                  refresh_token: '',
                  user: { id: String(backendUser.id), email: backendUser.email, phone: backendUser.phone } as User,
                };

                // Preserve locally-selected city, default to 'all' so users see nationwide content
                const currentSelectedCity = get().selectedCity;
                const finalSelectedCity = currentSelectedCity || 'all';

                set({
                  user: { id: String(backendUser.id), email: backendUser.email, phone: backendUser.phone } as User,
                  profile,
                  session,
                  isAuthenticated: true,
                  isLoading: false,
                  selectedCity: finalSelectedCity,
                });

                // Hydrate secondary stores & role profiles non-blocking in background
                import('./cartStore').then(({ useCartStore }) => {
                  useCartStore.getState().setUserId(String(backendUser.id));
                }).catch(() => {});

                if (roleType === 'admin' || roleType === 'super_admin') {
                  void get().fetchPermissions();
                }

                if (roleType === 'business') {
                  void get().fetchBusinessProfile();
                } else if (roleType === 'artist') {
                  void get().fetchArtistProfile();
                }

                return;
              } else if (response.status === 401 || response.status === 403) {
                // Token explicitly rejected - log out if token hasn't changed
                if (localStorage.getItem('auth-token') === token) {
                  await get().logout();
                }
              }
            } catch (error) {
              console.error('Token validation error:', error);
            }
          }

          // No valid token or auth failed - run geolocation for anonymous users
          const { selectedCity } = get();
          if (!selectedCity) {
            get().detectCityByLocation();
          }
        } catch (error) {
          console.error('Auth initialization error:', error);
        } finally {
          set({ isLoading: false });
        }
      },

      // Fetch cities from backend API
      fetchCities: async () => {
        if (get().cities.length > 0) return;
        try {
          const response = await fetch(`${API_BASE_URL}/cities`);
          if (response.ok) {
            const data = await response.json();
            set({ cities: data || [] });
          } else {
            set({ cities: [] });
          }
        } catch (error) {
          console.error('Error fetching cities:', error);
          set({ cities: [] });
        }
      },

      // Detect nearest city from browser geolocation
      detectCityByLocation: async () => {
        const { selectedCity, isAuthenticated } = get();
        // Only auto-detect if user hasn't manually selected a city and is not logged in
        if (selectedCity) return;
        if (isAuthenticated) return;
        if (!navigator.geolocation) return;
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            try {
              // Re-check state inside callback - auth may have completed while geolocation was pending
              const { selectedCity: currentCity, isAuthenticated: nowAuth } = get();
              if (currentCity) return;
              if (nowAuth) return;

              const { latitude, longitude } = position.coords;
              const response = await fetch(
                `${API_BASE_URL}/cities/detect?lat=${latitude}&lng=${longitude}`
              );
              if (response.ok) {
                const data = await response.json();
                if (data.city?.id) {
                  get().setSelectedCity(data.city.id);
                }
              }
            } catch (error) {
              console.error('Error detecting city:', error);
            }
          },
          (error) => {
            console.error('Geolocation error:', error);
          },
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
        );
      },

      // Email + Password Login
      loginWithEmail: async (email: string, password: string, preloadedLoginData?: unknown) => {
        set({ isLoading: true });
        const cleanEmail = (email || '').trim().toLowerCase();

        try {
          let data: any;
          if (preloadedLoginData) {
            // Reuse a login payload already obtained elsewhere (e.g. 2FA/PIN verification)
            data = preloadedLoginData;
          } else {
            const response = await fetchWithErrorHandling(`${API_BASE_URL}/auth/login`, {
              method: 'POST',
              body: JSON.stringify({ email: cleanEmail, password }),
            });
            data = await response.json();
          }

          if (data && data.requires_2fa) {
            const err = new Error('2FA_REQUIRED') as Error & { twoFactorToken?: string };
            err.twoFactorToken = data.two_factor_token;
            throw err;
          }

          // Map Backend User response to Frontend state
          const backendUser = data.user;
          const accessToken = data.access_token;

          // Construct Supabase-like User object
          const user: User = {
            id: String(backendUser.id),
            aud: 'authenticated',
            role: 'authenticated',
            email: backendUser.email,
            phone: backendUser.phone,
            confirmed_at: backendUser.created_at,
            created_at: backendUser.created_at,
            last_sign_in_at: backendUser.last_login,
            app_metadata: { provider: 'email' },
            user_metadata: {},
            identities: [],
            updated_at: backendUser.updated_at || backendUser.created_at,
          };

          // Map Role - handle both uppercase (enum) and lowercase formats
          let roleType: UserRole = 'user';
          let role: 'user' | 'organizer' | 'admin' | 'dj' | 'vendor' = 'user';

          const backendRoleRaw = backendUser.role || '';
          const backendRole = backendRoleRaw.toLowerCase ? backendRoleRaw.toLowerCase() : String(backendRoleRaw).toLowerCase();

          // BUSINESS and ORGANIZER roles are treated the same (unified as Business)
          if (backendRole === 'business' || backendRole === 'organizer') {
            roleType = 'business';
            role = 'organizer'; // Keep 'organizer' for backend compatibility
          } else if (backendRole === 'artist' || backendRole === 'dj') {
            roleType = 'artist';
            role = 'dj';
          } else if (backendRole === 'super_admin') {
            roleType = 'super_admin';
            role = 'admin';
          } else if (backendRole === 'admin') {
            roleType = 'admin';
            role = 'admin';
          } else if (backendRole === 'vendor') {
            // Legacy vendor role turned into standard user
            roleType = 'user';
            role = 'user';
          }

          const city = get().cities.find(c =>
            c.id.toLowerCase() === (backendUser.preferred_city || '').toLowerCase()
          ) || null;

          // Construct Profile object
          const profile: Profile = {
            id: String(backendUser.id),
            email: backendUser.email || '',
            phone: backendUser.phone,
            role: role,
            role_type: roleType,
            status: 'active',
            first_name: backendUser.first_name,
            last_name: backendUser.last_name,
            display_name: `${backendUser.first_name || ''} ${backendUser.last_name || ''}`.trim(),
            username: backendUser.username || null,
            avatar_url: backendUser.avatar_url,
            banner_url: backendUser.background_url || null,
            background_url: backendUser.background_url || null,
            bio: backendUser.bio,
            city_id: backendUser.preferred_city,
            city: city,
            country: 'China',
            is_email_verified: backendUser.is_verified,
            is_phone_verified: !!backendUser.phone,
            is_id_verified: backendUser.is_verified,
            is_verified: backendUser.is_verified,
            verification_badge: backendUser.verification_badge,
            verification_status: backendUser.is_verified ? 'verified' : 'unverified',
            followers_count: backendUser.followers_count || 0,
            following_count: backendUser.following_count || 0,
            created_at: backendUser.created_at,
            last_login: backendUser.last_login,
            instagram: backendUser.instagram,
            twitter: backendUser.twitter,
            wechat_id: backendUser.wechat_id,
            staff_id: backendUser.staff_id ?? null,
            staff_role: backendUser.staff_role ?? null,
            staff_permissions: backendUser.staff_permissions ?? null,
            business_name: backendUser.business_name ?? null,
          };

          // Basic emulation of session
          const session: Session = {
            access_token: accessToken,
            token_type: 'bearer',
            expires_in: 3600 * 24,
            refresh_token: data.refresh_token || '',
            user: user,
          };

          // Store tokens in localStorage for persistence
          localStorage.setItem('auth-token', accessToken);
          localStorage.setItem('refresh-token', data.refresh_token || '');

          set({
            user: user,
            profile: profile,
            businessProfile: null,
            artistProfile: null,
            session: session,
            isAuthenticated: true,
            isLoading: false,
            selectedCity: get().selectedCity || 'all',
          });

          // Fetch admin permissions, cart store, and role profiles in background without blocking navigation
          if (roleType === 'admin' || roleType === 'super_admin') {
            void get().fetchPermissions();
          }

          // Strict tenant isolation: reset vendor store on account switch / new login
          import('./vendorStore').then(({ resetVendorStore }) => {
            resetVendorStore();
          }).catch(() => {});

          import('./cartStore').then(({ useCartStore }) => {
            useCartStore.getState().setUserId(user.id);
          }).catch(() => {});

          if (roleType === 'business') {
            void get().fetchBusinessProfile();
          } else if (roleType === 'artist') {
            void get().fetchArtistProfile();
          }

          return profile;

        } catch (error: unknown) {
          console.error('Login error:', error);
          set({ isLoading: false });
          throw new Error((error as { message?: string }).message || 'Login failed');
        }
      },

      // Email Registration with Role - Using Backend API
      registerWithEmail: async (data: RegisterData) => {
        set({ isLoading: true });

        try {
          // Normalize role type
          const rawRoleType = data.role_type as string || 'user';
          const roleType = rawRoleType === 'artist_dj' ? 'artist' : rawRoleType as UserRole;
          const cleanEmail = (data.email || '').trim().toLowerCase();

          const response = await fetch(`${API_BASE_URL}/auth/register`, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              email: cleanEmail,
              phone: data.phone ? data.phone.trim() : undefined,
              password: data.password,
              first_name: data.first_name,
              last_name: data.last_name,
              username: data.username ? data.username.trim().replace(/^@/, '') : undefined,
              role: roleType,
              city: data.city_id,
              business_name: data.business_name,
              business_type: data.business_type,
              artist_type: data.artist_type,
              vendor_type: data.vendor_type,
            }),
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Registration failed');
          }

          const authData = await response.json();

          if (authData.access_token) {
            await get().loginWithEmail(cleanEmail, data.password, authData);
          } else {
            set({ isLoading: false });
          }
        } catch (error: unknown) {
          set({ isLoading: false });
          throw new Error((error as { message?: string }).message || 'Registration failed');
        }
      },

      // Send OTP via backend API (SMS or Email) - DISABLED
      sendOTP: async (_identifier: string) => {
        // OTP flow disabled - registration and login use direct password only
        return { success: true, message: 'OTP not required' };
      },

      // Verify OTP via backend API - DISABLED
      verifyOTP: async (_identifier: string, _code: string) => {
        // OTP flow disabled - registration and login use direct password only
        return true;
      },

      // Logout
      logout: async () => {
        const currentToken = get().token || get().session?.access_token || (() => {
          try {
            return localStorage.getItem('auth-token');
          } catch {
            return null;
          }
        })();

        // Revoke server-side JWT token_version + refresh token and clear HttpOnly cookies
        try {
          await fetch(`${API_BASE_URL}/auth/logout`, {
            method: 'POST',
            credentials: 'include',
            headers: currentToken ? { Authorization: `Bearer ${currentToken}` } : {},
          });
        } catch {}

        // Import cart store to clear cart
        const { useCartStore } = await import('./cartStore');
        const cartStore = useCartStore.getState();
        cartStore.clearCart();

        // Strict tenant isolation: reset vendor store & remove any residual cache
        try {
          const { resetVendorStore } = await import('./vendorStore');
          resetVendorStore();
        } catch {}

        try {
          localStorage.removeItem('vendor-storage');
          localStorage.removeItem('auth-token');
          localStorage.removeItem('refresh-token');
          localStorage.removeItem('token');
          sessionStorage.clear();
        } catch {}

        set({
          user: null,
          profile: null,
          businessProfile: null,
          artistProfile: null,
          session: null,
          token: null,
          isAuthenticated: false,
        });
      },

      // Update Profile
      updateProfile: async (data: Partial<Profile>) => {
        const { user, profile, session } = get();
        if (!user || !profile || !session?.access_token) throw new Error('Not authenticated');

        try {
          // Update via backend API
          const response = await fetch(`${API_BASE_URL}/auth/me`, {
            method: 'PUT',
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(data),
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Failed to update profile');
          }

          // Fetch fresh profile to ensure state matches backend
          const meResponse = await fetch(`${API_BASE_URL}/auth/me`, {
            headers: { 'Authorization': `Bearer ${session.access_token}` },
          });
          if (!meResponse.ok) throw new Error('Failed to fetch updated profile');
          const backendUser = await meResponse.json();

          const city = get().cities.find(c =>
            c.id.toLowerCase() === (backendUser.preferred_city || '').toLowerCase()
          ) || null;

          const updatedProfile: Profile = {
            ...profile,
            first_name: backendUser.first_name,
            last_name: backendUser.last_name,
            display_name: `${backendUser.first_name || ''} ${backendUser.last_name || ''}`.trim() || backendUser.username || profile.display_name,
            username: backendUser.username || null,
            bio: backendUser.bio,
            avatar_url: backendUser.avatar_url || backendUser.vendor_profile?.logo_url || null,
            banner_url: backendUser.background_url || backendUser.vendor_profile?.banner_url || null,
            background_url: backendUser.background_url || backendUser.vendor_profile?.banner_url || null,
            phone: backendUser.phone,
            city_id: backendUser.preferred_city,
            city: city,
            instagram: backendUser.instagram,
            twitter: backendUser.twitter,
            wechat_id: backendUser.wechat_id,
            website: backendUser.website,
            is_verified: backendUser.is_verified,
            verification_badge: backendUser.verification_badge,
            verification_status: backendUser.is_verified ? 'verified' : 'unverified',
            followers_count: backendUser.followers_count || 0,
            following_count: backendUser.following_count || 0,
            business_name:
              backendUser.business_profile?.business_name ||
              backendUser.organizer_profile?.organization_name ||
              backendUser.vendor_profile?.business_name ||
              backendUser.business_name ||
              profile.business_name ||
              null,
          };

          set({ profile: updatedProfile, selectedCity: get().selectedCity || 'all' });
          if (profile.role_type === 'business') {
            await get().fetchBusinessProfile();
          } else if (profile.role_type === 'artist') {
            await get().fetchArtistProfile();
          } else if (profile.role_type === 'vendor') {
            try {
              const { useVendorStore } = await import('./vendorStore');
              if (session?.access_token) {
                await useVendorStore.getState().fetchProfile(session.access_token);
              }
            } catch {}
          }
        } catch (error: unknown) {
          console.error('Profile update error:', error);
          throw new Error((error as { message?: string }).message || 'Failed to update profile');
        }
      },

      // Upload Avatar
      uploadAvatar: async (file: File): Promise<string> => {
        const { session } = get();
        const authToken = session?.access_token || localStorage.getItem('auth-token') || localStorage.getItem('token');
        if (!authToken) throw new Error('Not authenticated');

        // Validate file (supports HEIC/HEIF and standard image formats)
        const isImage = (file.type && file.type.startsWith('image/')) || /\.(jpg|jpeg|png|gif|webp|heic|heif|bmp|jfif)$/i.test(file.name);
        if (!isImage) {
          throw new Error('Please select a valid image file');
        }
        if (file.size > 25 * 1024 * 1024) { // 25MB raw smartphone photo limit before client compression
          throw new Error('Image size must be less than 25MB');
        }

        const preparedFile = await optimizeImageForUpload(file, 1024, 0.86);
        const formData = new FormData();
        formData.append('file', preparedFile);

        try {
          const response = await fetch(`${API_BASE_URL}/media/upload`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${authToken}`,
            },
            body: formData,
          });

          if (!response.ok) {
            const contentType = response.headers.get('content-type');
            let errorData;
            try {
              if (contentType?.includes('application/json')) {
                errorData = await response.json();
              } else {
                errorData = { detail: await response.text() };
              }
            } catch {
              errorData = { detail: `Upload failed: HTTP ${response.status}` };
            }
            throw new Error(extractApiErrorMessage(errorData, 'Failed to upload avatar'));
          }

          const data = await response.json();
          const avatarUrl = data.url;

          // Update user profile with new avatar URL
          const updateResponse = await fetch(`${API_BASE_URL}/auth/me`, {
            method: 'PUT',
            headers: {
              'Authorization': `Bearer ${authToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ avatar_url: avatarUrl }),
          });

          if (!updateResponse.ok) {
            const error = await updateResponse.json().catch(() => ({}));
            throw new Error(extractApiErrorMessage(error, 'Failed to update profile with avatar'));
          }

          // Update local profile state across user, vendor, and business views immediately
          const { profile, businessProfile } = get();
          if (profile) {
            const updatedProfile: any = { ...profile, avatar_url: avatarUrl };
            if (updatedProfile.vendor_profile) {
              updatedProfile.vendor_profile = { ...updatedProfile.vendor_profile, logo_url: avatarUrl };
            }
            set({
              profile: updatedProfile,
              ...(businessProfile ? { businessProfile: { ...businessProfile, logo_url: avatarUrl } as any } : {}),
            });
          }

          return avatarUrl;
        } catch (error: unknown) {
          if (error instanceof TypeError && (error as TypeError).message.includes('Failed to fetch')) {
            throw new Error(
              'Network error: Unable to connect to server. Please check your connection and try again.'
            );
          }
          throw error;
        }
      },

      // Upload Banner
      uploadBanner: async (file: File): Promise<string> => {
        const { session } = get();
        const authToken = session?.access_token || localStorage.getItem('auth-token') || localStorage.getItem('token');
        if (!authToken) throw new Error('Not authenticated');

        // Validate file (supports HEIC/HEIF and standard image formats)
        const isImage = (file.type && file.type.startsWith('image/')) || /\.(jpg|jpeg|png|gif|webp|heic|heif|bmp|jfif)$/i.test(file.name);
        if (!isImage) {
          throw new Error('Please select a valid image file');
        }
        if (file.size > 25 * 1024 * 1024) { // 25MB raw smartphone photo limit before client compression
          throw new Error('Image size must be less than 25MB');
        }

        const preparedFile = await optimizeImageForUpload(file, 1920, 0.85);
        const formData = new FormData();
        formData.append('file', preparedFile);

        try {
          const response = await fetch(`${API_BASE_URL}/media/upload`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${authToken}`,
            },
            body: formData,
          });

          if (!response.ok) {
            const contentType = response.headers.get('content-type');
            let errorData;
            try {
              if (contentType?.includes('application/json')) {
                errorData = await response.json();
              } else {
                errorData = { detail: await response.text() };
              }
            } catch {
              errorData = { detail: `Upload failed: HTTP ${response.status}` };
            }
            throw new Error(extractApiErrorMessage(errorData, 'Failed to upload banner'));
          }

          const data = await response.json();
          const bannerUrl = data.url;

          // Update user profile with new banner URL
          const updateResponse = await fetch(`${API_BASE_URL}/auth/me`, {
            method: 'PUT',
            headers: {
              'Authorization': `Bearer ${authToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ background_url: bannerUrl }),
          });

          if (!updateResponse.ok) {
            const error = await updateResponse.json().catch(() => ({}));
            throw new Error(extractApiErrorMessage(error, 'Failed to update profile with banner'));
          }

          // Update local profile state
          const { profile } = get();
          if (profile) {
            set({ profile: { ...profile, background_url: bannerUrl, banner_url: bannerUrl } });
          }

          return bannerUrl;
        } catch (error: unknown) {
          if (error instanceof TypeError && (error as TypeError).message.includes('Failed to fetch')) {
            throw new Error(
              'Network error: Unable to connect to server. Please check your connection and try again.'
            );
          }
          throw error;
        }
      },

      // Upload gallery image for business profile
      uploadGalleryImage: async (file: File): Promise<string> => {
        const { session, businessProfile } = get();
        if (!session?.access_token) throw new Error('Not authenticated');
        if (!businessProfile) throw new Error('No business profile');

        // Validate file
        if (!file.type.startsWith('image/')) {
          throw new Error('Please select a valid image file');
        }
        if (file.size > 5 * 1024 * 1024) { // 5MB
          throw new Error('Image size must be less than 5MB');
        }

        const formData = new FormData();
        formData.append('file', file);

        try {
          // Upload the image
          const response = await fetch(`${API_BASE_URL}/media/upload`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
            },
            body: formData,
          });

          if (!response.ok) {
            const contentType = response.headers.get('content-type');
            let errorData;
            try {
              if (contentType?.includes('application/json')) {
                errorData = await response.json();
              } else {
                errorData = { detail: await response.text() };
              }
            } catch {
              errorData = { detail: `Upload failed: HTTP ${response.status}` };
            }
            throw new Error(errorData.detail || 'Failed to upload image');
          }

          const data = await response.json();
          const imageUrl = data.url;

          // Add to existing gallery images
          const currentGallery = businessProfile.gallery_images || [];
          const updatedGallery = [...currentGallery, imageUrl];

          // Update business profile with new gallery
          const updateResponse = await fetch(`${API_BASE_URL}/business/profile`, {
            method: 'PUT',
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              business_name: businessProfile.business_name,
              gallery_images: updatedGallery,
            }),
          });

          if (!updateResponse.ok) {
            const error = await updateResponse.json();
            throw new Error(error.detail || 'Failed to update gallery');
          }

          const updated = await updateResponse.json();
          set({ businessProfile: updated });

          return imageUrl;
        } catch (error: unknown) {
          if (error instanceof TypeError && (error as TypeError).message.includes('Failed to fetch')) {
            throw new Error(
              'Network error: Unable to connect to server. Please check if the backend is running at ' +
              API_BASE_URL
            );
          }
          throw error;
        }
      },

      // Set Selected City (browsing discovery filter - decoupled from user's permanent home city)
      // Immediately updates UI, aborts stale in-flight city requests, and persists across sessions.
      setSelectedCity: (city: string) => {
        const prev = get().selectedCity;
        if (prev === city) return;
        queryCache.abortAllCityScopes();
        set({ selectedCity: city });
        if (get().isAuthenticated && city && city !== 'all') {
          import('@/lib/activityTracker').then(({ trackActivity }) => {
            trackActivity({
              action_type: 'city_filter_change',
              entity_type: 'city',
              city,
              metadata: { previous_city: prev || 'all', city },
            });
          });
        }
      },

      // Refresh Session
      refreshSession: async () => {
        if (isRefreshingSession) return;
        isRefreshingSession = true;
        try {
          const refreshToken = localStorage.getItem('refresh-token');
          if (!refreshToken) return;

          const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: refreshToken }),
          });

          if (response.ok) {
            const data = await response.json();
            const accessToken = data.access_token;
            const newRefreshToken = data.refresh_token;

            localStorage.setItem('auth-token', accessToken);
            localStorage.setItem('refresh-token', newRefreshToken);

            const { session, profile } = get();
            if (session) {
              set({
                session: { ...session, access_token: accessToken, refresh_token: newRefreshToken },
              });
            }

            // Also refresh user profile
            const meRes = await fetch(`${API_BASE_URL}/auth/me`, {
              headers: { 'Authorization': `Bearer ${accessToken}` },
            });
            if (meRes.ok && profile) {
              const backendUser = await meRes.json();
              const city = get().cities.find(c =>
                c.id.toLowerCase() === (backendUser.preferred_city || '').toLowerCase()
              ) || null;
              set({
                profile: {
                  ...profile,
                  first_name: backendUser.first_name,
                  last_name: backendUser.last_name,
                  display_name: `${backendUser.first_name || ''} ${backendUser.last_name || ''}`.trim(),
                  username: backendUser.username || null,
                  avatar_url: backendUser.avatar_url || backendUser.vendor_profile?.logo_url || null,
                  banner_url: backendUser.background_url || backendUser.vendor_profile?.banner_url || null,
                  background_url: backendUser.background_url || backendUser.vendor_profile?.banner_url || null,
                  bio: backendUser.bio,
                  city_id: backendUser.preferred_city,
                  city: city,
                  phone: backendUser.phone,
                  instagram: backendUser.instagram,
                  twitter: backendUser.twitter,
                  wechat_id: backendUser.wechat_id,
                  website: backendUser.website,
                  is_verified: backendUser.is_verified,
                  verification_badge: backendUser.verification_badge,
                  verification_status: backendUser.is_verified ? 'verified' : 'unverified',
                  followers_count: backendUser.followers_count || 0,
                  following_count: backendUser.following_count || 0,
                },
                selectedCity: get().selectedCity || 'all',
              });
            }
          } else {
            // Refresh failed - log out
            await get().logout();
          }
        } catch (error) {
          console.error('Session refresh error:', error);
          await get().logout();
        } finally {
          isRefreshingSession = false;
        }
      },

      // Fetch Business Profile
      fetchBusinessProfile: async () => {
        const { session } = get();
        if (!session?.access_token) return;

        try {
          const response = await fetch(`${API_BASE_URL}/business/profile`, {
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
            },
          });

          if (response.ok) {
            const businessProfile = await response.json();
            set({ businessProfile });
          }
        } catch (error) {
          console.error('Failed to fetch business profile:', error);
        }
      },

      // Fetch Artist Profile
      fetchArtistProfile: async () => {
        const { session } = get();
        if (!session?.access_token) return;

        try {
          const response = await fetch(`${API_BASE_URL}/artist/profile`, {
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
            },
          });

          if (response.ok) {
            const data = await response.json();
            // Backend returns nested { user, artist_profile }; extract artist_profile
            // Use explicit undefined check so null (no profile) is preserved instead of falling back to the full response
            const artistProfile = data.artist_profile !== undefined ? data.artist_profile : data;
            set({ artistProfile });
          }
        } catch (error) {
          console.error('Failed to fetch artist profile:', error);
        }
      },

      // Create Business Profile
      createBusinessProfile: async (data: BusinessProfileData) => {
        const { user, profile, session } = get();
        if (!user || !profile || !session?.access_token) throw new Error('Not authenticated');

        set({ isLoading: true });

        try {
          const response = await fetch(`${API_BASE_URL}/business/profile`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(data),
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Failed to create business profile');
          }

          const businessProfile = await response.json();

          // Only update role if user isn't already an admin/super_admin
          const currentRoleType = profile.role_type;
          const isAdmin = currentRoleType === 'admin' || currentRoleType === 'super_admin';
          const updatedProfile: Profile = {
            ...profile,
            ...(isAdmin ? {} : { role_type: 'business', role: 'organizer' })
          };

          set({
            profile: updatedProfile,
            businessProfile,
            isLoading: false,
          });
        } catch (error: unknown) {
          console.error('Business profile creation error:', error);
          set({ isLoading: false });
          throw error;
        }
      },

      // Update Business Profile
      updateBusinessProfile: async (data: Partial<BusinessProfile>) => {
        const { businessProfile, session } = get();
        if (!businessProfile || !session?.access_token) throw new Error('No business profile');

        try {
          const response = await fetch(`${API_BASE_URL}/business/profile`, {
            method: 'PUT',
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(data),
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Failed to update business profile');
          }

          const updated = await response.json();
          set({ businessProfile: updated });
        } catch (error: unknown) {
          console.error('Business profile update error:', error);
          throw error;
        }
      },

      // Create Artist Profile
      createArtistProfile: async (data: ArtistProfileData) => {
        const { user, profile, session } = get();
        if (!user || !profile || !session?.access_token) throw new Error('Not authenticated');

        set({ isLoading: true });

        try {
          const response = await fetch(`${API_BASE_URL}/artist/profile`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(data),
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Failed to create artist profile');
          }

          const responseData = await response.json();
          // Backend returns { message, profile: { id, stage_name, artist_type } }
          const artistProfile = responseData.profile || responseData.artist_profile || responseData;

          const updatedProfile: Profile = {
            ...profile,
            role_type: 'artist',
            role: 'dj'
          };

          set({
            profile: updatedProfile,
            artistProfile,
            isLoading: false,
          });
        } catch (error: unknown) {
          console.error('Artist profile creation error:', error);
          set({ isLoading: false });
          throw error;
        }
      },

      // Update Artist Profile
      updateArtistProfile: async (data: Partial<ArtistProfile>) => {
        const { artistProfile, session } = get();
        if (!artistProfile || !session?.access_token) throw new Error('No artist profile');

        try {
          const response = await fetch(`${API_BASE_URL}/artist/profile`, {
            method: 'PUT',
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(data),
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Failed to update artist profile');
          }

          const responseData = await response.json();
          // Backend returns { message, profile: { id, stage_name, ... } }
          const artistProfile = responseData.profile || responseData.artist_profile || responseData;
          set({ artistProfile });
        } catch (error: unknown) {
          console.error('Artist profile update error:', error);
          throw error;
        }
      },

      // Check if admin
      isAdmin: () => {
        const { profile } = get();
        return profile?.role_type === 'admin' ||
          profile?.role_type === 'super_admin' ||
          profile?.role === 'admin' ||
          profile?.role === 'super_admin';
      },

      isSuperAdmin: () => {
        const { profile } = get();
        return profile?.role_type === 'super_admin' || profile?.role === 'super_admin';
      },

      hasPermission: (permission: string) => {
        const { permissions, profile } = get();
        if (profile?.role === 'super_admin') return true;
        return permissions.includes(permission);
      },

      fetchPermissions: async () => {
        const { session } = get();
        if (!session?.access_token) return;
        try {
          const res = await fetch(`${API_BASE_URL}/admin/admins/me/permissions`, {
            headers: { Authorization: `Bearer ${session.access_token}` }
          });
          if (res.ok) {
            const data = await res.json();
            set({ permissions: data.permissions || [] });
          }
        } catch (err) {
          console.error('Failed to fetch permissions', err);
        }
      },

      // Set profile directly (used for refreshing profile data)
      setProfile: (profile: Profile) => {
        set({ profile });
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        user: state.user,
        profile: state.profile,
        session: state.session,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
        selectedCity: state.selectedCity,
      }),
    }
  )
);

export default useAuthStore;
