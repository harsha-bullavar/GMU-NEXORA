import { Link } from "react-router";
import { motion } from "motion/react";
import { ArrowRight, Users, Mail } from "lucide-react";
import bgImage from "figma:asset/7a7cc6de9d9f400c5eb0e9e4dc317f6941cab6fe.png";

export default function NexoraMailsPage() {
  return (
    <div className="min-h-screen relative overflow-hidden bg-slate-950 text-white">
      <div
        className="fixed inset-0 z-0"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(15, 23, 42, 0.75), rgba(15, 23, 42, 0.95)), url(${bgImage})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          filter: "brightness(0.7)",
        }}
      />

      <div className="relative z-10 max-w-6xl mx-auto px-6 py-20">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="text-center mb-14"
        >
          <p className="text-sm uppercase tracking-[0.4em] text-slate-400 mb-4">Nexora Mails</p>
          <h1 className="text-5xl md:text-6xl font-extrabold text-white">Nexora Mail Dashboard</h1>
          <p className="mt-5 max-w-2xl mx-auto text-base text-slate-300">
            Access your Nexora emails, attachments, and faculty messaging tools from a dedicated mail dashboard.
          </p>
        </motion.div>

        <div className="grid gap-6 md:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.1 }}
            className="group rounded-[32px] border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <p className="text-sm uppercase tracking-[0.35em] text-slate-400">EX-faculty</p>
                <h2 className="mt-3 text-3xl font-semibold text-white">Former Faculty</h2>
              </div>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800 text-slate-200 shadow-lg">
                <Users size={24} />
              </div>
            </div>
            <p className="text-slate-300 leading-relaxed">
              View previous faculty conversations, transferred responsibilities, and archived charts from alumni faculty.
            </p>
            <div className="mt-8">
              <Link
                to="/nexora-mails/ex-faculty"
                className="inline-flex items-center gap-2 rounded-full bg-[#F4E4B7] px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-amber-500/15 hover:bg-[#E8D494] transition-all"
              >
                Open EX-faculty
                <ArrowRight size={18} />
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="group rounded-[32px] border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <p className="text-sm uppercase tracking-[0.35em] text-slate-400">Dept Current Faculty</p>
                <h2 className="mt-3 text-3xl font-semibold text-white">Current Department Faculty</h2>
              </div>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800 text-slate-200 shadow-lg">
                <Mail size={24} />
              </div>
            </div>
            <p className="text-slate-300 leading-relaxed">
              Access current faculty email threads and department-specific chart attachments in one centralized place.
            </p>
            <div className="mt-8">
              <Link
                to="/dashboard/documents"
                className="inline-flex items-center gap-2 rounded-full bg-[#F4E4B7] px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-amber-500/15 hover:bg-[#E8D494] transition-all"
              >
                Open Current Faculty
                <ArrowRight size={18} />
              </Link>
            </div>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
          className="mt-14 text-center"
        >
          <Link
            to="/"
            className="text-sm font-semibold text-white/80 underline underline-offset-4 hover:text-white"
          >
            Back to Connect Nexora
          </Link>
        </motion.div>
      </div>
    </div>
  );
}
