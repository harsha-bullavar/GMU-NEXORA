import { Link } from "react-router";
import { motion } from "motion/react";
import { BookOpen, FileText, MessageSquare, Users, Shield, Clock, ArrowRight } from "lucide-react";
import bgImage from "figma:asset/7a7cc6de9d9f400c5eb0e9e4dc317f6941cab6fe.png";

export default function LandingPage() {
  const features = [
    {
      icon: BookOpen,
      title: "Centralized Access",
      description: "All academic resources in one secure platform",
    },
    {
      icon: FileText,
      title: "Document Management",
      description: "Organize notices, syllabi, and class materials",
    },
    {
      icon: MessageSquare,
      title: "AI Assistant",
      description: "Query institutional data with intelligent search",
    },
    {
      icon: Users,
      title: "Faculty Continuity",
      description: "Seamless transitions between faculty members",
    },
    {
      icon: Shield,
      title: "Secure Storage",
      description: "Protected institutional communication history",
    },
    {
      icon: Clock,
      title: "Time Management",
      description: "Timetables and meeting schedules at your fingertips",
    },
  ];

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Background with Overlay */}
      <div 
        className="fixed inset-0 z-0"
        style={{
          backgroundImage: `url(${bgImage})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundAttachment: 'fixed',
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-[#7B3034]/95 via-[#7B3034]/90 to-black/95"></div>
      </div>

      {/* Content */}
      <div className="relative z-10">
        {/* Navbar */}
        <motion.nav
          initial={{ y: -100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="bg-[#F4E4B7]/95 backdrop-blur-sm shadow-lg"
        >
          <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-[#7B3034]">GM UNIVERSITY</h1>
              <p className="text-sm text-[#7B3034]/70">Nexora - Academic Continuity Platform</p>
            </div>
            <div className="flex gap-4">
              <Link
                to="/login"
                className="px-6 py-2 text-[#7B3034] font-medium hover:bg-[#7B3034]/10 rounded-lg transition-all"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="px-6 py-2 bg-[#7B3034] text-white font-medium rounded-lg hover:bg-[#5A2327] transition-all shadow-lg"
              >
                Get Started
              </Link>
            </div>
          </div>
        </motion.nav>

        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-6 py-20 text-center">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.2 }}
          >
            <h2 className="text-5xl md:text-6xl font-bold text-white mb-6 leading-tight">
              Preserve Academic Excellence<br />
              <span className="text-[#F4E4B7]">Empower Future Faculty</span>
            </h2>
            <p className="text-xl text-white/90 max-w-3xl mx-auto mb-10 leading-relaxed">
              Nexora centralizes faculty work, institutional communication, and academic resources 
              for seamless transitions in colleges. Never lose critical academic data again.
            </p>
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.6 }}
              className="flex gap-4 justify-center"
            >
              <Link
                to="/signup"
                className="px-8 py-4 bg-[#F4E4B7] text-[#7B3034] font-bold rounded-lg hover:bg-[#E4D4A7] transition-all shadow-2xl flex items-center gap-2 group"
              >
                Get Started
                <ArrowRight className="group-hover:translate-x-1 transition-transform" size={20} />
              </Link>
              <Link
                to="/login"
                className="px-8 py-4 bg-white/10 backdrop-blur-sm text-white font-bold rounded-lg hover:bg-white/20 transition-all border-2 border-white/30"
              >
                Login Now
              </Link>
            </motion.div>
          </motion.div>
        </section>

        {/* Features Section */}
        <section className="max-w-7xl mx-auto px-6 py-16">
          <motion.h3
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-3xl font-bold text-center text-[#F4E4B7] mb-12"
          >
            Why Choose Nexora?
          </motion.h3>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <motion.div
                  key={feature.title}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                  whileHover={{ scale: 1.05, y: -5 }}
                  className="bg-white/10 backdrop-blur-md p-6 rounded-2xl border border-white/20 hover:border-[#F4E4B7] transition-all shadow-xl"
                >
                  <div className="w-12 h-12 bg-[#F4E4B7] rounded-lg flex items-center justify-center mb-4">
                    <Icon className="text-[#7B3034]" size={24} />
                  </div>
                  <h4 className="text-xl font-bold text-white mb-2">{feature.title}</h4>
                  <p className="text-white/80">{feature.description}</p>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* CTA Section */}
        <section className="max-w-7xl mx-auto px-6 py-16 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="bg-gradient-to-r from-[#F4E4B7] to-[#E4D4A7] p-12 rounded-3xl shadow-2xl"
          >
            <h3 className="text-3xl font-bold text-[#7B3034] mb-4">
              Ready to Transform Your Institution?
            </h3>
            <p className="text-[#7B3034]/80 text-lg mb-8">
              Join GM University in preserving academic excellence and ensuring smooth faculty transitions.
            </p>
            <Link
              to="/signup"
              className="inline-flex items-center gap-2 px-8 py-4 bg-[#7B3034] text-white font-bold rounded-lg hover:bg-[#5A2327] transition-all shadow-lg"
            >
              Start Your Journey
              <ArrowRight size={20} />
            </Link>
          </motion.div>
        </section>

        {/* Footer */}
        <footer className="bg-black/50 backdrop-blur-sm mt-16 py-8 text-center text-white/70">
          <p>© 2026 GM University - Nexora Platform. All rights reserved.</p>
          <p className="mt-2 text-sm">Innovating Minds, Inspiring Transformation</p>
        </footer>
      </div>
    </div>
  );
}
