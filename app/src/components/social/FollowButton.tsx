import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserCheck, UserPlus, Plus, Clock, Loader2 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { API_BASE_URL } from '@/config/api';
import { toast } from 'sonner';
import { trackActivity } from '@/lib/activityTracker';

export type FollowRelationshipState = 'self' | 'following' | 'requested' | 'follow_back' | 'follow';

interface FollowButtonProps {
  targetUserId: number | string;
  targetUsername?: string;
  initialState?: FollowRelationshipState;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'primary' | 'subtle' | 'pill' | 'compact';
  entityKind?: 'artist' | 'venue';
  onFollowChange?: (newState: FollowRelationshipState, delta: number) => void;
  className?: string;
}

export const FollowButton: React.FC<FollowButtonProps> = ({
  targetUserId,
  targetUsername,
  initialState,
  size = 'md',
  variant = 'primary',
  entityKind,
  onFollowChange,
  className = ''
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, session, isAuthenticated } = useAuthStore();

  const currentUserId = profile?.id ? String(profile.id) : null;
  const isSelf = currentUserId && String(targetUserId) === currentUserId;

  const [relationship, setRelationship] = useState<FollowRelationshipState>(initialState || 'follow');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);

  // Fetch relationship if initialState not provided
  useEffect(() => {
    if (initialState) {
      setRelationship(initialState);
      return;
    }
    if (isSelf || !targetUserId) {
      setRelationship('self');
      return;
    }
    if (!isAuthenticated) {
      setRelationship('follow');
      return;
    }

    let isMounted = true;
    const fetchRelationship = async () => {
      try {
        const token = session?.access_token || localStorage.getItem('auth-token') || localStorage.getItem('token');
        if (!token) return;
        const res = await fetch(`${API_BASE_URL}/social/users/${targetUserId}/relationship`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && isMounted) {
          const data = await res.json();
          setRelationship(data.button_state || data.relationship || 'follow');
        }
      } catch {
        // Fallback default
      }
    };

    fetchRelationship();
    return () => {
      isMounted = false;
    };
  }, [targetUserId, initialState, session?.access_token, isSelf, isAuthenticated]);

  if (isSelf || relationship === 'self') {
    return null;
  }

  const handleToggleFollow = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    if (!isAuthenticated) {
      toast('Please sign in to follow users');
      navigate('/login', { state: { from: location.pathname } });
      return;
    }

    if (submitting) return;

    const previousState = relationship;
    let nextState: FollowRelationshipState = 'follow';
    let delta = 0;

    if (relationship === 'following' || relationship === 'requested') {
      nextState = previousState === 'follow_back' ? 'follow_back' : 'follow';
      delta = -1;
    } else {
      nextState = 'following';
      delta = 1;
    }

    // Optimistic UI update
    setRelationship(nextState);
    if (onFollowChange) onFollowChange(nextState, delta);
    setSubmitting(true);

    try {
      const token = session?.access_token || localStorage.getItem('auth-token') || localStorage.getItem('token');
      const isUnfollowing = previousState === 'following' || previousState === 'requested';
      const method = isUnfollowing ? 'DELETE' : 'POST';

      const res = await fetch(`${API_BASE_URL}/social/users/${targetUserId}/follow`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (res.ok) {
        const data = await res.json();
        const serverState: FollowRelationshipState =
          data.status === 'pending' || data.status === 'requested'
            ? 'requested'
            : isUnfollowing
            ? data.mutual_follows || data.is_followed_by
              ? 'follow_back'
              : 'follow'
            : 'following';
        setRelationship(serverState);
        if (isUnfollowing) {
          toast.success(targetUsername ? `Unfollowed @${targetUsername}` : 'Unfollowed');
        } else if (serverState === 'requested') {
          toast.success('Follow request sent');
        } else {
          toast.success(targetUsername ? `Following @${targetUsername}` : 'Following');
          trackActivity({
            action_type: entityKind === 'venue' ? 'follow_venue' : 'follow_artist',
            entity_type: entityKind || 'artist',
            entity_id: Number(targetUserId),
          });
        }
      } else {
        // Rollback
        setRelationship(previousState);
        if (onFollowChange) onFollowChange(previousState, -delta);
        const err = await res.json().catch(() => ({}));
        toast.error(err?.detail || err?.error?.message || 'Could not update follow state');
      }
    } catch {
      setRelationship(previousState);
      if (onFollowChange) onFollowChange(previousState, -delta);
      toast.error('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Button sizing classes
  const sizeClasses = {
    sm: 'px-2.5 py-1 text-[0.6875rem] gap-1',
    md: 'px-3.5 py-1.5 text-xs gap-1.5',
    lg: 'px-5 py-2.5 text-sm gap-2',
    compact: 'px-2 py-0.5 text-[0.625rem] gap-1'
  }[size];

  // Visual appearance based on relationship state
  const isFollowing = relationship === 'following';
  const isRequested = relationship === 'requested';
  const isFollowBack = relationship === 'follow_back';

  let appearanceClasses = '';
  if (isFollowing) {
    appearanceClasses = isHovered
      ? 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/25'
      : 'bg-[#EBF0DC] border-[#EBF0DC] text-[#233818] dark:bg-[#D4E600]/15 dark:border-[#D4E600]/40 dark:text-[#D4E600]';
  } else if (isRequested) {
    appearanceClasses = 'bg-[#EBF0DC]/60 dark:bg-[#142014] border-[rgba(6,13,6,0.12)] dark:border-white/15 text-[#4A554A] dark:text-[#9AA89A]';
  } else if (isFollowBack) {
    appearanceClasses = 'bg-[#060D06] border-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:border-[#D4E600] dark:text-[#060D06] hover:opacity-90 shadow-sm';
  } else {
    // Standard 'follow'
    appearanceClasses = variant === 'subtle' || variant === 'pill'
      ? 'bg-white dark:bg-[#142014] border-[rgba(6,13,6,0.18)] dark:border-[#D4E600]/[0.14] text-[#060D06] dark:text-white hover:bg-[#EBF0DC] dark:hover:bg-[#D4E600] dark:hover:text-[#060D06] dark:hover:border-[#D4E600]'
      : 'bg-[#060D06] border-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:border-[#D4E600] dark:text-[#060D06] hover:opacity-90 shadow-sm';
  }

  const roundedClasses = variant === 'pill' || variant === 'subtle' ? 'rounded-full' : 'rounded-xl';

  return (
    <button
      type="button"
      onClick={handleToggleFollow}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      disabled={submitting}
      className={`inline-flex items-center justify-center font-semibold border transition-all active:scale-95 disabled:opacity-50 select-none shrink-0 ${sizeClasses} ${appearanceClasses} ${roundedClasses} ${className}`}
      aria-label={isFollowing ? t('social.unfollow', 'Unfollow') : t('social.follow', 'Follow')}
    >
      {submitting ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : isFollowing ? (
        <>
          <UserCheck className="w-3.5 h-3.5" />
          <span>{isHovered ? t('social.unfollow', 'Unfollow') : t('social.following', 'Following')}</span>
        </>
      ) : isRequested ? (
        <>
          <Clock className="w-3.5 h-3.5 text-gray-400" />
          <span>{t('social.requested', 'Requested')}</span>
        </>
      ) : isFollowBack ? (
        <>
          <UserPlus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>{t('social.followBack', 'Follow Back')}</span>
        </>
      ) : (
        <>
          <Plus className="w-3.5 h-3.5 stroke-[2.25]" />
          <span>{t('social.follow', 'Follow')}</span>
        </>
      )}
    </button>
  );
};

export default FollowButton;
