import MobilePageHeader from '@/components/MobilePageHeader';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Loader2, Package, MapPin, Phone, User, MessageSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import OrderStatusTracker from '@/components/OrderStatusTracker';
import { useAuthStore } from '@/store/authStore';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://sounditent.com/api/v1';

interface TrackOrder {
    id: number;
    status: string;
    customer_name: string;
    total_amount: number;
    currency: string;
    vendor_name?: string;
    items: Array<{
        id: number;
        product_id: number;
        product_name: string;
        product_price: number;
        quantity: number;
        subtotal: number;
    }>;
    created_at: string;
    updated_at?: string;
}

export default function OrderTracking() {
    const { t, i18n } = useTranslation();
    const { orderId } = useParams<{ orderId: string }>();
    const { session } = useAuthStore();
    const [order, setOrder] = useState<TrackOrder | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!orderId) return;
        const token = session?.access_token || localStorage.getItem('auth-token') || localStorage.getItem('token');
        const fetchOrder = async () => {
            setIsLoading(true);
            try {
                const res = await fetch(`${API_BASE_URL}/vendor-orders/${orderId}/track`, {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                });
                if (res.ok) {
                    const data = await res.json();
                    setOrder(data);
                } else if (res.status === 401 || res.status === 403) {
                    setError(t('user.orderTracking.signInRequired', 'Please sign in with the account that placed this order'));
                } else {
                    setError(t('user.orderTracking.notFound', 'Order not found'));
                }
            } catch {
                setError(t('user.orderTracking.loadFailed', 'Failed to load order'));
            } finally {
                setIsLoading(false);
            }
        };
        fetchOrder();
        // Poll every 10 seconds for updates
        const interval = setInterval(fetchOrder, 10000);
        return () => clearInterval(interval);
    }, [orderId, session?.access_token, t]);

    if (isLoading) {
        return (
            <div className="min-h-dvh pt-20 flex items-center justify-center bg-[#F4F6F0] dark:bg-[#060D06]">
                <Loader2 className="w-8 h-8 text-[#233818] dark:text-[#d3da0c] animate-spin" />
            </div>
        );
    }

    if (error || !order) {
        return (
            <div className="min-h-dvh pt-20 flex items-center justify-center bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white">
                <div className="text-center">
                    <Package className="w-12 h-12 text-gray-400 dark:text-gray-600 mx-auto mb-3" />
                    <p className="text-[#020b00] dark:text-white">{error || t('user.orderTracking.notFound', 'Order not found')}</p>
                    <Link to="/" className="text-[#233818] dark:text-[#d3da0c] text-sm mt-2 inline-block">{t('user.orderTracking.goHome', 'Go Home')}</Link>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-dvh pb-24 bg-[#F4F6F0] dark:bg-[#060D06] text-[#020b00] dark:text-white transition-colors">
            {/* Header */}
      <MobilePageHeader title={t('user.orderTracking.orderNumber', 'Order #{{id}}', { id: order.id })} />

            <div className="max-w-lg mx-auto px-4 pt-6">

                {/* Status Tracker */}
                <div className="bg-white dark:bg-[#111111] border border-black/8 dark:border-white/10 rounded-2xl p-5 mb-6 shadow-xs dark:shadow-none">
                    <OrderStatusTracker status={order.status} />
                </div>

                {/* Order Details */}
                <div className="bg-white dark:bg-[#111111] border border-black/8 dark:border-white/10 rounded-2xl p-5 mb-6 shadow-xs dark:shadow-none">
                    <h2 className="text-[#020b00] dark:text-white font-bold text-lg mb-3">{t('user.orderTracking.orderDetails', 'Order Details')}</h2>
                    <div className="space-y-3">
                        {order.items.map((item) => (
                            <div key={item.id} className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <span className="text-gray-600 dark:text-gray-400 text-sm font-medium">{item.quantity}x</span>
                                    <span className="text-[#020b00] dark:text-white text-sm font-semibold">{item.product_name}</span>
                                </div>
                                <span className="text-gray-700 dark:text-gray-300 text-sm font-medium">¥{item.subtotal.toFixed(2)}</span>
                            </div>
                        ))}
                        <div className="border-t border-black/8 dark:border-white/10 pt-3 flex items-center justify-between">
                            <span className="text-[#020b00] dark:text-white font-bold">{t('user.orderTracking.total', 'Total')}</span>
                            <span className="text-[#020b00] dark:text-[#d3da0c] font-bold text-lg">
                                ¥{order.total_amount.toFixed(2)}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Customer Info */}
                <div className="bg-white dark:bg-[#111111] border border-black/8 dark:border-white/10 rounded-2xl p-5 shadow-xs dark:shadow-none">
                    <h2 className="text-[#020b00] dark:text-white font-bold text-lg mb-3">{t('user.orderTracking.customer', 'Customer')}</h2>
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 text-sm">
                            <User className="w-4 h-4 text-[#020b00] dark:text-[#d3da0c]" />
                            <span className="text-[#020b00] dark:text-white font-medium">{order.customer_name}</span>
                        </div>
                    </div>
                    <p className="text-gray-500 text-xs mt-3">
                        {t('user.orderTracking.orderedOn', 'Ordered on {{date}}', { date: new Date(order.created_at).toLocaleString(i18n.language || undefined) })}
                    </p>
                </div>
            </div>
        </div>
    );
}
