import React from 'react';
import { useTranslation } from 'react-i18next';

interface BookingFormProps {
  artistId?: string;
  artistName?: string;
  onClose?: () => void;
}

const BookingForm: React.FC<BookingFormProps> = ({ artistId: _artistId, artistName: _artistName, onClose: _onClose }) => {
    const { t } = useTranslation();
    return (
        <div className="p-6 bg-white dark:bg-white/5 rounded-2xl border border-black/10 dark:border-white/10 shadow-sm dark:shadow-none">
            <h2 className="text-xl font-semibold text-[#020b00] dark:text-white mb-4">
              {t('bookings.bookYourSpot', 'Book Your Spot')}
            </h2>
            <form className="space-y-4">
                <div>
                    <label className="block text-gray-600 dark:text-gray-400 text-sm mb-2">
                      {t('common.fullName', 'Full Name')}
                    </label>
                    <input type="text" className="w-full px-4 py-2 bg-neutral-100 dark:bg-white/10 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white" />
                </div>
                <button type="submit" className="w-full py-3 bg-[#d3da0c] text-black font-bold rounded-xl">
                    {t('bookings.completeBooking', 'Complete Booking')}
                </button>
            </form>
        </div>
    );
};

export default BookingForm;
