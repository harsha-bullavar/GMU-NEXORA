import { Link, useLocation, useNavigate } from "react-router";
import { Home, MessageSquare, Users, User, LogOut, FileText } from "lucide-react";
import { motion } from "motion/react";

const navItems = [
  { icon: Home, label: "Dashboard", path: "/dashboard" },
  { icon: MessageSquare, label: "Query Assistant", path: "/dashboard/query" },
  { icon: Users, label: "Faculty", path: "/dashboard/faculty" },
  { icon: FileText, label: "Documents", path: "/dashboard/documents" },
  { icon: User, label: "Profile", path: "/dashboard/profile" },
];

export default function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    navigate("/");
  };

  return (
    <motion.aside
      initial={{ x: -300, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="w-64 bg-gradient-to-b from-[#7B3034] to-[#5A2327] text-white p-6 relative z-20"
    >
      {/* Logo */}
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.5 }}
        className="mb-8"
      >
        <h1 className="text-2xl font-bold text-[#F4E4B7]">GM UNIVERSITY</h1>
        <p className="text-sm text-white/80 mt-1">Nexora Portal</p>
      </motion.div>

      {/* Navigation */}
      <nav className="space-y-2">
        {navItems.map((item, index) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          
          return (
            <motion.div
              key={item.path}
              initial={{ x: -50, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.1 * index, duration: 0.4 }}
            >
              <Link
                to={item.path}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-all ${
                  isActive
                    ? "bg-[#F4E4B7] text-[#7B3034] shadow-lg"
                    : "text-white hover:bg-white/10"
                }`}
              >
                <Icon size={20} />
                <span className="font-medium">{item.label}</span>
              </Link>
            </motion.div>
          );
        })}
      </nav>

      {/* Logout Button */}
      <motion.button
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.4 }}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={handleLogout}
        className="flex items-center gap-3 px-4 py-3 rounded-lg text-white hover:bg-red-600/30 transition-all mt-8 w-full"
      >
        <LogOut size={20} />
        <span className="font-medium">Logout</span>
      </motion.button>

      {/* Footer */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.7, duration: 0.5 }}
        className="absolute bottom-6 left-6 right-6 text-xs text-white/60"
      >
        <p>© 2026 GM University</p>
        <p className="mt-1">Academic Continuity Platform</p>
      </motion.div>
    </motion.aside>
  );
}
