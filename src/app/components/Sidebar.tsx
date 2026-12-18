import { useWorkspace } from "./WorkspaceContext";
import { Link, useLocation, useNavigate } from "react-router";
import { Library, Home, MessageSquare, Users, User, LogOut, NotebookTabs, FileText } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

const navItems = [
  { icon: Home, label: "Dashboard", path: "/dashboard" },
  { icon: MessageSquare, label: "Query Assistant", path: "/dashboard/query" },
  { icon: Users, label: "Faculty", path: "/dashboard/faculty" },
  { icon: FileText, label: "Documents", path: "/dashboard/documents" },
  { icon: Library, label: "Academic Resources", path: "/dashboard/resources" },
  { icon: NotebookTabs, label: "My Workspace", path: "/dashboard/workspace" },
  { icon: User, label: "Profile", path: "/dashboard/profile" },
];

export default function Sidebar() {
  const { summary } = useWorkspace();
  const location = useLocation();
  const reduced = useReducedMotion();
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem("nexora_token");
    navigate("/", { replace: true });
  };

  return (
    <motion.aside
      initial={reduced ? false : { x: -300, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="sticky top-0 z-20 flex h-dvh w-14 shrink-0 flex-col overflow-y-auto bg-gradient-to-b from-[#7B3034] to-[#5A2327] p-1 text-white lg:w-64 lg:p-6 max-lg:[&_span]:sr-only max-lg:[&_a]:justify-center max-lg:[&_button]:justify-center"
    >
      {/* Logo */}
      <motion.div
        initial={reduced ? false : { scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.5 }}
        className="mb-8 max-lg:hidden"
      >
        <h1 className="text-2xl font-bold text-[#F4E4B7]">GM UNIVERSITY</h1>
        <p className="text-sm text-white/80 mt-1">Nexora Portal</p>
      </motion.div>

      {/* Navigation */}
      <nav aria-label="Dashboard navigation" className="space-y-2 max-lg:mt-3">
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
                aria-current={isActive ? "page" : undefined}
                title={item.label}
                className={`relative flex items-center gap-3 px-4 py-3 rounded-lg transition-all ${
                  isActive
                    ? "bg-[#F4E4B7] text-[#7B3034] shadow-lg"
                    : "text-white hover:bg-white/10"
                }`}
              >
                <Icon size={20} />
                <span className="font-medium">{item.label}</span>
                {item.path === "/dashboard/workspace" && !!summary?.attention &&
                  <b aria-label={summary.attention + " due today or overdue"} className="ws-badge">{summary.attention}</b>}
              </Link>
            </motion.div>
          );
        })}
      </nav>

      {/* Logout Button */}
      <motion.button
        initial={reduced ? false : { y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.4 }}
        whileHover={reduced ? undefined : { scale: 1.05 }}
        whileTap={reduced ? undefined : { scale: 0.95 }}
        title="Logout" onClick={handleLogout}
        className="flex items-center gap-3 px-4 py-3 rounded-lg text-white hover:bg-red-600/30 transition-all mt-8 w-full"
      >
        <LogOut size={20} />
        <span className="font-medium">Logout</span>
      </motion.button>

      {/* Footer */}
      <motion.div
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.7, duration: 0.5 }}
        className="mt-auto pt-6 max-lg:hidden text-xs text-white/60"
      >
        <p>© 2026 GM University</p>
        <p className="mt-1">Academic Continuity Platform</p>
      </motion.div>
    </motion.aside>
  );
}
