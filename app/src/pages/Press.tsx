import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Newspaper, Mail, Download, Image as ImageIcon, FileText, Palette } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};

const Press = () => {
  const { t } = useTranslation();

  useEffect(() => {
    document.title = t('press.pageTitle', 'Press | Sound It');
    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) {
      metaDescription.setAttribute(
        'content',
        t('press.metaDescText', 'Learn about Sound It, our story, mission, vision, and media resources.')
      );
    }
  }, [t]);

  const brandAssets = [
    {
      title: t('press.assetBrandKit', 'Brand Kit'),
      description: t('press.assetBrandKitDesc', 'Logos, colors, and brand guidelines.'),
      icon: Palette,
      action: t('press.downloadBrandKit', 'Download Brand Kit'),
    },
    {
      title: t('press.assetImages', 'Press Images'),
      description: t('press.assetImagesDesc', 'High-resolution images for media use.'),
      icon: ImageIcon,
      action: t('press.downloadPressImages', 'Download Press Images'),
    },
    {
      title: t('press.assetFactSheet', 'Fact Sheet'),
      description: t('press.assetFactSheetDesc', 'Company overview and key facts.'),
      icon: FileText,
      action: t('press.downloadFactSheet', 'Download Fact Sheet'),
    },
  ];

  return (
    <div className="min-h-dvh w-full max-w-full min-w-0 overflow-x-clip bg-white dark:bg-[#000000] text-[#020b00] dark:text-white">
      {/* Hero Section */}
      <section className="relative py-20 md:py-32 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-[#d3da0c]/10 dark:from-[#d3da0c]/5 to-transparent" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(92vw,37.5rem)] h-[600px] bg-[#d3da0c]/15 dark:bg-[#d3da0c]/10 rounded-full blur-[150px] pointer-events-none" />
        
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-3xl mx-auto"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#d3da0c]/20 dark:bg-[#d3da0c]/10 border border-[#233818]/25 dark:border-[#d3da0c]/20 mb-6">
              <Newspaper className="w-4 h-4 text-[#233818] dark:text-[#d3da0c]" />
              <span className="text-sm text-[#233818] dark:text-[#d3da0c] font-medium">
                {t('press.pressRoom', 'Press Room')}
              </span>
            </div>
            
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-display font-bold text-[#020b00] dark:text-white mb-6">
              {t('press.heroHeading', 'Press &')}{' '}
              <span className="text-[#233818] dark:text-[#d3da0c]">{t('press.heroAccent', 'Media')}</span>
            </h1>
            
            <p className="text-lg md:text-xl text-gray-600 dark:text-gray-400 leading-relaxed">
              {t('press.heroDesc', 'Learn about Sound It, our story, and how we are connecting communities through events and entertainment.')}
            </p>
          </motion.div>
        </div>
      </section>

      {/* About + Story */}
      <section className="py-16 md:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <h2 className="text-2xl md:text-3xl font-display font-bold text-[#020b00] dark:text-white mb-4">
                {t('press.aboutTitle', 'About Sound It')}
              </h2>
              <p className="text-gray-600 dark:text-gray-400 leading-relaxed mb-6">
                {t('press.aboutBody', 'Sound It is a digital platform designed to connect people through events, entertainment, and community experiences. From local gatherings to large-scale productions, Sound It empowers organizers and venues to reach their audience effectively.')}
              </p>
              <h3 className="text-xl font-semibold text-[#020b00] dark:text-white mb-2">
                {t('press.storyTitle', 'Our Story')}
              </h3>
              <p className="text-gray-600 dark:text-gray-400 leading-relaxed">
                {t('press.storyBody', 'Founded in 2020, Sound It began as a vision to simplify event discovery and empower creators. After initial development in China, the platform expanded to serve communities globally, with a strong focus on emerging markets like Sierra Leone.')}
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
            >
              <Card className="glass h-full">
                <CardHeader>
                  <CardTitle className="text-xl text-[#020b00] dark:text-white">
                    {t('press.atAGlance', 'At a Glance')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between gap-4 py-2 border-b border-black/10 dark:border-white/5">
                    <span className="text-gray-600 dark:text-gray-400">{t('press.foundedKey', 'Founded')}</span>
                    <span className="text-[#020b00] dark:text-white font-medium text-right">2020</span>
                  </div>
                  <div className="flex justify-between gap-4 py-2 border-b border-black/10 dark:border-white/5">
                    <span className="text-gray-600 dark:text-gray-400">{t('press.founderKey', 'Founder')}</span>
                    <span className="text-[#020b00] dark:text-white font-medium text-right">Frederick Julian Max-Macauley (Fred Max)</span>
                  </div>
                  <div className="flex justify-between gap-4 py-2 border-b border-black/10 dark:border-white/5">
                    <span className="text-gray-600 dark:text-gray-400">{t('press.marketsKey', 'Focus Markets')}</span>
                    <span className="text-[#020b00] dark:text-white font-medium text-right">{t('press.marketsVal', 'China, Sierra Leone, Global')}</span>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <span className="text-gray-600 dark:text-gray-400">{t('press.missionKey', 'Mission')}</span>
                    <span className="text-[#020b00] dark:text-white font-medium text-right">{t('press.missionShort', 'Make events accessible & engaging')}</span>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Mission & Vision */}
      <section className="py-16 md:py-24 bg-black/[0.02] dark:bg-white/[0.02]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            className="grid grid-cols-1 md:grid-cols-2 gap-8"
          >
            <motion.div variants={itemVariants}>
              <Card className="glass h-full">
                <CardContent className="p-8">
                  <div className="w-12 h-12 rounded-xl bg-[#d3da0c]/15 dark:bg-[#d3da0c]/10 flex items-center justify-center mb-4">
                    <span className="text-xl font-bold text-[#233818] dark:text-[#d3da0c]">M</span>
                  </div>
                  <h3 className="text-xl font-semibold text-[#020b00] dark:text-white mb-2">
                    {t('press.missionTitle', 'Mission')}
                  </h3>
                  <p className="text-gray-600 dark:text-gray-400 leading-relaxed">
                    {t('press.missionText', 'To empower communities by making events more accessible, discoverable, and engaging.')}
                  </p>
                </CardContent>
              </Card>
            </motion.div>
            <motion.div variants={itemVariants}>
              <Card className="glass h-full">
                <CardContent className="p-8">
                  <div className="w-12 h-12 rounded-xl bg-[#d3da0c]/15 dark:bg-[#d3da0c]/10 flex items-center justify-center mb-4">
                    <span className="text-xl font-bold text-[#233818] dark:text-[#d3da0c]">V</span>
                  </div>
                  <h3 className="text-xl font-semibold text-[#020b00] dark:text-white mb-2">
                    {t('press.visionTitle', 'Vision')}
                  </h3>
                  <p className="text-gray-600 dark:text-gray-400 leading-relaxed">
                    {t('press.visionText', 'To become a global hub for event experiences and digital entertainment.')}
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Brand Assets */}
      <section className="py-16 md:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div variants={containerVariants} initial="hidden" whileInView="visible" viewport={{ once: true }}>
            <motion.div variants={itemVariants} className="mb-12">
              <h2 className="text-2xl md:text-3xl font-display font-bold text-[#020b00] dark:text-white mb-4">
                {t('press.mediaResourcesTitle', 'Media Resources')}
              </h2>
              <p className="text-gray-600 dark:text-gray-400">
                {t('press.mediaResourcesDesc', 'For logos, brand assets, and press kits, please contact us or download below.')}
              </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {brandAssets.map((asset) => (
                <motion.div key={asset.title} variants={itemVariants}>
                  <Card className="glass h-full group hover:border-[#d3da0c]/40 dark:hover:border-[#233818]/25 dark:border-[#D4E600]/30 transition-all duration-300">
                    <CardContent className="p-6 flex flex-col h-full">
                      <div className="w-12 h-12 rounded-xl bg-[#d3da0c]/15 dark:bg-[#d3da0c]/10 flex items-center justify-center mb-4 group-hover:bg-[#d3da0c]/25 dark:group-hover:bg-[#d3da0c]/20 transition-colors">
                        <asset.icon className="w-6 h-6 text-[#233818] dark:text-[#d3da0c]" />
                      </div>
                      <h3 className="text-lg font-semibold text-[#020b00] dark:text-white mb-2">{asset.title}</h3>
                      <p className="text-gray-600 dark:text-gray-400 text-sm mb-4 flex-grow">{asset.description}</p>
                      <Button
                        variant="outline"
                        className="w-full border-[#233818]/30 dark:border-[#233818]/25 dark:border-[#D4E600]/30 text-[#233818] dark:text-[#d3da0c] hover:bg-[#d3da0c] hover:text-black"
                      >
                        <Download className="w-4 h-4 mr-2" />
                        {asset.action}
                      </Button>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Contact Section */}
      <section className="py-16 md:py-24 bg-black/[0.02] dark:bg-white/[0.02]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="max-w-2xl mx-auto text-center"
          >
            <h2 className="text-2xl md:text-3xl font-display font-bold text-[#020b00] dark:text-white mb-4">
              {t('press.inquiriesTitle', 'Press Inquiries')}
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-8">
              {t('press.inquiriesDesc', 'For interview requests, press kits, and media partnerships.')}
            </p>
            <a 
              href="mailto:press@soundit.com"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#d3da0c]/20 dark:bg-[#d3da0c]/10 text-[#233818] dark:text-[#d3da0c] hover:bg-[#d3da0c]/30 dark:hover:bg-[#d3da0c]/20 transition-colors font-medium"
            >
              <Mail className="w-4 h-4" />
              press@soundit.com
            </a>
          </motion.div>
        </div>
      </section>
    </div>
  );
};

export default Press;
