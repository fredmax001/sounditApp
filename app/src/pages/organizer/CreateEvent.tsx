import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Calendar, MapPin, Clock, Users, DollarSign, Plus, X, Upload, Loader2, AlertCircle,
  Ticket, ChevronLeft, Shield, Music, ImageIcon, CreditCard, Tag, Trash2, Pencil,
  Copy, Check, QrCode, Share2, Percent, Download
} from 'lucide-react';
import {
  renderEventShareQrCardPng,
  getCanonicalEventUrl,
  type EventQrCardData,
} from '@/lib/eventQrCardCanvas';
import { savePngBlobToDevice } from '@/lib/downloadImage';
import { slugify } from '@/lib/slug';
import { useEventStore } from '@/store/eventStore';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { WEB_ORIGIN, getMediaUrl } from '@/lib/appUrl';
import { useRoleBasedLayout } from '@/hooks/useDeviceDetection';
import CreateEventMobile from './CreateEventMobile';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

interface TicketTierData {
  id: string;
  name: string;
  price: string;
  quantity: string;
  description: string;
  saleStartDate: string;
  saleEndDate: string;
  maxPerPerson: string;
}

interface CreateEventFormData {
  title: string;
  titleCN: string;
  description: string;
  date: string;
  time: string;
  endDate: string;
  endTime: string;
  venue: string;
  address: string;
  city: string;
  capacity: string;
  image: string;
  photoAlbumUrl?: string;
  tags: string[];
  eventType: string;
  refundPolicy: string;
  refundsAllowed: boolean;
  requireId: boolean;
  showRemainingTickets: boolean;
  ticketPrice: string;
  promoterEnabled: boolean;
  commissionRate: string;
  discountPercent: string;
  maxDiscountAmount: string;
}

const EVENT_TYPES = ['Party', 'Concert', 'Festival', 'Day Party', 'Rooftop Party', 'Club Night', 'Live Music', 'DJ Set'];
const REFUND_POLICIES = ['Non-refundable', 'Full refund', 'Partial refund', 'Exchange only'];
const CITIES = ['Beijing', 'Shanghai', 'Guangzhou', 'Shenzhen', 'Chengdu', 'Hangzhou', 'Ningbo', 'Yiwu', 'Nanjing', 'Wuhan', "Xi'an", 'Chongqing', 'Suzhou', 'Tianjin', 'Qingdao', 'Dalian', 'Xiamen', 'Kunming', 'Changsha', 'Zhengzhou'];
const MUSIC_GENRES = ['Afrobeats', 'Amapiano', 'Afro House', 'Afro Tech', 'Gqom', 'Kwaito', 'Techno', 'House', 'Deep House', 'Tech House', 'Hip Hop', 'Trap', 'R&B', 'Soul', 'Jazz', 'Reggae', 'Dancehall', 'Soca', 'Highlife', 'Bongo Flava', 'Gospel', 'Pop', 'Rock', 'EDM', 'Drum & Bass', 'Latin', 'Live Band'];
const MAX_TICKET_TIERS = 4;

const SectionCard = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-white dark:bg-[#0D160D] border border-black/8 dark:border-white/10 rounded-xl sm:rounded-2xl p-4 sm:p-6 shadow-xs dark:shadow-none ${className}`}>
    {children}
  </div>
);

const SectionTitle = ({ icon: Icon, title }: { icon: React.ElementType; title: string }) => (
  <div className="flex items-center gap-2 mb-4">
    <Icon className="w-5 h-5 text-[#d3da0c]" />
    <h3 className="text-[#020b00] dark:text-white font-semibold text-lg">{title}</h3>
  </div>
);

const Label = ({ children, required }: { children: React.ReactNode; required?: boolean }) => (
  <label className="block text-gray-700 dark:text-gray-300 text-sm font-medium mb-2">
    {children}
    {required && <span className="text-red-500 ml-1">*</span>}
  </label>
);

const Input = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input
    {...props}
    className={`w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#d3da0c] focus:outline-none transition-colors ${props.className || ''}`}
  />
);

const TextArea = (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea
    {...props}
    className={`w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#d3da0c] focus:outline-none transition-colors resize-none ${props.className || ''}`}
  />
);

const Select = (props: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select
    {...props}
    className={`w-full px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#d3da0c] focus:outline-none transition-colors appearance-none cursor-pointer ${props.className || ''}`}
    style={{
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%236B7280'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'%3E%3C/path%3E%3C/svg%3E")`,
      backgroundRepeat: 'no-repeat',
      backgroundPosition: 'right 12px center',
      backgroundSize: '20px',
      ...props.style,
    }}
  />
);

const CreateEvent = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { createEvent, isLoading } = useEventStore();
  const { profile, businessProfile, fetchBusinessProfile, session } = useAuthStore();
  const { isMobileLayout } = useRoleBasedLayout(profile?.role_type || profile?.role);
  const token = session?.access_token;

  // Subscription gating
  useEffect(() => {
    const checkSubscription = async () => {
      if (!token) return;
      const role = profile?.role_type || profile?.role;
      if (role !== 'business' && role !== 'organizer') return;
      // Verified users bypass subscription requirement
      if (profile?.is_verified) return;
      try {
        const res = await axios.get(`${API_BASE_URL}/subscriptions/my-subscription`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.data?.has_subscription) {
          toast.warning(t('organizer.createEvent.subscriptionRequired') || 'Active subscription required');
          navigate('/subscriptions');
        }
      } catch {
        // let backend enforce
      }
    };
    checkSubscription();
  }, [token, profile, navigate, t]);

  useEffect(() => {
    const loadBusinessProfile = async () => {
      if (!businessProfile && profile?.id) {
        try {
          await fetchBusinessProfile();
        } catch {
          toast.warning(t('organizer.createEvent.businessProfileWarning'));
        }
      }
    };
    loadBusinessProfile();
  }, [profile, businessProfile, fetchBusinessProfile, t]);

  useEffect(() => {
    const fetchArtists = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/artists?limit=100`);
        if (res.ok) {
          const data = await res.json();
          setArtists(data.artists || data || []);
        }
      } catch {
        // non-blocking
      }
    };
    fetchArtists();
  }, []);

  const [formData, setFormData] = useState<CreateEventFormData>({
    title: '',
    titleCN: '',
    description: '',
    date: '',
    time: '',
    endDate: '',
    endTime: '',
    venue: '',
    address: '',
    city: '',
    capacity: '',
    image: '',
    photoAlbumUrl: '',
    tags: [],
    eventType: '',
    refundPolicy: 'Non-refundable',
    refundsAllowed: false,
    requireId: false,
    showRemainingTickets: true,
    ticketPrice: '',
    promoterEnabled: false,
    commissionRate: '10',
    discountPercent: '5',
    maxDiscountAmount: '',
  });

  const [ticketTiers, setTicketTiers] = useState<TicketTierData[]>([
    {
      id: '1',
      name: 'General Admission',
      price: '',
      quantity: '',
      description: '',
      saleStartDate: '',
      saleEndDate: '',
      maxPerPerson: '10',
    }
  ]);

  const [newTag, setNewTag] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [galleryFiles, setGalleryFiles] = useState<File[]>([]);
  const [galleryPreviews, setGalleryPreviews] = useState<string[]>([]);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);

  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [createdEvent, setCreatedEvent] = useState<EventQrCardData | null>(null);
  const [qrCardBlob, setQrCardBlob] = useState<Blob | null>(null);
  const [qrCardPreviewUrl, setQrCardPreviewUrl] = useState<string | null>(null);
  const [generatingQrCard, setGeneratingQrCard] = useState(false);
  const [downloadingQrCard, setDownloadingQrCard] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [wechatQrFile, setWechatQrFile] = useState<File | null>(null);
  const [alipayQrFile, setAlipayQrFile] = useState<File | null>(null);
  const [wechatQrPreview, setWechatQrPreview] = useState('');
  const [alipayQrPreview, setAlipayQrPreview] = useState('');
  const [paymentInstructions, setPaymentInstructions] = useState('');
  const [selectedDjs, setSelectedDjs] = useState<number[]>([]);
  const [djSearch, setDjSearch] = useState('');
  const [genreSearch, setGenreSearch] = useState('');
  const [artists, setArtists] = useState<{ id: number; name?: string; stage_name?: string; artist_type?: string | null; genre?: string | null }[]>([]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const handleTicketTierChange = (id: string, field: keyof TicketTierData, value: string) => {
    setTicketTiers(tiers => tiers.map(tier =>
      tier.id === id ? { ...tier, [field]: value } : tier
    ));
  };

  const addTicketTier = () => {
    if (ticketTiers.length >= MAX_TICKET_TIERS) {
      toast.error(t('organizer.createEvent.maxTiersError'));
      return;
    }
    const newId = String(Date.now());
    setTicketTiers([...ticketTiers, {
      id: newId,
      name: '',
      price: '',
      quantity: '',
      description: '',
      saleStartDate: '',
      saleEndDate: '',
      maxPerPerson: '10',
    }]);
  };

  const removeTicketTier = (id: string) => {
    if (ticketTiers.length <= 1) {
      toast.error(t('organizer.createEvent.minTiersError'));
      return;
    }
    setTicketTiers(tiers => tiers.filter(tier => tier.id !== id));
  };

  const handleAddTag = () => {
    if (newTag && !formData.tags.includes(newTag)) {
      setFormData({ ...formData, tags: [...formData.tags, newTag] });
      setNewTag('');
    }
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error(t('organizer.createEvent.invalidImageError'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t('organizer.createEvent.imageSizeError'));
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (e) => {
      setFormData(prev => ({ ...prev, image: e.target?.result as string }));
    };
    reader.readAsDataURL(file);
  };

  // AI flyer extraction — upload a flyer, system reads it and pre-fills the whole form
  const [isExtracting, setIsExtracting] = useState(false);
  const handleFlyerExtractSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token) return;
    if (!file.type.startsWith('image/')) {
      toast.error(t('organizer.createEvent.invalidImageError'));
      return;
    }
    setIsExtracting(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_BASE_URL}/assistant/extract-event`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      if (!res.ok) throw new Error('extraction failed');
      const data = await res.json();
      const d = data.draft || {};
      const to24h = (val?: string) => {
        if (!val) return '';
        const m = val.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        if (!m) return val.trim().slice(0, 5);
        let h = parseInt(m[1], 10) % 12;
        if (m[3].toUpperCase() === 'PM') h += 12;
        return `${String(h).padStart(2, '0')}:${m[2]}`;
      };
      // Keep the original file so it uploads normally on submit; show the server copy as preview
      setImageFile(file);
      setFormData(prev => ({
        ...prev,
        image: data.media_url ? getMediaUrl(data.media_url) : prev.image,
        title: d.title || prev.title,
        titleCN: d.title_cn || prev.titleCN,
        description: d.description || prev.description,
        date: d.start_date ? String(d.start_date).slice(0, 10) : prev.date,
        time: d.start_time ? to24h(d.start_time) : prev.time,
        endDate: d.end_date ? String(d.end_date).slice(0, 10) : prev.endDate,
        endTime: d.end_time ? to24h(d.end_time) : prev.endTime,
        venue: d.venue || prev.venue,
        address: d.address || prev.address,
        city: d.city || prev.city,
        tags: Array.isArray(d.tags) && d.tags.length ? d.tags : prev.tags,
        eventType: EVENT_TYPES.includes(d.event_type) ? d.event_type : prev.eventType,
        ticketPrice: d.ticket_price != null && d.ticket_price !== '' ? String(d.ticket_price) : prev.ticketPrice,
      }));
      toast.success(t('organizer.createEvent.extractSuccess') || 'Flyer details imported. Review and publish when ready.');
      if (Array.isArray(data.missing_fields) && data.missing_fields.length) {
        toast.info(`${t('organizer.createEvent.extractMissing') || 'Could not read'}: ${data.missing_fields.join(', ')}`);
      }
    } catch {
      toast.error(t('organizer.createEvent.extractError') || 'Could not read flyer. Please enter details manually.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleGallerySelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const validFiles = files.filter(file => {
      if (!file.type.startsWith('image/')) {
        toast.error(`Skipped ${file.name}: not an image`);
        return false;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`Skipped ${file.name}: exceeds 5MB`);
        return false;
      }
      return true;
    });

    setGalleryFiles(prev => [...prev, ...validFiles]);
    validFiles.forEach(file => {
      const reader = new FileReader();
      reader.onload = (e) => {
        setGalleryPreviews(prev => [...prev, e.target?.result as string]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeGalleryImage = (index: number) => {
    setGalleryFiles(prev => prev.filter((_, i) => i !== index));
    setGalleryPreviews(prev => prev.filter((_, i) => i !== index));
  };

  const handleQrFileSelect = (type: 'wechat' | 'alipay') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error(t('organizer.createEvent.invalidQrImage'));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error(t('organizer.createEvent.qrSizeError'));
      return;
    }
    if (type === 'wechat') {
      setWechatQrFile(file);
      setWechatQrPreview(URL.createObjectURL(file));
    } else {
      setAlipayQrFile(file);
      setAlipayQrPreview(URL.createObjectURL(file));
    }
  };

  const uploadQrCodes = async (eventId: number) => {
    if (!wechatQrFile && !alipayQrFile && !paymentInstructions) return;
    const authToken = localStorage.getItem('auth-token') || localStorage.getItem('auth_token') || localStorage.getItem('token');
    if (!authToken) return;

    const formDataUpload = new FormData();
    if (wechatQrFile) formDataUpload.append('wechat_qr', wechatQrFile);
    if (alipayQrFile) formDataUpload.append('alipay_qr', alipayQrFile);
    if (paymentInstructions) formDataUpload.append('payment_instructions', paymentInstructions);
    if (formData.ticketPrice) formDataUpload.append('ticket_price', formData.ticketPrice);

    try {
      const res = await fetch(`${API_BASE_URL}/events/${eventId}/upload-qr`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: formDataUpload,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.detail || t('organizer.createEvent.failedToUploadQrCodes', 'Failed to upload QR codes'));
      }
    } catch {
      toast.error(t('organizer.createEvent.failedToUploadQrCodes', 'Failed to upload QR codes'));
    }
  };

  const uploadFile = async (file: File): Promise<string> => {
    const authToken = localStorage.getItem('auth-token') || localStorage.getItem('auth_token') || localStorage.getItem('token');
    if (!authToken) throw new Error(t('organizer.createEvent.authRequiredError'));
    const formDataUpload = new FormData();
    formDataUpload.append('file', file);
    const response = await fetch(`${API_BASE_URL}/media/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
      body: formDataUpload,
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || t('organizer.createEvent.uploadImageError'));
    }
    const data = await response.json();
    return data.url;
  };

  const uploadFlyer = async (): Promise<string> => {
    if (!imageFile) return formData.image;
    setIsUploadingImage(true);
    try {
      return await uploadFile(imageFile);
    } finally {
      setIsUploadingImage(false);
    }
  };

  const uploadGallery = async (): Promise<string[]> => {
    if (galleryFiles.length === 0) return [];
    setIsUploadingGallery(true);
    try {
      const urls = await Promise.all(galleryFiles.map(file => uploadFile(file)));
      return urls;
    } finally {
      setIsUploadingGallery(false);
    }
  };

  const createTicketTierApi = async (eventId: number, tier: TicketTierData, authToken: string) => {
    const response = await fetch(`${API_BASE_URL}/events/${eventId}/ticket-tiers`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: tier.name,
        price: parseFloat(tier.price),
        quantity: parseInt(tier.quantity),
        description: tier.description,
        currency: 'CNY',
        max_per_order: parseInt(tier.maxPerPerson) || 10,
        sale_start: tier.saleStartDate ? `${tier.saleStartDate}T00:00:00` : undefined,
        sale_end: tier.saleEndDate ? `${tier.saleEndDate}T23:59:59` : undefined,
      }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || `Failed to create tier: ${tier.name}`);
    }
    return response.json();
  };

  const handleSubmit = async (status: 'draft' | 'approved' = 'approved') => {
    if (isSubmitting) return;
    if (!formData.title.trim()) {
      toast.error(t('organizer.createEvent.titleRequired'));
      return;
    }
    if (!formData.date) {
      toast.error(t('organizer.createEvent.dateRequired'));
      return;
    }
    if (!formData.time) {
      toast.error(t('organizer.createEvent.timeRequired'));
      return;
    }
    if (Boolean(formData.endDate) !== Boolean(formData.endTime)) {
      toast.error(t('organizer.createEvent.enterBothEndDateAndTime', 'Enter both an end date and end time, or leave both blank.'));
      return;
    }
    if (formData.endDate && formData.endTime) {
      const startsAt = new Date(`${formData.date}T${formData.time}`);
      const endsAt = new Date(`${formData.endDate}T${formData.endTime}`);
      if (endsAt <= startsAt) {
        toast.error(t('organizer.createEvent.endTimeAfterStartError', 'The event end time must be after the start time.'));
        return;
      }
    }
    if (!formData.venue.trim()) {
      toast.error(t('organizer.createEvent.venueRequired'));
      return;
    }
    if (!formData.city.trim()) {
      toast.error(t('organizer.createEvent.cityRequired'));
      return;
    }
    if (!formData.capacity || parseInt(formData.capacity) < 1) {
      toast.error(t('organizer.createEvent.capacityRequired'));
      return;
    }
    if (!formData.image && !imageFile) {
      toast.error(t('organizer.createEvent.flyerRequired'));
      return;
    }

    for (const tier of ticketTiers) {
      if (!tier.name.trim()) {
        toast.error(t('organizer.createEvent.tierNameRequired', { id: tier.id }));
        return;
      }
      const tierPrice = parseFloat(tier.price);
      if (isNaN(tierPrice) || tierPrice < 0) {
        toast.error(t('organizer.createEvent.tierPriceRequired', { name: tier.name }));
        return;
      }
      if (!tier.quantity || parseInt(tier.quantity) < 1) {
        toast.error(t('organizer.createEvent.tierQuantityRequired', { name: tier.name }));
        return;
      }
    }

    const businessId = businessProfile?.id;
    if (!businessId) {
      toast.error(t('organizer.createEvent.businessProfileMissing'));
      return;
    }

    const authToken = localStorage.getItem('auth-token') || localStorage.getItem('auth_token') || localStorage.getItem('token');
    if (!authToken) {
      toast.error(t('organizer.createEvent.authRequiredError'));
      return;
    }

    try {
      const flyerImageUrl = imageFile ? await uploadFlyer() : formData.image;
      const galleryUrls = galleryFiles.length > 0 ? await uploadGallery() : [];

      // Build description with embedded metadata
      let fullDescription = formData.description || '';
      fullDescription = `${t('organizer.createEvent.venuePrefix')} ${formData.venue}${formData.address ? `, ${formData.address}` : ''}\n\n${fullDescription}`;

      const startLocal = new Date(`${formData.date}T${formData.time}`);
      const endLocal = formData.endDate && formData.endTime
        ? new Date(`${formData.endDate}T${formData.endTime}`)
        : startLocal;

      const eventData = {
        title: formData.title.trim(),
        title_cn: formData.titleCN.trim() || undefined,
        description: fullDescription.trim(),
        start_date: startLocal.toISOString(),
        end_date: endLocal.toISOString(),
        city: formData.city.trim().toLowerCase(),
        flyer_image: flyerImageUrl,
        gallery_images: galleryUrls.length > 0 ? galleryUrls : undefined,
        photo_album_url: formData.photoAlbumUrl?.trim() || undefined,
        capacity: parseInt(formData.capacity),
        status: status,
        address: formData.address || formData.venue,
        event_type: formData.eventType || undefined,
        refund_policy: formData.refundPolicy || undefined,
        refunds_allowed: formData.refundsAllowed,
        require_id: formData.requireId,
        show_remaining_tickets: formData.showRemainingTickets,
        ticket_price: formData.ticketPrice ? parseFloat(formData.ticketPrice) : undefined,
        tags: formData.tags.length > 0 ? formData.tags : undefined,
        dj_ids: selectedDjs.length > 0 ? selectedDjs : undefined,
        promoter_enabled: formData.promoterEnabled,
        default_commission_rate: formData.promoterEnabled ? parseFloat(formData.commissionRate || '10') : undefined,
        default_discount_percent: formData.promoterEnabled ? parseFloat(formData.discountPercent || '5') : undefined,
        max_discount_amount: formData.promoterEnabled && formData.maxDiscountAmount ? parseFloat(formData.maxDiscountAmount) : undefined,
      };

      const event = await createEvent(eventData as unknown as Parameters<typeof createEvent>[0]);

      if (event && event.id) {
        for (const tier of ticketTiers) {
          await createTicketTierApi(Number(event.id), tier, authToken);
        }

        // Refresh event list so new event appears immediately
        try {
          await useEventStore.getState().fetchMyEvents();
        } catch {
          // non-blocking
        }

        toast.success(status === 'draft' ? t('organizer.createEvent.draftSuccess') : t('organizer.createEvent.publishSuccess'));
        const enrichedCardEvent: EventQrCardData = {
          ...(event as any),
          id: event.id,
          title: event.title || formData.title.trim(),
          start_date: (event as any).start_date || startLocal.toISOString(),
          venue_name: (event as any).venue_name || formData.venue.trim(),
          address: (event as any).address || formData.address.trim() || formData.venue.trim(),
          city: (event as any).city || formData.city.trim(),
          event_type: (event as any).event_type || formData.eventType || undefined,
          tags: (event as any).tags || (formData.tags.length > 0 ? formData.tags : undefined),
          organizer_name:
            (event as any).organizer_name ||
            businessProfile?.business_name ||
            undefined,
          ticket_price:
            (event as any).ticket_price ??
            (formData.ticketPrice ? parseFloat(formData.ticketPrice) : undefined),
          ticket_tiers: ticketTiers.map((tier) => ({
            id: tier.id,
            name: tier.name,
            price: parseFloat(tier.price || '0') || 0,
            quantity: parseInt(tier.quantity || '0', 10) || 0,
            quantity_sold: 0,
            status: 'available',
          })),
        };
        setCreatedEvent(enrichedCardEvent);
        setShowSuccessModal(true);

        // Upload payment QR codes
        await uploadQrCodes(Number(event.id));
      }
    } catch (error) {
      console.error('Failed to create event:', error);
      toast.error(error instanceof Error ? error.message : t('organizer.createEvent.createError'));
    }
  };

  const isSubmitting = isLoading || isUploadingImage || isUploadingGallery;

  useEffect(() => {
    if (!showSuccessModal || !createdEvent) {
      setQrCardBlob(null);
      setQrCardPreviewUrl(null);
      return;
    }
    let cancelled = false;
    let objUrl: string | null = null;
    setGeneratingQrCard(true);
    renderEventShareQrCardPng(createdEvent)
      .then((blob) => {
        if (cancelled) return;
        objUrl = URL.createObjectURL(blob);
        setQrCardBlob(blob);
        setQrCardPreviewUrl(objUrl);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setGeneratingQrCard(false);
      });
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [showSuccessModal, createdEvent]);

  const formatPreviewDate = () => {
    if (!formData.date || !formData.time) return null;
    const date = new Date(`${formData.date}T${formData.time}`);
    return date.toLocaleString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  return (
    <div className={isMobileLayout ? 'min-h-0' : 'min-h-dvh pb-[calc(7rem+env(safe-area-inset-bottom))]'}>
      {isMobileLayout ? (
        <CreateEventMobile
          formData={formData}
          setFormData={setFormData}
          ticketTiers={ticketTiers}
          setTicketTiers={setTicketTiers}
          addTicketTier={addTicketTier}
          removeTicketTier={removeTicketTier}
          handleTicketTierChange={handleTicketTierChange}
          maxTiers={MAX_TICKET_TIERS}
          eventTypes={EVENT_TYPES}
          refundPolicies={REFUND_POLICIES}
          cities={CITIES}
          genres={MUSIC_GENRES}
          artists={artists}
          selectedDjs={selectedDjs}
          setSelectedDjs={setSelectedDjs}
          onFlyerSelect={handleImageFileSelect}
          onFlyerExtract={handleFlyerExtractSelect}
          onFlyerRemove={() => {
            setFormData(prev => ({ ...prev, image: '' }));
            setImageFile(null);
          }}
          isUploadingImage={isUploadingImage}
          isExtracting={isExtracting}
          galleryPreviews={galleryPreviews}
          onGallerySelect={handleGallerySelect}
          onGalleryRemove={removeGalleryImage}
          wechatQrPreview={wechatQrPreview}
          alipayQrPreview={alipayQrPreview}
          onQrSelect={handleQrFileSelect}
          onQrRemove={(type) => {
            if (type === 'wechat') {
              setWechatQrFile(null);
              setWechatQrPreview('');
            } else {
              setAlipayQrFile(null);
              setAlipayQrPreview('');
            }
          }}
          paymentInstructions={paymentInstructions}
          setPaymentInstructions={setPaymentInstructions}
          onSubmit={handleSubmit}
          onCancel={() => navigate('/dashboard/business/events')}
          isSubmitting={isSubmitting}
          hasBusinessProfile={!!businessProfile}
          t={(key, fallback) => (fallback === undefined ? t(key) : t(key, fallback))}
        />
      ) : (
      <>
      {/* Header */}
      <div className="hidden md:block sticky top-20 z-30 bg-white/95 dark:bg-[#020b00]/90 backdrop-blur-md border-b border-black/8 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate('/dashboard/business/events')}
                className="p-2 hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition-colors"
              >
                <ChevronLeft className="w-6 h-6 text-[#020b00] dark:text-white" />
              </button>
              <div>
                <h1 className="text-xl font-bold text-[#020b00] dark:text-white">
                  {formData.title || t('organizer.createEvent.newEvent')}
                </h1>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {formData.city ? `${formData.city} • ` : ''}
                  {formData.date || t('organizer.createEvent.draft')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate('/dashboard/business/events')}
                disabled={isSubmitting}
                className="px-4 py-2 text-gray-500 hover:text-[#020b00] dark:text-gray-400 dark:hover:text-white transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handleSubmit('draft')}
                disabled={isSubmitting || !businessProfile}
                className="px-5 py-2 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white rounded-lg hover:bg-black/10 dark:hover:bg-white/10 transition-colors disabled:opacity-50 font-medium"
              >
                Save Draft
              </button>
              <button
                onClick={() => handleSubmit('approved')}
                disabled={isSubmitting || !businessProfile}
                className="px-6 py-2 bg-[#020b00] dark:bg-[#d3da0c] text-[#d3da0c] dark:text-black rounded-lg hover:bg-black dark:hover:bg-[#bbc10b] transition-colors disabled:opacity-50 font-semibold shadow-xs"
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t('organizer.createEvent.publishing')}
                  </span>
                ) : (
                  t('organizer.createEvent.publish')
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8">
        {/* AI Banner */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-5 sm:mb-8 p-4 bg-[#d3da0c]/5 border border-[#d3da0c]/20 rounded-xl flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-full bg-[#d3da0c]/20 flex items-center justify-center flex-shrink-0">
            <Upload className="w-5 h-5 text-[#d3da0c]" />
          </div>
          <div>
            <h3 className="text-[#020b00] dark:text-white font-medium">{t('organizer.createEvent.createEventFaster')}</h3>
            <p className="text-gray-600 dark:text-gray-400 text-sm">{t('organizer.createEvent.createEventFasterDesc')}</p>
          </div>
        </motion.div>

        <div className="grid min-w-0 lg:grid-cols-3 gap-4 sm:gap-8">
          {/* Left Column - Main Content */}
          <div className="min-w-0 lg:col-span-2 space-y-4 sm:space-y-6">
            {/* Flyer Upload */}
            <SectionCard>
              <SectionTitle icon={ImageIcon} title={t('organizer.createEvent.eventFlyer')} />
              <div className="relative">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileSelect}
                  disabled={isUploadingImage}
                  className="hidden"
                  id="flyer-upload"
                />
                {!formData.image ? (
                  <label
                    htmlFor="flyer-upload"
                    className="flex flex-col items-center justify-center gap-4 p-12 border-2 border-dashed border-black/20 dark:border-white/20 rounded-xl text-gray-500 dark:text-gray-400 hover:border-[#d3da0c] hover:text-[#d3da0c] cursor-pointer transition-colors"
                  >
                    {isUploadingImage ? (
                      <Loader2 className="w-10 h-10 animate-spin" />
                    ) : (
                      <Upload className="w-10 h-10" />
                    )}
                    <div className="text-center">
                      <p className="text-[#020b00] dark:text-white font-medium mb-1">
                        {isUploadingImage ? t('organizer.createEvent.uploading', 'Uploading...') : t('organizer.createEvent.uploadFlyerHint', 'Drop your event flyer here or browse')}
                      </p>
                      <p className="text-sm text-gray-500">{t('organizer.createEvent.imageSizeHint', 'JPEG or PNG, max 5MB')}</p>
                    </div>
                  </label>
                ) : (
                  <div className="relative rounded-xl overflow-hidden border border-black/10 dark:border-white/10">
                    <img
                      src={formData.image}
                      alt={t('organizer.createEvent.flyerAlt', 'Event flyer preview')}
                      className="w-full aspect-video object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setFormData(prev => ({ ...prev, image: '' }));
                        setImageFile(null);
                      }}
                      className="absolute top-4 right-4 px-4 py-2 bg-black/70 text-white text-sm rounded-lg hover:bg-black/90 transition-colors"
                    >
                      {t('organizer.createEvent.changePhoto', 'Change Photo')}
                    </button>
                  </div>
                )}
              </div>
              {/* Autofill from flyer */}
              <div className="mt-4">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFlyerExtractSelect}
                  disabled={isExtracting}
                  className="hidden"
                  id="flyer-extract"
                />
                <label
                  htmlFor="flyer-extract"
                  className="flex items-center justify-center gap-2 w-full p-3.5 rounded-xl bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black font-bold text-sm hover:opacity-90 transition-all cursor-pointer"
                >
                  {isExtracting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isExtracting
                    ? (t('organizer.createEvent.extracting') || 'Reading flyer...')
                    : (t('organizer.createEvent.autoFillFromFlyer') || 'Autofill from Flyer')}
                </label>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 text-center">
                  {t('organizer.createEvent.autoFillHint') || 'Upload an event poster to pre-fill title, date, venue, and ticket details.'}
                </p>
              </div>
            </SectionCard>

            {/* General Info */}
            <SectionCard>
              <SectionTitle icon={Tag} title={t('organizer.createEvent.generalInfo')} />
              <div className="space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label required>{t('organizer.createEvent.eventNameEN', 'Event Name (EN)')}</Label>
                    <Input
                      type="text"
                      name="title"
                      value={formData.title}
                      onChange={handleChange}
                      placeholder={t('organizer.createEvent.titlePlaceholder', 'e.g., Neon Nights')}
                    />
                  </div>
                  <div>
                    <Label>{t('organizer.createEvent.eventNameZH', 'Event Name (ZH)')}</Label>
                    <Input
                      type="text"
                      name="titleCN"
                      value={formData.titleCN}
                      onChange={handleChange}
                      placeholder={t('organizer.createEvent.titleCNPlaceholder', '例如：霓虹之夜')}
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label>{t('organizer.createEvent.eventType')}</Label>
                    <Select name="eventType" value={formData.eventType} onChange={handleChange}>
                      <option value="" className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">{t('organizer.createEvent.selectType')}</option>
                      {EVENT_TYPES.map(type => (
                        <option key={type} value={type} className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">{type}</option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label>{t('organizer.createEvent.refundPolicy')}</Label>
                    <Select name="refundPolicy" value={formData.refundPolicy} onChange={handleChange}>
                      {REFUND_POLICIES.map(policy => (
                        <option key={policy} value={policy} className="bg-white dark:bg-[#0D160D] text-[#020b00] dark:text-white">{policy}</option>
                      ))}
                    </Select>
                  </div>
                  <div className="flex items-start gap-3 pt-6">
                    <input
                      type="checkbox"
                      name="refundsAllowed"
                      checked={formData.refundsAllowed}
                      onChange={handleChange}
                      className="mt-1 w-5 h-5 rounded border-black/20 dark:border-white/20 bg-neutral-50 dark:bg-white/5 text-[#d3da0c] focus:ring-[#d3da0c]"
                    />
                    <div>
                      <p className="text-[#020b00] dark:text-white text-sm font-medium">{t('organizer.createEvent.allowRefunds', 'Allow cancellations & refunds')}</p>
                      <p className="text-gray-500 dark:text-gray-400 text-xs">{t('organizer.createEvent.allowRefundsDesc', 'Buyers can cancel their orders and request refunds')}</p>
                    </div>
                  </div>
                </div>

                <div>
                  <Label required>{t('organizer.createEvent.venueName', 'Venue Name')}</Label>
                  <div className="relative">
                    <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                    <Input
                      type="text"
                      name="venue"
                      value={formData.venue}
                      onChange={handleChange}
                      placeholder={t('organizer.createEvent.venuePlaceholder', 'e.g., Warehouse District')}
                      className="pl-12"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label>{t('organizer.createEvent.addressLabel', 'Address')}</Label>
                    <Input
                      type="text"
                      name="address"
                      value={formData.address}
                      onChange={handleChange}
                      placeholder={t('organizer.createEvent.addressPlaceholder', 'Street address')}
                    />
                  </div>
                  <div>
                    <Label required>{t('organizer.createEvent.cityLabel', 'City')}</Label>
                    <Select name="city" value={formData.city} onChange={handleChange}>
                      <option value="" disabled className="bg-white dark:bg-[#1a1a1a] text-gray-500">{t('organizer.createEvent.cityPlaceholder', 'Select a city')}</option>
                      {['Beijing', 'Shanghai', 'Guangzhou', 'Shenzhen', 'Chengdu', 'Hangzhou', 'Ningbo', 'Yiwu', 'Nanjing', 'Wuhan', "Xi'an", 'Chongqing', 'Suzhou', 'Tianjin', 'Qingdao', 'Dalian', 'Xiamen', 'Kunming', 'Changsha', 'Zhengzhou'].map(city => (
                        <option key={city} value={city} className="bg-white dark:bg-[#1a1a1a] text-[#020b00] dark:text-white">{city}</option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div>
                  <Label>{t('organizer.createEvent.tagsLabel')}</Label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTag())}
                      placeholder={t('organizer.createEvent.addTag')}
                      className="flex-1 px-4 py-3 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#d3da0c] focus:outline-none transition-colors"
                    />
                    <button
                      onClick={handleAddTag}
                      disabled={!newTag.trim()}
                      className="px-4 py-3 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors disabled:opacity-50"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {formData.tags.map(tag => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-3 py-1 bg-[#d3da0c]/20 text-[#d3da0c] text-sm rounded-full font-medium"
                      >
                        #{tag}
                        <button onClick={() => setFormData(prev => ({ ...prev, tags: prev.tags.filter(t => t !== tag) }))} className="hover:text-[#020b00] dark:hover:text-white transition-colors">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label required>{t('organizer.createEvent.startDate')}</Label>
                    <div className="relative">
                      <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                      <Input
                        type="date"
                        name="date"
                        value={formData.date}
                        onChange={handleChange}
                        min={new Date().toISOString().split('T')[0]}
                        className="pl-12"
                      />
                    </div>
                  </div>
                  <div>
                    <Label required>{t('organizer.createEvent.startTime')}</Label>
                    <div className="relative">
                      <Clock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                      <Input
                        type="time"
                        name="time"
                        value={formData.time}
                        onChange={handleChange}
                        className="pl-12"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label>{t('organizer.createEvent.endDate')}</Label>
                    <div className="relative">
                      <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                      <Input
                        type="date"
                        name="endDate"
                        value={formData.endDate}
                        onChange={handleChange}
                        min={formData.date || new Date().toISOString().split('T')[0]}
                        className="pl-12"
                      />
                    </div>
                  </div>
                  <div>
                    <Label>{t('organizer.createEvent.endTime')}</Label>
                    <div className="relative">
                      <Clock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                      <Input
                        type="time"
                        name="endTime"
                        value={formData.endTime}
                        onChange={handleChange}
                        className="pl-12"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <Label>{t('organizer.createEvent.descriptionLabel')}</Label>
                  <TextArea
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    rows={5}
                    placeholder={t('organizer.createEvent.descriptionPlaceholder')}
                  />
                </div>
              </div>
            </SectionCard>

            {/* Music / DJs */}
            <SectionCard>
              <SectionTitle icon={Music} title={t('organizer.createEvent.musicLineup')} />
              <div className="space-y-4">
                <div>
                  <Label>{t('organizer.createEvent.musicStyle', 'Music Style')}</Label>
                  <Input
                    type="search"
                    value={genreSearch}
                    onChange={(e) => setGenreSearch(e.target.value)}
                    placeholder={t('organizer.createEvent.searchStyles', 'Search styles')}
                    className="mb-3"
                    aria-label={t('organizer.createEvent.searchMusicStylesAria', 'Search music styles')}
                  />
                  <div className="flex flex-wrap gap-2">
                    {['Afrobeats', 'Amapiano', 'Techno', 'House', 'Hip Hop', 'R&B', 'Jazz', 'Reggae', 'Dancehall']
                      .filter(style => style.toLowerCase().includes(genreSearch.trim().toLowerCase()))
                      .map(style => (
                      <button
                        key={style}
                        type="button"
                        onClick={() => {
                          if (formData.tags.includes(style)) {
                            setFormData(prev => ({ ...prev, tags: prev.tags.filter(tag => tag !== style) }));
                          } else {
                            setFormData(prev => ({ ...prev, tags: [...prev.tags, style] }));
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                          formData.tags.includes(style)
                            ? 'bg-[#d3da0c] text-black font-medium'
                            : 'bg-black/5 dark:bg-white/5 text-gray-700 dark:text-gray-300 hover:bg-black/10 dark:hover:bg-white/10'
                        }`}
                      >
                        {style}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <Label>{t('organizer.createEvent.djLineupLabel', 'DJ Line-up')}</Label>
                  {artists.length === 0 ? (
                    <p className="text-gray-500 text-sm">{t('organizer.createEvent.noDjsYet', 'No DJs on the platform yet.')}</p>
                  ) : (
                    <>
                      <input
                        type="text"
                        value={djSearch}
                        onChange={(e) => setDjSearch(e.target.value)}
                        placeholder={t('organizer.createEvent.searchDjsPlaceholder', 'Search DJs...')}
                        className="w-full px-4 py-2 mb-2 bg-neutral-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white text-sm focus:border-[#d3da0c] focus:outline-none transition-colors placeholder-gray-400 dark:placeholder-gray-500"
                      />
                  <div className="flex flex-col gap-1 max-h-56 overflow-y-auto overscroll-contain pr-1">
                        {artists
                          .filter(a => {
                            const q = djSearch.trim().toLowerCase();
                            if (!q) return true;
                            return (a.stage_name || a.name || '').toLowerCase().includes(q);
                          })
                          .map(artist => {
                            const isSelected = selectedDjs.includes(artist.id);
                            return (
                              <button
                                key={artist.id}
                                type="button"
                                onClick={() =>
                                  setSelectedDjs(prev =>
                                    isSelected ? prev.filter(id => id !== artist.id) : [...prev, artist.id]
                                  )
                                }
                                className={`min-h-11 w-full px-3 py-2 rounded-lg text-sm flex items-center justify-between gap-2 text-left transition-colors ${
                                  isSelected
                                    ? 'bg-[#d3da0c] text-black font-medium'
                                    : 'bg-black/5 dark:bg-white/5 text-gray-700 dark:text-gray-300 hover:bg-black/10 dark:hover:bg-white/10'
                                }`}
                              >
                                <span>{artist.stage_name || artist.name}</span>
                                {isSelected && <Check className="w-4 h-4 shrink-0" />}
                              </button>
                            );
                          })}
                      </div>
                      <p className="text-gray-500 text-xs mt-1.5">
                        {selectedDjs.length > 0
                          ? (selectedDjs.length === 1
                            ? t('organizer.createEvent.djsSelectedSingle', '{{count}} DJ selected. Tap to add or remove.', { count: selectedDjs.length })
                            : t('organizer.createEvent.djsSelectedPlural', '{{count}} DJs selected. Tap to add or remove.', { count: selectedDjs.length }))
                          : t('organizer.createEvent.tapToSelectDjs', 'Tap to select DJs for the line-up.')}
                      </p>
                    </>
                  )}
                </div>
              </div>
            </SectionCard>

            {/* Photos / Gallery */}
            <SectionCard>
              <SectionTitle icon={ImageIcon} title={t('organizer.createEvent.photos', 'Photos & Cloud Album')} />
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 mb-4">
                {galleryPreviews.map((preview, index) => (
                  <div key={index} className="relative aspect-square rounded-lg overflow-hidden border border-black/10 dark:border-white/10">
                    <img src={preview} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeGalleryImage(index)}
                      className="absolute top-1 right-1 w-6 h-6 bg-black/60 rounded-full flex items-center justify-center text-white hover:bg-red-500 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                <label className="flex flex-col items-center justify-center aspect-square border-2 border-dashed border-black/20 dark:border-white/20 rounded-lg cursor-pointer hover:border-[#d3da0c] transition-colors">
                  <Plus className="w-6 h-6 text-gray-500" />
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleGallerySelect}
                    className="hidden"
                  />
                </label>
              </div>
              <div>
                <Label>{t('organizer.createEvent.cloudAlbumDesktopLabel', 'Cloud Photo Album Link (Google Drive, Baidu Netdisk, WeChat Album, iCloud, Dropbox)')}</Label>
                <Input
                  type="url"
                  name="photoAlbumUrl"
                  value={formData.photoAlbumUrl || ''}
                  onChange={handleChange}
                  placeholder={t('organizer.createEvent.cloudAlbumDesktopPlaceholder', 'https://drive.google.com/... or external cloud photo album link')}
                />
                <p className="text-gray-500 text-xs mt-1">
                  {t('organizer.createEvent.cloudAlbumDesktopHint', 'Connect an external cloud folder or photo album link so attendees can view and download event photos.')}
                </p>
              </div>
            </SectionCard>

            {/* Tickets */}
            <SectionCard>
              <SectionTitle icon={Ticket} title={t('organizer.createEvent.tickets')} />
              <div className="space-y-4">
                {ticketTiers.map((tier, index) => (
                  <div key={tier.id} className="p-4 bg-neutral-50/80 dark:bg-white/5 border border-black/8 dark:border-white/10 rounded-xl">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <Ticket className="w-4 h-4 text-[#d3da0c]" />
                        <span className="text-[#020b00] dark:text-white font-medium">{tier.name || `${t('organizer.createEvent.ticket')} ${index + 1}`}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => removeTicketTier(tier.id)}
                          disabled={ticketTiers.length <= 1}
                          className="p-2 text-gray-400 hover:text-red-500 transition-colors disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4 mb-4">
                      <Input
                        type="text"
                        value={tier.name}
                        onChange={(e) => handleTicketTierChange(tier.id, 'name', e.target.value)}
                        placeholder={t('organizer.createEvent.ticketCategory')}
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <div className="relative">
                          <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                          <Input
                            type="number"
                            value={tier.price}
                            onChange={(e) => handleTicketTierChange(tier.id, 'price', e.target.value)}
                            placeholder={t('organizer.createEvent.ticketPrice')}
                            className="pl-9"
                          />
                        </div>
                        <div className="relative">
                          <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                          <Input
                            type="number"
                            value={tier.quantity}
                            onChange={(e) => handleTicketTierChange(tier.id, 'quantity', e.target.value)}
                            placeholder={t('organizer.createEvent.qty')}
                            className="pl-9"
                          />
                        </div>
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-3 text-sm">
                      <div>
                        <span className="text-gray-500 text-xs block mb-1">{t('organizer.createEvent.saleStart')}</span>
                        <Input
                          type="date"
                          value={tier.saleStartDate}
                          onChange={(e) => handleTicketTierChange(tier.id, 'saleStartDate', e.target.value)}
                        />
                      </div>
                      <div>
                        <span className="text-gray-500 text-xs block mb-1">{t('organizer.createEvent.saleEnd')}</span>
                        <Input
                          type="date"
                          value={tier.saleEndDate}
                          onChange={(e) => handleTicketTierChange(tier.id, 'saleEndDate', e.target.value)}
                        />
                      </div>
                      <div>
                        <span className="text-gray-500 text-xs block mb-1">{t('organizer.createEvent.maxPerPerson')}</span>
                        <Input
                          type="number"
                          value={tier.maxPerPerson}
                          onChange={(e) => handleTicketTierChange(tier.id, 'maxPerPerson', e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                ))}
                <button
                  onClick={addTicketTier}
                  disabled={ticketTiers.length >= 4}
                  className="w-full py-3 border-2 border-dashed border-black/20 dark:border-white/20 rounded-xl text-gray-600 dark:text-gray-400 hover:border-[#d3da0c] hover:text-[#d3da0c] transition-colors disabled:opacity-50 flex items-center justify-center gap-2 font-medium"
                >
                  <Plus className="w-5 h-5" />
                  {t('organizer.createEvent.addTicketCategory')}
                </button>
              </div>
            </SectionCard>
          </div>

          {/* Right Column - Sidebar */}
          <div className="space-y-6">
            {/* Preview Card */}
            <SectionCard className="lg:sticky lg:top-24">
              <h3 className="text-[#020b00] dark:text-white font-semibold mb-4">{t('organizer.createEvent.eventPreview')}</h3>
              <div className="rounded-xl overflow-hidden border border-black/10 dark:border-white/10 bg-neutral-50 dark:bg-[#020b00]">
                {formData.image ? (
                  <img src={formData.image} alt="" className="w-full h-40 object-cover" />
                ) : (
                  <div className="w-full h-40 bg-black/5 dark:bg-white/5 flex items-center justify-center">
                    <ImageIcon className="w-10 h-10 text-black/20 dark:text-white/20" />
                  </div>
                )}
                <div className="p-4">
                  <h4 className="text-[#020b00] dark:text-white font-semibold mb-2 line-clamp-1">
                    {formData.title || t('organizer.createEvent.eventTitle')}
                  </h4>
                  {formatPreviewDate() && (
                    <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 text-sm mb-2">
                      <Calendar className="w-4 h-4 text-[#d3da0c]" />
                      {formatPreviewDate()}
                    </div>
                  )}
                  {(formData.venue || formData.city) && (
                    <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 text-sm mb-3">
                      <MapPin className="w-4 h-4 text-[#d3da0c]" />
                      {formData.venue}{formData.city ? `, ${formData.city}` : ''}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {formData.tags.slice(0, 3).map(tag => (
                      <span key={tag} className="px-2 py-1 bg-black/5 dark:bg-white/5 text-gray-600 dark:text-gray-400 text-xs rounded">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </SectionCard>

            {/* Capacity */}
            <SectionCard>
              <SectionTitle icon={Users} title={t('organizer.createEvent.capacityLabel')} />
              <div className="relative">
                <Users className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                <Input
                  type="number"
                  name="capacity"
                  value={formData.capacity}
                  onChange={handleChange}
                  placeholder="100"
                  min="1"
                  className="pl-12"
                />
              </div>
            </SectionCard>

            {/* Security & Verification */}
            <SectionCard>
              <SectionTitle icon={Shield} title={t('organizer.createEvent.securityVerification')} />
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  name="requireId"
                  checked={formData.requireId}
                  onChange={handleChange}
                  className="mt-1 w-5 h-5 rounded border-black/20 dark:border-white/20 bg-neutral-50 dark:bg-white/5 text-[#d3da0c] focus:ring-[#d3da0c]"
                />
                <div>
                  <p className="text-[#020b00] dark:text-white text-sm font-medium">{t('organizer.createEvent.requireIdDocument')}</p>
                  <p className="text-gray-500 dark:text-gray-400 text-xs">{t('organizer.createEvent.requireIdDescription')}</p>
                </div>
              </label>
              <label className="flex items-start gap-3 cursor-pointer mt-4">
                <input
                  type="checkbox"
                  name="showRemainingTickets"
                  checked={formData.showRemainingTickets}
                  onChange={handleChange}
                  className="mt-1 w-5 h-5 rounded border-black/20 dark:border-white/20 bg-neutral-50 dark:bg-white/5 text-[#d3da0c] focus:ring-[#d3da0c]"
                />
                <div>
                  <p className="text-[#020b00] dark:text-white text-sm font-medium">{t('organizer.createEvent.showTicketsRemaining')}</p>
                  <p className="text-gray-500 dark:text-gray-400 text-xs">{t('organizer.createEvent.showTicketsRemainingDescription')}</p>
                </div>
              </label>
            </SectionCard>

            {/* Payment Setup - PROMINENT */}
            <SectionCard className="border-[#233818]/25 dark:border-[#D4E600]/30 bg-[#d3da0c]/5">
              <div className="flex items-center gap-2 mb-4">
                <CreditCard className="w-5 h-5 text-[#d3da0c]" />
                <h3 className="text-[#020b00] dark:text-white font-semibold text-lg">{t('organizer.createEvent.paymentSetup')}</h3>
              </div>
              <p className="text-gray-600 dark:text-gray-400 text-sm mb-4">
                {t('organizer.createEvent.paymentSetupDescription')}
              </p>
              <div className="space-y-4">
                <div>
                  <Label>{t('organizer.createEvent.ticketPriceLabel')}</Label>
                  <div className="relative">
                    <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                    <Input
                      type="number"
                      name="ticketPrice"
                      value={formData.ticketPrice}
                      onChange={handleChange}
                      placeholder={t('organizer.createEvent.ticketPriceExamplePlaceholder', 'e.g. 150')}
                      min="0"
                      step="0.01"
                      className="pl-12"
                    />
                  </div>
                </div>

                {/* WeChat QR */}
                <div>
                  <Label>{t('organizer.createEvent.wechatQr')}</Label>
                  <div className="relative">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrFileSelect('wechat')}
                      className="hidden"
                      id="wechat-qr-upload"
                    />
                    <label
                      htmlFor="wechat-qr-upload"
                      className="flex items-center gap-3 p-4 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 border-dashed rounded-xl cursor-pointer hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                    >
                      {wechatQrPreview ? (
                        <img src={wechatQrPreview} alt="WeChat QR" className="w-16 h-16 object-contain rounded-lg" />
                      ) : (
                        <div className="w-16 h-16 bg-black/5 dark:bg-white/5 rounded-lg flex items-center justify-center">
                          <QrCode className="w-6 h-6 text-gray-500" />
                        </div>
                      )}
                      <div>
                        <p className="text-[#020b00] dark:text-white text-sm font-medium">
                          {wechatQrPreview ? t('organizer.createEvent.changeQr', 'Change QR') : t('organizer.createEvent.uploadQr', 'Upload QR')}
                        </p>
                        <p className="text-gray-500 text-xs">{t('organizer.createEvent.qrMaxSizeDesktopHint', 'PNG, JPG up to 2MB')}</p>
                      </div>
                    </label>
                  </div>
                </div>

                {/* Alipay QR */}
                <div>
                  <Label>{t('organizer.createEvent.alipayQr', 'Alipay QR')}</Label>
                  <div className="relative">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrFileSelect('alipay')}
                      className="hidden"
                      id="alipay-qr-upload"
                    />
                    <label
                      htmlFor="alipay-qr-upload"
                      className="flex items-center gap-3 p-4 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 border-dashed rounded-xl cursor-pointer hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                    >
                      {alipayQrPreview ? (
                        <img src={alipayQrPreview} alt={t('organizer.createEvent.alipayQr', 'Alipay QR')} className="w-16 h-16 object-contain rounded-lg" />
                      ) : (
                        <div className="w-16 h-16 bg-black/5 dark:bg-white/5 rounded-lg flex items-center justify-center">
                          <QrCode className="w-6 h-6 text-gray-500" />
                        </div>
                      )}
                      <div>
                        <p className="text-[#020b00] dark:text-white text-sm font-medium">
                          {alipayQrPreview ? t('organizer.createEvent.changeQr', 'Change QR') : t('organizer.createEvent.uploadQr', 'Upload QR')}
                        </p>
                        <p className="text-gray-500 text-xs">{t('organizer.createEvent.qrMaxSizeDesktopHint', 'PNG, JPG up to 2MB')}</p>
                      </div>
                    </label>
                  </div>
                </div>

                {/* Payment Instructions */}
                <div>
                  <Label>{t('organizer.createEvent.paymentInstructionsLabel')}</Label>
                  <TextArea
                    value={paymentInstructions}
                    onChange={(e) => setPaymentInstructions(e.target.value)}
                    placeholder={t('organizer.createEvent.paymentInstructionsPlaceholder') || 'e.g. Please include your name and event name in the transfer note'}
                    rows={3}
                  />
                </div>
              </div>
            </SectionCard>

            {/* Promoter & Referral Settings */}
            <SectionCard className="border-purple-500/20 bg-purple-500/5">
              <div className="flex items-center gap-2 mb-4">
                <Share2 className="w-5 h-5 text-purple-400" />
                <h3 className="text-[#020b00] dark:text-white font-semibold text-lg">{t('organizer.createEvent.promoterSettings') || 'Promoter & Referral'}</h3>
              </div>
              <p className="text-gray-600 dark:text-gray-400 text-sm mb-4">
                {t('organizer.createEvent.promoterSettingsDescription') || 'Enable promoters to sell tickets and earn commissions'}
              </p>
              <div className="space-y-4">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    name="promoterEnabled"
                    checked={formData.promoterEnabled}
                    onChange={handleChange}
                    className="mt-1 w-5 h-5 rounded border-black/20 dark:border-white/20 bg-neutral-50 dark:bg-white/5 text-purple-500 focus:ring-purple-500"
                  />
                  <div>
                    <p className="text-[#020b00] dark:text-white text-sm font-medium">{t('organizer.createEvent.enablePromoters') || 'Enable Promoter Program'}</p>
                    <p className="text-gray-500 dark:text-gray-400 text-xs">{t('organizer.createEvent.enablePromotersDescription') || 'Allow promoters to share your event and earn commissions'}</p>
                  </div>
                </label>

                {formData.promoterEnabled && (
                  <>
                    <div>
                      <Label>{t('organizer.createEvent.commissionRate') || 'Commission Rate (%)'}</Label>
                      <div className="relative">
                        <Percent className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                        <Input
                          type="number"
                          name="commissionRate"
                          value={formData.commissionRate}
                          onChange={handleChange}
                          placeholder="10"
                          min="0"
                          max="100"
                          step="0.1"
                          className="pl-12"
                        />
                      </div>
                      <p className="text-gray-500 text-xs mt-1">{t('organizer.createEvent.commissionRateHint', 'Percentage promoters earn per ticket sale')}</p>
                    </div>
                    <div>
                      <Label>{t('organizer.createEvent.discountPercent', 'Referral Discount (%)')}</Label>
                      <div className="relative">
                        <Percent className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                        <Input
                          type="number"
                          name="discountPercent"
                          value={formData.discountPercent}
                          onChange={handleChange}
                          placeholder="5"
                          min="0"
                          max="100"
                          step="0.1"
                          className="pl-12"
                        />
                      </div>
                      <p className="text-gray-500 text-xs mt-1">{t('organizer.createEvent.discountPercentHint', 'Discount buyers get when using a referral code')}</p>
                    </div>
                    <div>
                      <Label>{t('organizer.createEvent.maxDiscountAmount', 'Max Discount Amount')}</Label>
                      <div className="relative">
                        <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                        <Input
                          type="number"
                          name="maxDiscountAmount"
                          value={formData.maxDiscountAmount}
                          onChange={handleChange}
                          placeholder={t('organizer.createEvent.optionalCap', 'Optional cap')}
                          min="0"
                          step="0.01"
                          className="pl-12"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            </SectionCard>

            {!businessProfile && (
              <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
                <p className="text-red-400 text-sm">
                  {t('organizer.createEvent.businessProfileMissing')}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="md:hidden max-w-7xl mx-auto px-3 pt-4 pb-2 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => handleSubmit('draft')}
          disabled={isSubmitting || !businessProfile}
          className="min-h-12 px-4 bg-white dark:bg-white/5 border border-black/10 dark:border-white/10 text-[#020b00] dark:text-white rounded-xl font-semibold disabled:opacity-50"
        >
          {t('organizer.createEvent.saveDraft', 'Save Draft')}
        </button>
        <button
          type="button"
          onClick={() => handleSubmit('approved')}
          disabled={isSubmitting || !businessProfile}
          className="min-h-12 px-4 bg-[#d3da0c] text-[#020b00] rounded-xl font-semibold disabled:opacity-50"
        >
          {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : t('organizer.createEvent.publish')}
        </button>
      </div>
      </>
      )}

      {/* Success Modal (Works on both Mobile & Desktop via portal) */}
      {showSuccessModal && createdEvent && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 pt-[max(12px,env(safe-area-inset-top))] pb-[max(12px,env(safe-area-inset-bottom))] bg-black/80 dark:bg-[rgba(6,13,6,0.86)] backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/20 rounded-[24px] max-w-[420px] w-full max-h-[92dvh] overflow-y-auto p-5 shadow-2xl text-[#060D06] dark:text-white space-y-4"
          >
            <div className="text-center">
              <div className="w-12 h-12 bg-[#D4E600]/20 rounded-full flex items-center justify-center mx-auto mb-2.5">
                <Check className="w-6 h-6 text-[#233818] dark:text-[#D4E600]" />
              </div>
              <h2 className="text-xl font-bold mb-0.5">{t('organizer.createEvent.eventCreated', 'Event Published!')}</h2>
              <p className="text-[#4A554A] dark:text-[#9AA89A] text-xs">{t('organizer.createEvent.eventCreatedDesc', 'Share your branded 1080×1440 promotional QR card below.')}</p>
            </div>

            {/* Branded 3:4 Shareable QR Card Preview */}
            <div className="w-full aspect-[3/4] rounded-2xl overflow-hidden bg-[#060D06] border border-black/10 dark:border-[#D4E600]/25 flex items-center justify-center">
              {generatingQrCard ? (
                <div className="flex flex-col items-center gap-2 text-[#9AA89A] text-xs">
                  <Loader2 className="w-7 h-7 animate-spin text-[#D4E600]" />
                  <span>{t('organizer.createEvent.generatingCard', 'Generating 1080×1440 card...')}</span>
                </div>
              ) : qrCardPreviewUrl ? (
                <img
                  src={qrCardPreviewUrl}
                  alt={createdEvent.title || 'Event QR Card'}
                  className="w-full h-full object-contain select-none"
                />
              ) : null}
            </div>

            {/* Primary Download QR Card & Secondary Share Card */}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={generatingQrCard || downloadingQrCard}
                onClick={async () => {
                  if (downloadingQrCard) return;
                  setDownloadingQrCard(true);
                  try {
                    const blob = qrCardBlob || await renderEventShareQrCardPng(createdEvent);
                    const safeSlug = slugify(createdEvent.slug || createdEvent.title || String(createdEvent.id)) || String(createdEvent.id);
                    const outcome = await savePngBlobToDevice(blob, {
                      filename: `soundit-event-${safeSlug}-qr.png`,
                      title: createdEvent.title || 'Sound It Event',
                      fallbackUrl: getCanonicalEventUrl(createdEvent),
                    });
                    if (outcome === 'wechat') {
                      toast.info(t('organizer.createEvent.wechatLongPressCard', 'Long-press the card to save or forward'));
                    } else if (outcome === 'native') {
                      toast.success(t('organizer.createEvent.qrCardSavedPhotos', 'Event QR card saved to Photos'));
                    } else if (outcome === 'download' || outcome === 'share') {
                      toast.success(t('organizer.createEvent.qrCardDownloaded', 'Event QR card ready'));
                    }
                  } catch {
                    toast.error(t('organizer.createEvent.qrCardError', 'Failed to download QR card'));
                  } finally {
                    setDownloadingQrCard(false);
                  }
                }}
                className="flex-1 h-11 rounded-full bg-[#D4E600] text-[#060D06] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {downloadingQrCard ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>{t('organizer.createEvent.downloadQrCard', 'Download QR Card')}</span>
              </button>
              <button
                type="button"
                disabled={generatingQrCard}
                onClick={async () => {
                  const canonicalUrl = getCanonicalEventUrl(createdEvent);
                  const safeSlug = slugify(createdEvent.slug || createdEvent.title || String(createdEvent.id)) || String(createdEvent.id);
                  try {
                    const blob = qrCardBlob || await renderEventShareQrCardPng(createdEvent);
                    const file = new File([blob], `soundit-event-${safeSlug}-qr.png`, { type: 'image/png' });
                    if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }) && typeof navigator.share === 'function') {
                      await navigator.share({ files: [file], title: createdEvent.title || 'Sound It Event', text: canonicalUrl });
                      return;
                    }
                    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                      await navigator.share({ title: createdEvent.title || 'Sound It Event', url: canonicalUrl });
                      return;
                    }
                  } catch (err: any) {
                    if (err?.name === 'AbortError') return;
                  }
                  navigator.clipboard?.writeText(canonicalUrl);
                  toast.success(t('organizer.createEvent.linkCopied', 'Event link copied'));
                }}
                className="h-11 px-4 rounded-full bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/25 text-[#060D06] dark:text-white font-semibold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Share2 className="w-4 h-4" />
                <span>{t('organizer.createEvent.shareCard', 'Share Card')}</span>
              </button>
            </div>

            {/* Share Link */}
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={getCanonicalEventUrl(createdEvent)}
                className="flex-1 min-w-0 px-3 py-2.5 bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 rounded-xl text-[#060D06] dark:text-white text-base"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(getCanonicalEventUrl(createdEvent));
                  setLinkCopied(true);
                  toast.success(t('organizer.createEvent.linkCopied'));
                  setTimeout(() => setLinkCopied(false), 2000);
                }}
                className="px-3.5 py-2.5 bg-[#EBF0DC] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 rounded-xl text-[#233818] dark:text-[#D4E600] text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                {linkCopied ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
                {t('organizer.createEvent.copyLink')}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowSuccessModal(false);
                  setCreatedEvent(null);
                  setFormData({
                    title: '', titleCN: '', description: '', date: '', time: '', endDate: '', endTime: '',
                    venue: '', address: '', city: '', capacity: '', image: '', tags: [], eventType: '',
                    refundPolicy: 'Non-refundable', refundsAllowed: false, requireId: false, showRemainingTickets: true, ticketPrice: '',
                    promoterEnabled: false, commissionRate: '10', discountPercent: '5', maxDiscountAmount: '',
                  });
                  setTicketTiers([{ id: '1', name: 'General Admission', price: '', quantity: '', description: '', saleStartDate: '', saleEndDate: '', maxPerPerson: '10' }]);
                  setImageFile(null);
                  setGalleryFiles([]);
                  setGalleryPreviews([]);
                  setWechatQrFile(null);
                  setAlipayQrFile(null);
                  setWechatQrPreview('');
                  setAlipayQrPreview('');
                  setPaymentInstructions('');
                  setSelectedDjs([]);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="h-10 rounded-xl bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 text-[#060D06] dark:text-white text-xs font-semibold"
              >
                {t('organizer.createEvent.createAnotherEvent')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/dashboard/business/events')}
                className="h-10 rounded-xl bg-[#060D06] dark:bg-[#142014] text-[#D4E600] border border-[#060D06] dark:border-[#D4E600]/40 text-xs font-bold"
              >
                {t('organizer.createEvent.goToMyEvents')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/events/${createdEvent.id}`)}
              className="w-full py-2 text-[#4A554A] dark:text-[#9AA89A] text-xs font-medium hover:underline"
            >
              {t('organizer.createEvent.viewEvent')}
            </button>
          </motion.div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default CreateEvent;
