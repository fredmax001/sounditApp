import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import VerificationBadge from '@/components/VerificationBadge';
import FollowButton from '@/components/social/FollowButton';
import { slugify } from '@/lib/slug';
interface DiscoveryResultCardProps {
  user: any;
  subtitle?: string;
  linkPath?: string;
}

const DiscoveryResultCard = ({ user, subtitle, linkPath }: DiscoveryResultCardProps) => {
  const isArtist = user.role === 'artist' || user.role === 'dj';
  const isVendor = user.role === 'vendor';
  const isBusiness = user.role === 'business' || user.role === 'organizer';

  const displayName = isArtist 
    ? (user.artist_profile?.stage_name || user.first_name || user.name)
    : isVendor 
      ? (user.vendor_profile?.business_name || user.first_name || user.name)
      : isBusiness 
        ? (user.business_profile?.business_name || user.first_name || user.name)
        : (user.first_name || user.name);

  const slug = user.slug || user.artist_profile?.slug || user.vendor_profile?.slug || user.business_profile?.slug || user.organizer_profile?.slug;
  const canonicalIdentifier = slug || slugify(displayName);

  // Route to the canonical URL for each entity type:
  const resolvedLink = linkPath || (
    isArtist
      ? `/artists/${canonicalIdentifier || user.artist_id || user.id}`
      : isVendor
        ? `/vendors/${canonicalIdentifier || user.vendor_id || user.id}`
        : `/profiles/${canonicalIdentifier || user.user_id || user.id}`
  );

  const followTargetUserId = user.user_id || (isArtist || isBusiness ? user.id : undefined);

  const initials = (displayName || 'S').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w: string) => w[0]?.toUpperCase() || '').join('') || 'S';

  return (
    <Link
      to={resolvedLink}
      className="flex items-center p-2.5 bg-white dark:bg-[#0D160D] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] rounded-xl hover:bg-[#EBF0DC]/50 dark:hover:bg-[#142014] transition-colors active:scale-[0.98] touch-feedback mb-2 shadow-xs dark:shadow-none"
    >
      <div className="w-12 h-12 rounded-full overflow-hidden shrink-0 mr-3 bg-[#EBF0DC] dark:bg-[#142014] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] flex items-center justify-center">
        {user.avatar_url ? (
          <img
            src={user.avatar_url}
            alt={displayName}
            className="w-full h-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        ) : (
          <span className="text-sm font-extrabold text-[#060D06] dark:text-[#D4E600]">{initials}</span>
        )}
      </div>

      <div className="flex flex-col flex-1 min-w-0 justify-center">
        <div className="flex items-center gap-1">
          <h4 className="text-sm font-bold text-[#060D06] dark:text-white truncate">{displayName}</h4>
          {user.is_verified && <VerificationBadge size="sm" />}
        </div>
        <p className="text-xs text-[#4A554A] dark:text-[#9AA89A] truncate capitalize">
          {subtitle || user.role}
        </p>
      </div>

      <div
        className="pl-2 flex items-center gap-2 shrink-0"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {followTargetUserId ? (
          <FollowButton
            targetUserId={followTargetUserId}
            targetUsername={displayName}
            entityKind={isArtist ? 'artist' : 'venue'}
            size="sm"
            variant="subtle"
          />
        ) : (
          <ChevronRight className="w-4 h-4 text-gray-400 dark:text-gray-500" />
        )}
      </div>
    </Link>
  );
};

export default DiscoveryResultCard;
