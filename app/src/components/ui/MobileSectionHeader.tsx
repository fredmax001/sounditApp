/**
 * MobileSectionHeader - Consistent section header with label, title, and "See all" link
 */
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface MobileSectionHeaderProps {
  label?: string;
  title: string;
  seeAllPath?: string;
  seeAllLabel?: string;
  accentColor?: string;
}

const MobileSectionHeader = ({
  label,
  title,
  seeAllPath,
  seeAllLabel,
}: MobileSectionHeaderProps) => {
  const { t } = useTranslation();
  const resolvedSeeAll = seeAllLabel || t('discovery.seeAll', 'See all');
  return (
    <div className="flex items-end justify-between mb-3 px-4">
      <div>
        {label && (
          <span
            className="block text-[0.625rem] font-bold uppercase tracking-widest mb-0.5 text-[#233818] dark:text-[#D4E600]"
          >
            {label}
          </span>
        )}
        <h2 className="text-[1.0625rem] font-bold text-[#060D06] dark:text-white leading-tight">{title}</h2>
      </div>
      {seeAllPath && (
        <Link
          to={seeAllPath}
          className="flex items-center gap-0.5 text-sm font-semibold text-[#233818] dark:text-[#D4E600]"
        >
          {resolvedSeeAll}
          <ChevronRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
};

export default MobileSectionHeader;
