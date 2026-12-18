import { useInstitution } from "./institutionContext";
import { useWorkspace } from "./WorkspaceContext";
import { Link, useLocation, useNavigate } from "react-router";
import { Landmark, ShieldCheck, ScrollText, ClipboardCheck, Library, Home, MessageSquare, Users, User, LogOut, NotebookTabs, FileText } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

const management = [
  {icon:Home,label:"Dashboard",path:"/dashboard/admin"},
  {icon:Landmark,label:"Departments",path:"/dashboard/admin?tab=departments"},
  {icon:Users,label:"Faculty Management",path:"/dashboard/admin?tab=faculty"},
  {icon:ShieldCheck,label:"Reviewer Management",path:"/dashboard/admin?tab=reviewers"},
  {icon:Library,label:"Academic Resources",path:"/dashboard/admin?tab=resources"},
  {icon:ScrollText,label:"Audit Logs",path:"/dashboard/admin?tab=audit"},
  {icon:User,label:"Profile",path:"/dashboard/profile"},
];
const queue="/dashboard/resources?tab=pending&scope=all";

export default function Sidebar() {
  const {admin,departments,state}=useInstitution();
  const {pathname,search}=useLocation();
  const params=new URLSearchParams(search);
  const tab=params.get("tab");
  const institutional=admin && (pathname==="/dashboard/admin" || pathname==="/dashboard" ||
    (pathname==="/dashboard/profile" && params.get("portal")!=="personal"));
  const reviewDepartments=departments.filter(d=>d.reviewer);
  const reviewer=reviewDepartments.length>0;
  const pending=reviewDepartments.every(d=>typeof d.pending==="number")
    ? reviewDepartments.reduce((total,d)=>total+(d.pending??0),0) : undefined;
  const portal=institutional?"Administrator Portal":reviewer?"Department Reviewer Portal":"Faculty Portal";
  const home=admin?"/dashboard/personal":"/dashboard";
  const profile=admin?"/dashboard/profile?portal=personal":"/dashboard/profile";
  const links=institutional?management:[
    {icon:Home,label:"Dashboard",path:home},
    {icon:MessageSquare,label:"Query Assistant",path:"/dashboard/query"},
    {icon:Users,label:"Faculty",path:"/dashboard/faculty"},
    {icon:FileText,label:"Documents",path:"/dashboard/documents"},
    {icon:Library,label:"Academic Resources",path:"/dashboard/resources"},
    ...(reviewer?[{icon:ClipboardCheck,label:"Pending Reviews",path:queue}]:[]),
    {icon:NotebookTabs,label:"My Workspace",path:"/dashboard/workspace"},
    {icon:User,label:"Profile",path:profile},
  ];
  function active(path:string) {
    if(pathname==="/dashboard/admin") {
      const selected=management.find(item=>item.path==="/dashboard/admin?tab="+tab);
      return path===(selected?.path??"/dashboard/admin");
    }
    if(pathname==="/dashboard/resources" && tab==="pending" && reviewer) return path===queue;
    if(path===queue)return false;
    return pathname===path.split("?")[0] || (path==="/dashboard/faculty" && pathname.startsWith(path+"/"));
  }
  const { summary } = useWorkspace();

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
      className="sticky top-0 z-20 flex h-dvh w-14 shrink-0 flex-col overflow-y-auto bg-gradient-to-b from-[#7B3034] to-[#5A2327] p-1 text-white lg:w-64 lg:p-4 max-lg:[&_span]:sr-only max-lg:[&_a]:justify-center max-lg:[&_button]:justify-center"
    >
      {/* Logo */}
      <motion.div
        initial={reduced ? false : { scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.5 }}
        className="mb-4 shrink-0 max-lg:hidden"
      >
        <h1 className="text-2xl font-bold text-[#F4E4B7]">GM UNIVERSITY</h1>
        <p className="text-sm text-white/80 mt-1">{state==="checking"?"Loading portal...":portal}</p>
      </motion.div>

      {/* Navigation */}
      <nav aria-label="Dashboard navigation" className="min-h-0 flex-1 overflow-y-auto space-y-1 max-lg:pt-2">
        {(state==='checking'?[]:links).map((item, index) => {
          const isActive = active(item.path);
          const Icon = item.icon;
          
          return (
            <motion.div
              key={item.path}
              initial={reduced?false:{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.025 * index, duration: 0.2 }}
            >
              <Link
                to={item.path}
                aria-current={isActive ? "page" : undefined}
                title={item.label}
                className={`relative flex items-center gap-2 px-2 py-2 min-h-11 text-sm rounded-lg transition-all ${
                  isActive
                    ? "bg-[#F4E4B7] text-[#7B3034] shadow-lg"
                    : "text-white hover:bg-white/10"
                }`}
              >
                <Icon className="shrink-0" size={20} />
                <span className="font-medium">{item.label}</span>
                {item.path===queue && pending!==undefined && <b className="ws-badge" aria-label={pending+" pending reviews"}>{pending}</b>}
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
        className="flex items-center gap-3 px-2 py-2 min-h-11 shrink-0 rounded-lg text-white hover:bg-red-600/30 transition-all mt-2 w-full"
      >
        <LogOut size={20} />
        <span className="font-medium">Logout</span>
      </motion.button>

      {/* Footer */}
      <motion.div
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.7, duration: 0.5 }}
        className="pt-2 max-lg:hidden [@media(max-height:760px)]:hidden text-xs text-white/60"
      >
        <p>© 2026 GM University</p>
        <p className="mt-1">Academic Continuity Platform</p>
      </motion.div>
    </motion.aside>
  );
}
