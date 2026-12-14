/**
 * MobileFilterPills - Date + category quick-filter pills for mobile
 * Matches the Eventix "Today / Tomorrow / This week" style
 */
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export type DateFilter = 'all' | 'current' | 'upcoming' | 'past';

interface DatePill {
  id: DateFilter;
  labelKey: string;
  fallback: string;
}

interface MobileFilterPillsProps {
  activeDate: DateFilter;
  onDateChange: (filter: DateFilter) => void;
  activeCategory?: string;
  onCategoryChange?: (cat: string) => void;
  categories?: string[];
  showCategoryRow?: boolean;
}

const DATE_PILLS: DatePill[] = [
  { id: 'all', labelKey: 'events.all', fallback: 'All' },
  { id: 'current', labelKey: 'events.thisWeekend', fallback: 'This Weekend' },
  { id: 'upcoming', labelKey: 'events.upcoming', fallback: 'Upcoming' },
  { id: 'past', labelKey: 'events.past', fallback: 'Past' },
];

const DEFAULT_CATEGORIES = ['Music', 'Nightlife', 'Sports', 'Art', 'Food', 'Film', 'Business', 'Culture'];

const MobileFilterPills = ({
  activeDate,
  onDateChange,
  activeCategory = '',
  onCategoryChange,
  categories = DEFAULT_CATEGORIES,
  showCategoryRow = true,
}: MobileFilterPillsProps) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-2.5">
      {/* Date filter row */}
      <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar px-4 pb-0.5">
        {DATE_PILLS.map((pill) => {
          const isActive = activeDate === pill.id;
          return (
            <motion.button
              key={pill.id}
              whileTap={{ scale: 0.94 }}
              onClick={() => onDateChange(pill.id)}
              className={`flex-shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? 'bg-[#060D06] text-[#D4E600] dark:bg-[#D4E600] dark:text-[#060D06] font-bold shadow-sm dark:shadow-md dark:shadow-[#D4E600]/25'
                  : 'bg-white dark:bg-[#142014] text-[#060D06] dark:text-[#D4DDD4] border border-[rgba(6,13,6,0.10)] dark:border-[#D4E600]/[0.14] hover:bg-[#EBF0DC] dark:hover:bg-[#1A291A]'
              }`}
            >
              {t(pill.labelKey, pill.fallback)}
              {isActive && pill.id !== 'all' && (
                <span
                  className="w-3.5 h-3.5 rounded-full bg-black/20 flex items-center justify-center"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDateChange('all');
                  }}
                >
                  <X className="w-2 h-2" />
                </span>
              )}
            </motion.button>
          );
        })}
      </div>

      {/* Category filter row */}
      {showCategoryRow && onCategoryChange && (
        <div className="flex gap-2 overflow-x-auto hide-scrollbar px-4 pb-0.5">
          {categories.map((cat) => {
            const isActive = activeCategory === cat;
            return (
              <motion.button
                key={cat}
                whileTap={{ scale: 0.94 }}
                onClick={() => onCategoryChange(isActive ? '' : cat)}
                className={`flex-shrink-0 px-3 py-1.5 rounded-full text-[0.6875rem] font-medium transition-all ${
                  isActive
                    ? 'bg-[#FF2D8F]/15 text-[#FF2D8F] border border-[#FF2D8F]/40'
                    : 'bg-black/5 dark:bg-white/5 text-gray-600 dark:text-gray-400 border border-black/8 dark:border-white/8'
                }`}
              >
                {cat}
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MobileFilterPills;
