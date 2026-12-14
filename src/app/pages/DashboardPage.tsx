import { motion } from "motion/react";
import { Calendar, Bell, Clock, BookOpen, FileText, CheckCircle, Upload, TrendingUp } from "lucide-react";

export default function DashboardPage() {
  const stats = [];
  const recentUpdates = [];
  const quickLinks = [];

  return (
    <div className="p-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mb-8"
      >
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
          <h1 className="text-3xl font-bold text-white mb-2">Welcome to Nexora Dashboard</h1>
          <p className="text-white/80">Here's an overview of your academic activities</p>
        </div>
      </motion.div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {stats.length > 0 ? (
          stats.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.4, delay: index * 0.1 }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20 hover:border-[#F4E4B7] transition-all"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className={`w-12 h-12 ${stat.color} rounded-lg flex items-center justify-center`}>
                    <Icon className="text-white" size={24} />
                  </div>
                </div>
                <h3 className="text-3xl font-bold text-white mb-1">{stat.value}</h3>
                <p className="text-white/70">{stat.label}</p>
              </motion.div>
            );
          })
        ) : (
          <div className="col-span-full bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20 text-center text-white/70">
            No dashboard metrics are available.
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Quick Links */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20"
        >
          <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
            <Calendar className="text-[#F4E4B7]" size={24} />
            Quick Access
          </h2>
          <div className="grid grid-cols-2 gap-4">
            {quickLinks.length > 0 ? (
              quickLinks.map((link, index) => {
                const Icon = link.icon;
                return (
                  <motion.button
                    key={link.title}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 + index * 0.1 }}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className={`bg-gradient-to-br ${link.color} p-4 rounded-xl text-white font-semibold flex flex-col items-center gap-2 hover:shadow-lg transition-all`}
                  >
                    <Icon size={28} />
                    <span className="text-sm">{link.title}</span>
                  </motion.button>
                );
              })
            ) : (
              <div className="col-span-full rounded-2xl border border-white/10 bg-white/5 p-6 text-white/70 text-center">
                No quick access links are configured.
              </div>
            )}
          </div>
        </motion.div>

        {/* Recent Updates */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20"
        >
          <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
            <Upload className="text-[#F4E4B7]" size={24} />
            Recent Updates
          </h2>
          <div className="space-y-4">
            {recentUpdates.length > 0 ? (
              recentUpdates.map((update, index) => (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 + index * 0.1 }}
                  whileHover={{ x: 5 }}
                  className="bg-white/5 p-4 rounded-lg border border-white/10 hover:border-[#F4E4B7]/50 transition-all cursor-pointer"
                >
                  <h4 className="text-white font-medium mb-1">{update.title}</h4>
                  <p className="text-white/60 text-sm">{update.time}</p>
                </motion.div>
              ))
            ) : (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-center text-white/70">
                No recent updates are available.
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* Bottom Info Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.7 }}
        className="mt-6 bg-gradient-to-r from-[#F4E4B7] to-[#E4D4A7] rounded-2xl p-6"
      >
        <h3 className="text-xl font-bold text-[#7B3034] mb-2">Need help finding something?</h3>
        <p className="text-[#7B3034]/80 mb-4">
          Use our AI-powered Query Assistant to search through institutional data and documents.
        </p>
        <button className="px-6 py-2 bg-[#7B3034] text-white font-semibold rounded-lg hover:bg-[#5A2327] transition-all">
          Open Query Assistant
        </button>
      </motion.div>
    </div>
  );
}
