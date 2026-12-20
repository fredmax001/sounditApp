import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface EditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Record<string, string>) => Promise<void>;
  title: string;
  fields: EditField[];
  initialData: Record<string, unknown> | null | undefined;
  isLoading?: boolean;
}

export interface EditField {
  name: string;
  label: string;
  type: 'text' | 'email' | 'select' | 'textarea' | 'number';
  options?: { value: string; label: string }[];
  required?: boolean;
}

export const EditModal = ({
  isOpen,
  onClose,
  onSave,
  title,
  fields,
  initialData,
  isLoading = false,
}: EditModalProps) => {
  const { t } = useTranslation();
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const prevInitialDataRef = useRef(initialData);
  if (prevInitialDataRef.current !== initialData) {
    prevInitialDataRef.current = initialData;
    setFormData(
      initialData && typeof initialData === 'object'
        ? Object.fromEntries(
            Object.entries(initialData).map(([k, v]) => [k, String(v ?? '')])
          )
        : {}
    );
  }

  const handleChange = (name: string, value: string) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    fields.forEach((field) => {
      if (field.required && !formData[field.name]) {
        newErrors[field.name] = t('admin.editModal.fieldRequired', '{{field}} is required', { field: field.label });
      }
    });
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    await onSave(formData);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        />

        {/* Modal (Bottom Sheet on mobile, centered dialog on desktop) */}
        <motion.div
          initial={{ opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 36 }}
          className="relative w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-white dark:bg-[#0D160D] border-t sm:border border-black/10 dark:border-white/10 rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl"
        >
          {/* Mobile drag indicator */}
          <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
            <div className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 sm:py-4 border-b border-black/8 dark:border-white/10 shrink-0">
            <h3 className="text-base sm:text-lg font-bold text-[#020b00] dark:text-white truncate pr-2">{title}</h3>
            <button
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 rounded-xl transition-colors shrink-0"
            >
              <X className="w-5 h-5 text-gray-500 dark:text-gray-400" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 overflow-y-auto flex-1">
            {fields.map((field) => (
              <div key={field.name}>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {field.label}
                  {field.required && <span className="text-red-500 dark:text-red-400 ml-1">*</span>}
                </label>

                {field.type === 'select' ? (
                  <select
                    value={formData[field.name] || ''}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white focus:border-[#d3da0c] focus:outline-none"
                  >
                    <option value="" className="bg-white dark:bg-[#0D160D]">
                      {t('admin.editModal.selectField', 'Select {{field}}', { field: field.label })}
                    </option>
                    {field.options?.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-white dark:bg-[#0D160D]">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : field.type === 'textarea' ? (
                  <textarea
                    value={formData[field.name] || ''}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    rows={3}
                    className="w-full px-3 py-2 bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-500 focus:border-[#d3da0c] focus:outline-none resize-none"
                  />
                ) : (
                  <input
                    type={field.type}
                    value={formData[field.name] || ''}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-100 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-[#020b00] dark:text-white placeholder-gray-500 focus:border-[#d3da0c] focus:outline-none"
                  />
                )}

                {errors[field.name] && (
                  <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors[field.name]}</p>
                )}
              </div>
            ))}

            {/* Actions */}
            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2 border border-black/15 dark:border-white/20 text-[#020b00] dark:text-white rounded-lg hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors"
              >
                {t('admin.editModal.cancel', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="flex-1 px-4 py-2 bg-[#d3da0c] text-black font-medium rounded-lg hover:bg-[#bbc10b] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {t('admin.editModal.saveChanges', 'Save Changes')}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default EditModal;
