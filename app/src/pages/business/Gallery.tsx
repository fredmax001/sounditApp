import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Images,
  Upload,
  FolderUp,
  Cloud,
  ExternalLink,
  Download,
  Trash2,
  Calendar,
  Building2,
  Check,
  Loader2,
  X,
  ChevronLeft,
  ChevronRight,
  Eye,
  AlertCircle,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/authStore';
import { API_BASE_URL } from '@/config/api';
import { saveImageToDevice } from '@/lib/downloadImage';
import { slugify } from '@/lib/slug';

interface EventGallerySummary {
  id: number;
  title: string;
  slug?: string;
  start_date?: string;
  end_date?: string;
  city?: string;
  flyer_image?: string;
  status?: string;
  gallery_images: string[];
  photo_album_url?: string;
}

interface GallerySummaryResponse {
  general_gallery: string[];
  general_photo_album_url?: string;
  events: EventGallerySummary[];
}

export default function BusinessGallery() {
  const { t } = useTranslation();
  const { session, businessProfile } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [generalGallery, setGeneralGallery] = useState<string[]>([]);
  const [generalAlbumUrl, setGeneralAlbumUrl] = useState<string>('');
  const [events, setEvents] = useState<EventGallerySummary[]>([]);

  // Selected destination: 'general' or event ID (number)
  const [targetId, setTargetId] = useState<'general' | number>('general');

  // Drag & drop state
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // External cloud album editing
  const [albumInput, setAlbumInput] = useState('');
  const [isSavingAlbum, setIsSavingAlbum] = useState(false);

  // Fullscreen Preview Lightbox
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // Fetch summary
  const fetchSummary = useCallback(async () => {
    if (!session?.access_token) return;
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/business/gallery/summary`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) throw new Error(t('business.gallery.loadError', 'Failed to load gallery data'));
      const data: GallerySummaryResponse = await res.json();
      setGeneralGallery(data.general_gallery || []);
      setGeneralAlbumUrl(data.general_photo_album_url || '');
      setEvents(data.events || []);

      // Initialize albumInput based on current target
      if (targetId === 'general') {
        setAlbumInput(data.general_photo_album_url || '');
      } else {
        const evt = data.events.find(e => e.id === targetId);
        setAlbumInput(evt?.photo_album_url || '');
      }
    } catch (err) {
      console.error('Gallery summary fetch error:', err);
      toast.error(t('business.gallery.loadMediaError', 'Could not load gallery media'));
    } finally {
      setLoading(false);
    }
  }, [session?.access_token, targetId, t]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  // Update album input when target changes
  const handleSelectTarget = (newTarget: 'general' | number) => {
    setTargetId(newTarget);
    setPreviewIndex(null);
    if (newTarget === 'general') {
      setAlbumInput(generalAlbumUrl);
    } else {
      const evt = events.find(e => e.id === newTarget);
      setAlbumInput(evt?.photo_album_url || '');
    }
  };

  // Currently active photos list
  const currentPhotos = targetId === 'general'
    ? generalGallery
    : (events.find(e => e.id === targetId)?.gallery_images || []);

  const currentEvent = targetId !== 'general'
    ? events.find(e => e.id === targetId)
    : null;

  const currentTitle = targetId === 'general'
    ? (businessProfile?.business_name || t('business.gallery.generalTitleFallback', 'General Organizer & Brand Gallery'))
    : (currentEvent?.title || t('business.gallery.eventTitleFallback', 'Event Gallery'));

  // Save Cloud Photo Album URL
  const handleSaveAlbumUrl = async () => {
    if (!session?.access_token) return;
    try {
      setIsSavingAlbum(true);
      const cleanUrl = albumInput.trim();

      if (targetId === 'general') {
        const res = await fetch(`${API_BASE_URL}/business/gallery/general`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ photo_album_url: cleanUrl || null }),
        });
        if (!res.ok) throw new Error(t('business.gallery.saveCloudAlbumError', 'Failed to save cloud album link'));
        setGeneralAlbumUrl(cleanUrl);
        toast.success(t('business.gallery.saveGeneralAlbumSuccess', 'Cloud album link saved to general profile!'));
      } else {
        const res = await fetch(`${API_BASE_URL}/business/gallery/events/${targetId}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ photo_album_url: cleanUrl || null }),
        });
        if (!res.ok) throw new Error(t('business.gallery.saveEventAlbumError', 'Failed to save event cloud album link'));
        setEvents(prev => prev.map(e => e.id === targetId ? { ...e, photo_album_url: cleanUrl } : e));
        toast.success(t('business.gallery.saveEventAlbumSuccess', 'Cloud album link saved for "{{title}}"!', { title: currentEvent?.title || '' }));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('business.gallery.saveCloudAlbumError', 'Failed to save cloud album link'));
    } finally {
      setIsSavingAlbum(false);
    }
  };

  // Upload a batch of files
  const uploadFiles = async (files: File[]) => {
    if (!session?.access_token) {
      toast.error(t('business.gallery.notAuthenticated', 'Not authenticated'));
      return;
    }

    const validFiles = files.filter(f => {
      const isImg = f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|avif)$/i.test(f.name);
      if (!isImg) {
        console.warn(`Skipping non-image file: ${f.name}`);
        return false;
      }
      if (f.size > 20 * 1024 * 1024) {
        toast.error(t('business.gallery.fileSizeLimitError', '{{name}} exceeds 20MB limit', { name: f.name }));
        return false;
      }
      return true;
    });

    if (validFiles.length === 0) {
      toast.error(t('business.gallery.noValidImagesError', 'No valid image files found in selection'));
      return;
    }

    setIsUploading(true);
    setUploadProgress({ current: 0, total: validFiles.length });

    const uploadedUrls: string[] = [];

    try {
      for (let i = 0; i < validFiles.length; i++) {
        setUploadProgress({ current: i + 1, total: validFiles.length });
        const file = validFiles[i];
        const formData = new FormData();
        formData.append('file', file);

        const res = await fetch(`${API_BASE_URL}/media/upload`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: formData,
        });

        if (!res.ok) {
          throw new Error(t('business.gallery.uploadFileError', 'Failed to upload {{name}}', { name: file.name }));
        }
        const data = await res.json();
        if (data.url) uploadedUrls.push(data.url);
      }

      if (uploadedUrls.length > 0) {
        if (targetId === 'general') {
          const newGallery = [...generalGallery, ...uploadedUrls];
          const res = await fetch(`${API_BASE_URL}/business/gallery/general`, {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ gallery_images: newGallery }),
          });
          if (!res.ok) throw new Error(t('business.gallery.updateGeneralGalleryError', 'Failed to update general gallery'));
          setGeneralGallery(newGallery);
        } else {
          const currentEvt = events.find(e => e.id === targetId);
          const newGallery = [...(currentEvt?.gallery_images || []), ...uploadedUrls];
          const res = await fetch(`${API_BASE_URL}/business/gallery/events/${targetId}`, {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ gallery_images: newGallery }),
          });
          if (!res.ok) throw new Error(t('business.gallery.updateEventGalleryError', 'Failed to update event gallery'));
          setEvents(prev => prev.map(e => e.id === targetId ? { ...e, gallery_images: newGallery } : e));
        }

        toast.success(
          uploadedUrls.length === 1
            ? t('business.gallery.uploadSuccessSingle', 'Successfully uploaded {{count}} photo!', { count: uploadedUrls.length })
            : t('business.gallery.uploadSuccessPlural', 'Successfully uploaded {{count}} photos!', { count: uploadedUrls.length })
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('business.gallery.uploadImagesError', 'Error uploading images'));
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (folderInputRef.current) folderInputRef.current.value = '';
    }
  };

  // Remove photo from active gallery
  const handleRemovePhoto = async (indexToRemove: number) => {
    if (!session?.access_token) return;
    const updated = currentPhotos.filter((_, idx) => idx !== indexToRemove);

    try {
      if (targetId === 'general') {
        const res = await fetch(`${API_BASE_URL}/business/gallery/general`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ gallery_images: updated }),
        });
        if (!res.ok) throw new Error(t('business.gallery.deletePhotoError', 'Failed to delete photo'));
        setGeneralGallery(updated);
      } else {
        const res = await fetch(`${API_BASE_URL}/business/gallery/events/${targetId}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ gallery_images: updated }),
        });
        if (!res.ok) throw new Error(t('business.gallery.deletePhotoError', 'Failed to delete photo'));
        setEvents(prev => prev.map(e => e.id === targetId ? { ...e, gallery_images: updated } : e));
      }

      toast.success(t('business.gallery.photoRemoved', 'Photo removed'));
      if (previewIndex !== null && previewIndex >= updated.length) {
        setPreviewIndex(updated.length > 0 ? updated.length - 1 : null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('business.gallery.deletePhotoError', 'Failed to delete photo'));
    }
  };

  // Download all photos for current view
  const handleDownloadAll = async () => {
    if (currentPhotos.length === 0) return;
    toast.info(t('business.gallery.preparingSave', 'Preparing to save {{count}} photo(s)...', { count: currentPhotos.length }));
    for (let i = 0; i < currentPhotos.length; i++) {
      await saveImageToDevice(currentPhotos[i], `${slugify(currentTitle)}-photo-${i + 1}.jpg`);
    }
    toast.success(t('business.gallery.photosSavedSuccess', 'Photos saved to your device!'));
  };

  // Drag and Drop folder scanning helper
  const scanEntry = async (entry: any): Promise<File[]> => {
    if (entry.isFile) {
      return new Promise<File[]>((resolve) => {
        entry.file(
          (file: File) => {
            if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|avif)$/i.test(file.name)) {
              resolve([file]);
            } else {
              resolve([]);
            }
          },
          () => resolve([])
        );
      });
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      const readAllEntries = async (): Promise<any[]> => {
        const all: any[] = [];
        let batch: any[] = [];
        do {
          batch = await new Promise<any[]>((resolve) => {
            reader.readEntries((ents: any[]) => resolve(ents), () => resolve([]));
          });
          all.push(...batch);
        } while (batch.length > 0);
        return all;
      };

      const entries = await readAllEntries();
      const filesNested = await Promise.all(entries.map(e => scanEntry(e)));
      return filesNested.flat();
    }
    return [];
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const items = e.dataTransfer.items;
    const collectedFiles: File[] = [];

    if (items && items.length > 0) {
      const promises: Promise<File[]>[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (typeof item.webkitGetAsEntry === 'function') {
          const entry = item.webkitGetAsEntry();
          if (entry) {
            promises.push(scanEntry(entry));
          }
        } else if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) collectedFiles.push(file);
        }
      }
      const scanned = await Promise.all(promises);
      collectedFiles.push(...scanned.flat());
    } else if (e.dataTransfer.files) {
      collectedFiles.push(...Array.from(e.dataTransfer.files));
    }

    if (collectedFiles.length > 0) {
      uploadFiles(collectedFiles);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const totalAllPhotos = generalGallery.length + events.reduce((acc, evt) => acc + (evt.gallery_images?.length || 0), 0);

  return (
    <div className="w-full max-w-full lg:max-w-6xl min-w-0 overflow-x-hidden box-border mx-auto space-y-5 p-4 sm:p-6 lg:p-8 pb-[calc(env(safe-area-inset-bottom,0px)+104px)] lg:pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 w-full min-w-0">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl sm:text-2xl font-bold text-[#060D06] dark:text-white flex items-center gap-2.5 min-w-0">
            <Images className="w-6 h-6 text-[#233818] dark:text-[#D4E600] shrink-0" />
            <span className="min-w-0 break-words">{t('business.gallery.title', 'Photo Gallery & Cloud Media')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#4A554A] dark:text-[#9AA89A] mt-1 break-words min-w-0">
            {t('business.gallery.subtitle', 'Upload photos and connect cloud drives directly to your general organizer profile or specific events.')}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <span className="text-xs px-3 py-1.5 rounded-xl bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/20 text-[#060D06] dark:text-[#D4DDD4] font-medium">
            {t('business.gallery.totalMediaLabel', 'Total Media:')} <strong className="text-[#233818] dark:text-[#D4E600]">{totalAllPhotos}</strong> {t('business.gallery.photosUnit', 'photos')}
          </span>
        </div>
      </div>

      {/* Target Selector: General vs Specific Event */}
      <div className="w-full max-w-full min-w-0 box-border bg-white dark:bg-[#0D160D] rounded-2xl p-4 sm:p-5 border border-black/10 dark:border-[#D4E600]/[0.16] shadow-xs dark:shadow-none space-y-3 overflow-hidden">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <label className="text-xs font-bold uppercase tracking-wider text-[#233818] dark:text-[#9AA89A] truncate">
            {t('business.gallery.selectDestination', 'Select Destination to Manage')}
          </label>
          <span className="text-xs text-[#4A554A] dark:text-[#9AA89A] shrink-0">
            {targetId === 'general'
              ? t('business.gallery.managingGeneralProfile', 'Managing General Profile')
              : t('business.gallery.managingEventNumber', 'Managing Event #{{id}}', { id: targetId })}
          </span>
        </div>

        <div className="w-full max-w-full min-w-0 flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {/* General Profile Pill */}
          <button
            type="button"
            onClick={() => handleSelectTarget('general')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 shrink-0 ${
              targetId === 'general'
                ? 'bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] shadow-xs'
                : 'bg-[#F4F6F0] dark:bg-[#142014] text-[#060D06] dark:text-[#D4DDD4] border border-black/10 dark:border-[#D4E600]/[0.14]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t('business.gallery.generalProfileGallery', 'General Profile Gallery')}</span>
            <span className="text-[0.625rem] opacity-80">({generalGallery.length})</span>
          </button>

          {/* Event Pills */}
          {events.map((evt) => {
            const count = evt.gallery_images?.length || 0;
            const isSelected = targetId === evt.id;
            return (
              <button
                key={evt.id}
                type="button"
                onClick={() => handleSelectTarget(evt.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 shrink-0 ${
                  isSelected
                    ? 'bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] shadow-xs'
                    : 'bg-[#F4F6F0] dark:bg-[#142014] text-[#060D06] dark:text-[#D4DDD4] border border-black/10 dark:border-[#D4E600]/[0.14]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span className="max-w-[10rem] truncate">{evt.title}</span>
                <span className="text-[0.625rem] opacity-80">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Cloud Album & External Link Card */}
      <div className="w-full max-w-full min-w-0 box-border bg-white dark:bg-[#0D160D] rounded-2xl p-4 sm:p-6 border border-black/10 dark:border-[#D4E600]/[0.16] shadow-xs dark:shadow-none space-y-3 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Cloud className="w-5 h-5 text-[#233818] dark:text-[#D4E600] shrink-0" />
            <h3 className="text-sm sm:text-base font-bold text-[#060D06] dark:text-white break-words min-w-0">
              {t('business.gallery.connectCloudTitle', 'Connect Google Cloud / Drive / External Album')}
            </h3>
          </div>
          <span className="text-[0.6875rem] font-medium text-[#4A554A] dark:text-[#9AA89A] max-w-full truncate">
            {t('business.gallery.forLabel', 'For:')} <span className="text-[#060D06] dark:text-white font-semibold">{currentTitle}</span>
          </span>
        </div>

        <p className="text-xs text-[#4A554A] dark:text-[#9AA89A] break-words min-w-0">
          {t('business.gallery.connectCloudDesc', 'Paste your Google Cloud Storage bucket URL, Google Drive shared folder, or external album link for visitors to view and download full-resolution photos.')}
        </p>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1 w-full min-w-0">
          <input
            type="url"
            value={albumInput}
            onChange={(e) => setAlbumInput(e.target.value)}
            placeholder={t('business.gallery.cloudUrlPlaceholder', 'https://drive.google.com/drive/folders/...') || 'https://drive.google.com/drive/folders/...'}
            className="w-full flex-1 min-w-0 box-border bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/[0.16] rounded-xl px-3.5 py-2.5 text-[#060D06] dark:text-white placeholder:text-[#4A554A]/70 dark:placeholder:text-[#9AA89A]/70 text-[16px] focus:outline-none focus:border-[#060D06] dark:focus:border-[#D4E600]"
          />
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {albumInput && (
              <a
                href={albumInput.startsWith('http') ? albumInput : `https://${albumInput}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2.5 rounded-xl bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 text-xs font-semibold text-[#060D06] dark:text-[#D4DDD4] hover:opacity-90 flex items-center gap-1.5 transition-opacity"
                title={t('business.gallery.testOpeningLink', 'Test opening link')}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t('business.gallery.testLink', 'Test Link')}</span>
              </a>
            )}
            <button
              type="button"
              onClick={handleSaveAlbumUrl}
              disabled={isSavingAlbum}
              className="px-4 py-2.5 rounded-xl bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] text-xs font-bold shadow-xs active:scale-95 transition-transform disabled:opacity-50 flex items-center gap-1.5"
            >
              {isSavingAlbum ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>{t('business.gallery.saveLink', 'Save Link')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Drag & Drop / Tap Upload Zone */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`w-full max-w-full box-border rounded-[18px] border-[1.5px] border-dashed p-6 sm:p-8 flex flex-col items-center justify-center text-center transition-all ${
          isDragging
            ? 'border-[#D4E600] bg-[#D4E600]/10'
            : 'border-[#233818]/45 dark:border-[#D4E600]/55 bg-white dark:bg-[#0D160D]'
        }`}
      >
        <div className="w-full max-w-md mx-auto flex flex-col items-center justify-center min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#EBF0DC] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/25 flex items-center justify-center text-[#233818] dark:text-[#D4E600] mb-3 shrink-0">
            <Upload className="w-6 h-6" />
          </div>

          <h3 className="text-base font-bold text-[#060D06] dark:text-white break-words">
            <span className="lg:hidden">{t('business.gallery.tapToUploadPhotos', 'Tap to Upload Photos')}</span>
            <span className="hidden lg:inline">{t('business.gallery.dropMultiplePhotos', 'Drop multiple photos here')}</span>
          </h3>
          <p className="text-xs text-[#4A554A] dark:text-[#9AA89A] mt-1 mb-4 break-words">
            {t('business.gallery.uploadFormatsLimit', 'JPG, PNG or WebP • {{count}} / 24 used', { count: currentPhotos.length })}
          </p>

          {/* Hidden Inputs */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              if (e.target.files) uploadFiles(Array.from(e.target.files));
            }}
            className="hidden"
          />
          <input
            ref={folderInputRef}
            type="file"
            accept="image/*"
            multiple
            // @ts-expect-error webkitdirectory is standard for folder picker in modern browsers
            webkitdirectory=""
            directory=""
            onChange={(e) => {
              if (e.target.files) uploadFiles(Array.from(e.target.files));
            }}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] text-xs font-bold shadow-xs active:scale-95 transition-transform disabled:opacity-50"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{t('business.gallery.selectPhotosBtn', 'Select Photos')}</span>
            </button>

            <button
              type="button"
              disabled={isUploading}
              onClick={() => folderInputRef.current?.click()}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F4F6F0] dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 text-[#060D06] dark:text-white text-xs font-bold active:scale-95 transition-all disabled:opacity-50"
            >
              <FolderUp className="w-4 h-4 text-[#233818] dark:text-[#D4E600] shrink-0" />
              <span>{t('business.gallery.uploadFolder', 'Upload Folder')}</span>
            </button>
          </div>

          {/* Real-time upload progress */}
          {uploadProgress && (
            <div className="w-full mt-5 p-3 rounded-xl bg-[#EBF0DC] dark:bg-[#142014] border border-[#233818]/25 dark:border-[#D4E600]/30 text-xs text-[#060D06] dark:text-white text-left">
              <div className="flex items-center justify-between font-semibold mb-1">
                <span>{t('business.gallery.uploadingProgress', 'Uploading photo {{current}} of {{total}}...', { current: uploadProgress.current, total: uploadProgress.total })}</span>
                <span>{Math.round((uploadProgress.current / uploadProgress.total) * 100)}%</span>
              </div>
              <div className="w-full h-1.5 bg-black/10 dark:bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#060D06] dark:bg-[#D4E600] transition-all duration-200"
                  style={{ width: `${(uploadProgress.current / uploadProgress.total) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Photos Grid Header */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <h2 className="text-base sm:text-lg font-bold text-[#060D06] dark:text-white flex items-center gap-2 min-w-0 flex-wrap">
            <span className="truncate">{t('business.gallery.sectionPhotosHeading', '{{title}} Photos', { title: currentTitle })}</span>
            <span className="text-xs text-[#4A554A] dark:text-[#9AA89A] font-normal shrink-0">
              ({currentPhotos.length === 1
                ? t('business.gallery.photoCountSingle', '{{count}} photo', { count: currentPhotos.length })
                : t('business.gallery.photoCountPlural', '{{count}} photos', { count: currentPhotos.length })})
            </span>
          </h2>
        </div>

        {currentPhotos.length > 0 && (
          <button
            type="button"
            onClick={handleDownloadAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#142014] border border-black/10 dark:border-[#D4E600]/20 text-xs font-semibold text-[#060D06] dark:text-[#D4DDD4] shrink-0"
            title={t('business.gallery.downloadAllTooltip', 'Download all photos in current view')}
          >
            <Download className="w-3.5 h-3.5 text-[#233818] dark:text-[#D4E600]" />
            <span>{t('business.gallery.downloadAll', 'Download All')}</span>
          </button>
        )}
      </div>

      {/* Photos Grid */}
      {currentPhotos.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 w-full min-w-0">
          {currentPhotos.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="group relative aspect-square rounded-2xl overflow-hidden bg-white dark:bg-[#0D160D] border border-black/10 dark:border-[#D4E600]/[0.14] shadow-xs"
            >
              <img
                src={url}
                alt={t('business.gallery.photoAlt', 'Photo {{number}}', { number: idx + 1 })}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                loading="lazy"
              />

              {/* Hover overlay with action buttons */}
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewIndex(idx)}
                  className="w-8 h-8 rounded-lg bg-black/70 hover:bg-black/90 text-white flex items-center justify-center transition-colors shadow-sm"
                  title={t('business.gallery.viewFullImage', 'View full image')}
                >
                  <Eye className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    toast.info(t('business.gallery.savingPhotoToDevice', 'Saving photo to device...'));
                    const ok = await saveImageToDevice(url, `${slugify(currentTitle)}-photo-${idx + 1}.jpg`);
                    if (ok) toast.success(t('business.gallery.photoSavedToDevice', 'Photo saved to device'));
                  }}
                  className="w-8 h-8 rounded-lg bg-black/70 hover:bg-black/90 text-white hover:text-[#d3da0c] flex items-center justify-center transition-colors shadow-sm"
                  title={t('business.gallery.saveToDevice', 'Save to device')}
                >
                  <Download className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => handleRemovePhoto(idx)}
                  className="w-8 h-8 rounded-lg bg-red-600/80 hover:bg-red-600 text-white flex items-center justify-center transition-colors shadow-sm"
                  title={t('business.gallery.deletePhoto', 'Delete photo')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-xs text-[0.625rem] text-white font-medium">
                #{idx + 1}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-10 text-center rounded-2xl border border-dashed border-black/15 dark:border-[#D4E600]/25 bg-white dark:bg-[#0D160D]">
          <Images className="w-10 h-10 text-gray-400 mx-auto mb-2" />
          <h4 className="text-sm font-bold text-[#020b00] dark:text-white">{t('business.gallery.emptyTitle', 'No photos uploaded for this section yet')}</h4>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-4">
            {t('business.gallery.emptyDesc', 'Use the drag and drop area above or click "Choose Multiple Photos" / "Upload Folder" to populate this gallery.')}
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#020b00] text-[#d3da0c] dark:bg-[#d3da0c] dark:text-black text-xs font-bold shadow-xs active:scale-95 transition-transform"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('business.gallery.addPhotosNow', 'Add Photos Now')}</span>
          </button>
        </div>
      )}

      {/* Lightbox Modal */}
      {previewIndex !== null && currentPhotos[previewIndex] && (() => {
        const url = currentPhotos[previewIndex];
        const hasPrev = previewIndex > 0;
        const hasNext = previewIndex < currentPhotos.length - 1;
        return (
          <div
            onClick={() => setPreviewIndex(null)}
            className="fixed inset-0 bg-[#060D06]/95 backdrop-blur-md flex flex-col justify-between z-[130] px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] select-none"
          >
            {/* Top Bar */}
            <div
              className="flex items-center justify-between gap-3 text-white max-w-5xl w-full mx-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-w-0">
                <p className="text-sm font-bold truncate text-white">{currentTitle}</p>
                <p className="text-xs text-gray-400">
                  {t('business.gallery.photoOfTotal', 'Photo {{current}} of {{total}}', { current: previewIndex + 1, total: currentPhotos.length })}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    toast.info(t('business.gallery.savingPhotoToDevice', 'Saving photo to device...'));
                    const ok = await saveImageToDevice(url, `${slugify(currentTitle)}-photo-${previewIndex + 1}.jpg`);
                    if (ok) toast.success(t('business.gallery.photoSavedToDevice', 'Photo saved to device'));
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#d3da0c] text-black text-xs font-bold shadow-xs hover:opacity-90 active:scale-95 transition-transform"
                >
                  <Download className="w-4 h-4" />
                  <span>{t('business.gallery.saveToDevice', 'Save to Device')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRemovePhoto(previewIndex)}
                  className="p-2 text-white/80 hover:text-red-400 bg-white/10 hover:bg-white/20 rounded-full transition-colors"
                  title={t('business.gallery.deletePhoto', 'Delete photo')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewIndex(null)}
                  className="p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors ml-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Main Image */}
            <div
              className="relative flex-1 flex items-center justify-center my-2 max-w-5xl w-full mx-auto overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {hasPrev && (
                <button
                  type="button"
                  onClick={() => setPreviewIndex(previewIndex - 1)}
                  className="absolute left-2 z-10 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center backdrop-blur-xs transition-colors"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}

              <img
                src={url}
                alt={t('business.gallery.previewAlt', 'Preview')}
                className="max-w-full max-h-[78dvh] rounded-2xl object-contain shadow-2xl"
              />

              {hasNext && (
                <button
                  type="button"
                  onClick={() => setPreviewIndex(previewIndex + 1)}
                  className="absolute right-2 z-10 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center backdrop-blur-xs transition-colors"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              )}
            </div>

            {/* Footer */}
            <div
              className="flex items-center justify-center text-xs text-gray-400 max-w-5xl w-full mx-auto pb-1"
              onClick={(e) => e.stopPropagation()}
            >
              <span>{t('business.gallery.mediaManagerFooter', 'Sound It Media Manager')}</span>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
