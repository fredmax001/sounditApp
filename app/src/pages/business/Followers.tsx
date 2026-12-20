import { motion } from 'framer-motion';
import { Heart, Users, TrendingUp, Calendar, Loader2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

interface Follower {
  id: string;
  name: string;
  email: string;
  joinedDate: string;
  eventsAttended: number;
}

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

const Followers = () => {
  const { t } = useTranslation();
  const { session } = useAuthStore();
  const [followers, setFollowers] = useState<Follower[]>([]);
  const [loading, setLoading] = useState(true);

  const token = session?.access_token;

  useEffect(() => {
    if (token) {
      fetchFollowers();
    }
  }, [token]);

  const fetchFollowers = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/business/followers`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setFollowers(data || []);
      } else {
        const data = await res.json();
        toast.error(data.detail || t('business.followers.failedToLoadFollowers'));
        setFollowers([]);
      }
    } catch (err) {
      console.error('Failed to fetch followers', err);
      setFollowers([]);
    } finally {
      setLoading(false);
    }
  };

  const thisMonth = followers.filter(f => {
    if (!f.joinedDate) return false;
    const date = new Date(f.joinedDate);
    const now = new Date();
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  }).length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8 p-6 lg:p-10"
    >
      {/* Header */}
      <div>
        <h2 className="text-3xl font-bold text-[#020b00] dark:text-white mb-2">{t('business.followers.title')}</h2>
        <p className="text-gray-600 dark:text-gray-400">{t('business.followers.subtitle')}</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white dark:bg-[#0D160D] rounded-xl p-6 border border-black/10 dark:border-white/10 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-3 mb-2">
            <Heart className="w-5 h-5 text-[#FF2D8F]" />
            <span className="text-gray-600 dark:text-gray-400">{t('business.followers.totalFollowers')}</span>
          </div>
          <p className="text-3xl font-bold text-[#020b00] dark:text-white">{followers.length}</p>
        </div>
        <div className="bg-white dark:bg-[#0D160D] rounded-xl p-6 border border-black/10 dark:border-white/10 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-3 mb-2">
            <TrendingUp className="w-5 h-5 text-green-600 dark:text-green-400" />
            <span className="text-gray-600 dark:text-gray-400">{t('business.followers.newThisMonth')}</span>
          </div>
          <p className="text-3xl font-bold text-[#020b00] dark:text-white">{thisMonth}</p>
        </div>
        <div className="bg-white dark:bg-[#0D160D] rounded-xl p-6 border border-black/10 dark:border-white/10 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-3 mb-2">
            <Users className="w-5 h-5 text-[#233818] dark:text-[#d3da0c]" />
            <span className="text-gray-600 dark:text-gray-400">{t('business.followers.active')}</span>
          </div>
          <p className="text-3xl font-bold text-[#020b00] dark:text-white">{followers.length}</p>
        </div>
        <div className="bg-white dark:bg-[#0D160D] rounded-xl p-6 border border-black/10 dark:border-white/10 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-3 mb-2">
            <Calendar className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span className="text-gray-600 dark:text-gray-400">{t('business.followers.avgEvents')}</span>
          </div>
          <p className="text-3xl font-bold text-[#020b00] dark:text-white">-</p>
        </div>
      </div>

      {/* Followers List */}
      <div className="bg-white dark:bg-[#0D160D] rounded-xl border border-black/10 dark:border-white/10 shadow-sm dark:shadow-none overflow-hidden">
        <div className="p-6 border-b border-black/10 dark:border-white/10 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-[#020b00] dark:text-white">{t('business.followers.recentFollowers')}</h3>
        </div>
        {loading ? (
          <div className="p-12 text-center">
            <Loader2 className="w-8 h-8 text-[#233818] dark:text-[#d3da0c] animate-spin mx-auto mb-4" />
            <p className="text-gray-600 dark:text-gray-400">{t('business.followers.loadingFollowers')}</p>
          </div>
        ) : followers.length > 0 ? (
          <div className="divide-y divide-black/10 dark:divide-white/10">
            {followers.map((follower) => (
              <div key={follower.id} className="flex items-center justify-between p-6 hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-[#d3da0c] flex items-center justify-center text-black font-bold text-lg">
                    {follower.name ? follower.name.charAt(0).toUpperCase() : '?'}
                  </div>
                  <div>
                    <p className="text-[#020b00] dark:text-white font-medium">{follower.name || t('business.followers.anonymous')}</p>
                    <p className="text-gray-500 text-sm">{follower.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-8">
                  <div className="text-right">
                    <p className="text-gray-500 text-xs">{t('business.followers.joined')}</p>
                    <p className="text-[#020b00] dark:text-white text-sm">{follower.joinedDate}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-gray-500 text-xs">{t('business.followers.events')}</p>
                    <p className="text-[#020b00] dark:text-white text-sm font-medium">{follower.eventsAttended}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-12 text-center">
            <Heart className="w-16 h-16 text-gray-400 dark:text-gray-600 mx-auto mb-4" />
            <p className="text-gray-600 dark:text-gray-400 text-lg mb-2">{t('business.followers.noFollowers')}</p>
            <p className="text-gray-500 text-sm">{t('business.followers.noFollowersHint')}</p>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default Followers;
