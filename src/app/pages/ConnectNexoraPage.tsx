import { Link } from "react-router";
import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import bgImage from "figma:asset/7a7cc6de9d9f400c5eb0e9e4dc317f6941cab6fe.png";

export default function ConnectNexoraPage() {
  return (
    <div className="min-h-screen relative overflow-hidden bg-black">
      {/* Background */}
      <div
        className="fixed inset-0 z-0"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(11,17,21,0.6), rgba(11,17,21,0.85)), url(${bgImage})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          filter: "saturate(0.8) brightness(0.6)",
        }}
      />

      <div className="relative z-10 flex flex-col items-center justify-center min-h-screen px-6">
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="max-w-5xl w-full text-center"
        >
          <motion.h1
            initial={{ y: -24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1, duration: 0.6 }}
            className="text-5xl md:text-6xl font-extrabold text-white mb-5 leading-tight"
          >
            Connect Nexora
          </motion.h1>
          <motion.p
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.6 }}
            className="text-lg text-white/85 max-w-3xl mx-auto mb-8"
          >
            A smooth entry portal to your GMU Nexora experience. Click the highlighted card below to
            continue into the Nexora home page and see all your academic dashboard insights.
          </motion.p>

          <motion.div
            initial={{ rotateY: -10, opacity: 0 }}
            whileInView={{ rotateY: 0, opacity: 1 }}
            viewport={{ once: true }}
            transition={{ delay: 0.25, duration: 0.8 }}
            className="flex flex-col items-center gap-6 md:flex-row md:justify-center"
          >
            <Link to="/landing" className="outline-none">
              <motion.div
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.98 }}
                className="relative w-80 bg-gradient-to-br from-[#F4E4B7] via-[#E8D494] to-[#D0B86F] rounded-3xl p-6 shadow-2xl border border-white/15 cursor-pointer overflow-hidden"
              >
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.24),_transparent_38%)] opacity-70 pointer-events-none" />
                <div className="relative flex items-center justify-between">
                  <div>
                    <h3 className="text-2xl font-bold text-[#623123]">GMU Nexora</h3>
                    <p className="text-sm text-[#623123]/85 mt-1">Go to the Nexora home portal</p>
                  </div>
                  <div className="w-16 h-16 rounded-xl bg-white/95 flex items-center justify-center shadow-lg">
                    <ArrowRight className="text-[#7B3034]" />
                  </div>
                </div>

                <div className="mt-4 text-left text-sm text-[#623123]/85">
                  <p>Open your dashboard to access conversations, sent chart attachments, and insights.</p>
                </div>
              </motion.div>
            </Link>

            <Link to="/nexora-mails" className="outline-none">
              <motion.div
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.98 }}
                className="relative w-80 bg-gradient-to-br from-[#F4E4B7] via-[#E8D494] to-[#D0B86F] rounded-3xl p-6 shadow-2xl border border-white/15 cursor-pointer overflow-hidden"
              >
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.18),_transparent_38%)] opacity-70 pointer-events-none" />
                <div className="relative flex items-center justify-between">
                  <div>
                    <h3 className="text-2xl font-bold text-[#623123]">Nexora Mails</h3>
                    <p className="text-sm text-[#623123]/85 mt-1">Open the Nexora mail dashboard</p>
                  </div>
                  <div className="w-16 h-16 rounded-xl bg-white/95 flex items-center justify-center shadow-lg">
                    <ArrowRight className="text-[#7B3034]" />
                  </div>
                </div>

                <div className="mt-4 text-left text-sm text-[#623123]/85">
                  <p>Access your mail conversations and attachments from the Nexora mailbox.</p>
                </div>
              </motion.div>
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.7 }}
            className="mt-12 text-sm text-white/70"
          >
            <p>Powered by GM University • Nexora</p>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}
