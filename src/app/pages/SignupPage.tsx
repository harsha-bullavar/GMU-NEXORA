import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { motion } from "motion/react";
import { User, Mail, Phone, IdCard, Lock, ArrowRight, UserPlus } from "lucide-react";
import bgImage from "figma:asset/7a7cc6de9d9f400c5eb0e9e4dc317f6941cab6fe.png";
import { backendFetch } from "@/lib/apiClient";

export default function SignupPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    collegeId: "",
    password: "",
    confirmPassword: "",
    role: "Faculty",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.password !== formData.confirmPassword) {
      alert("Passwords don't match!");
      return;
    }

    setErrorMessage(null);
    setLoading(true);

    try {
      const body = {
        email: formData.email,
        password: formData.password,
        fullName: formData.fullName,
        phone: formData.phone,
        collegeId: formData.collegeId,
        role: formData.role,
      };

      const response = await backendFetch("/auth/signup", {
        method: "POST",
        body: JSON.stringify(body),
      });

      const token = response?.session?.access_token;
      if (token) {
        localStorage.setItem("nexora_token", token);
        navigate("/dashboard");
        return;
      }

      alert("Account created. Please check your email to verify your account before logging in.");
      navigate("/login");
    } catch (err: any) {
      console.error(err);
      const message = err?.message || "Sign up failed. Check console for details.";
      setErrorMessage(message);
      alert(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center py-12 relative">
      {/* Background with Overlay */}
      <div 
        className="fixed inset-0 z-0"
        style={{
          backgroundImage: `url(${bgImage})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-[#7B3034]/95 via-[#7B3034]/90 to-black/95"></div>
      </div>

      {/* Signup Card */}
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="relative z-10 w-full max-w-2xl mx-4"
      >
        <div className="bg-white/10 backdrop-blur-xl p-8 rounded-3xl shadow-2xl border border-white/20">
          {/* Header */}
          <motion.div
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="text-center mb-8"
          >
            <div className="w-16 h-16 bg-[#F4E4B7] rounded-2xl flex items-center justify-center mx-auto mb-4">
              <UserPlus className="text-[#7B3034]" size={32} />
            </div>
            <h2 className="text-3xl font-bold text-white mb-2">Join Nexora</h2>
            <p className="text-white/80">Create your account to get started</p>
          </motion.div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {errorMessage ? (
              <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-red-100">
                <p className="font-semibold">Sign up failed:</p>
                <p>{errorMessage}</p>
                {errorMessage.includes("email rate limit") && (
                  <p className="mt-2 text-sm text-red-200">
                    Try another email address or wait a few minutes before retrying.
                  </p>
                )}
              </div>
            ) : null}
            <div className="grid md:grid-cols-2 gap-5">
              <motion.div
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.3, duration: 0.5 }}
              >
                <label className="block text-white/90 mb-2 font-medium">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 text-white/60" size={20} />
                  <input
                    type="text"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/30 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-[#F4E4B7] focus:ring-2 focus:ring-[#F4E4B7]/50 transition-all"
                    placeholder="Your full name"
                    required
                  />
                </div>
              </motion.div>

              <motion.div
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.3, duration: 0.5 }}
              >
                <label className="block text-white/90 mb-2 font-medium">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-white/60" size={20} />
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/30 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-[#F4E4B7] focus:ring-2 focus:ring-[#F4E4B7]/50 transition-all"
                    placeholder="your.email@gmu.ac.in"
                    required
                  />
                </div>
              </motion.div>
            </div>

            <div className="grid md:grid-cols-2 gap-5">
              <motion.div
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.4, duration: 0.5 }}
              >
                <label className="block text-white/90 mb-2 font-medium">Phone Number</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-white/60" size={20} />
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/30 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-[#F4E4B7] focus:ring-2 focus:ring-[#F4E4B7]/50 transition-all"
                    placeholder="8192233344"
                    required
                  />
                </div>
              </motion.div>

              <motion.div
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.4, duration: 0.5 }}
              >
                <label className="block text-white/90 mb-2 font-medium">College ID</label>
                <div className="relative">
                  <IdCard className="absolute left-3 top-1/2 -translate-y-1/2 text-white/60" size={20} />
                  <input
                    type="text"
                    value={formData.collegeId}
                    onChange={(e) => setFormData({ ...formData, collegeId: e.target.value })}
                    className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/30 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-[#F4E4B7] focus:ring-2 focus:ring-[#F4E4B7]/50 transition-all"
                    placeholder="GMU123456"
                    required
                  />
                </div>
              </motion.div>
            </div>

            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.5 }}
            >
              <label className="block text-white/90 mb-2 font-medium">Role</label>
              <select
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                className="w-full px-4 py-3 bg-white/10 border border-white/30 rounded-lg text-white focus:outline-none focus:border-[#F4E4B7] focus:ring-2 focus:ring-[#F4E4B7]/50 transition-all"
                required
              >
                <option value="Faculty" className="bg-[#7B3034]">Faculty</option>
                <option value="HOD" className="bg-[#7B3034]">HOD</option>
                <option value="Admin" className="bg-[#7B3034]">Admin</option>
              </select>
            </motion.div>

            <div className="grid md:grid-cols-2 gap-5">
              <motion.div
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.6, duration: 0.5 }}
              >
                <label className="block text-white/90 mb-2 font-medium">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-white/60" size={20} />
                  <input
                    type="password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/30 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-[#F4E4B7] focus:ring-2 focus:ring-[#F4E4B7]/50 transition-all"
                    placeholder="Create password"
                    required
                  />
                </div>
              </motion.div>

              <motion.div
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.6, duration: 0.5 }}
              >
                <label className="block text-white/90 mb-2 font-medium">Confirm Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-white/60" size={20} />
                  <input
                    type="password"
                    value={formData.confirmPassword}
                    onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                    className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/30 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-[#F4E4B7] focus:ring-2 focus:ring-[#F4E4B7]/50 transition-all"
                    placeholder="Confirm password"
                    required
                  />
                </div>
              </motion.div>
            </div>

            <motion.button
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.7, duration: 0.5 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-[#F4E4B7] text-[#7B3034] font-bold rounded-lg hover:bg-[#E4D4A7] transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                "Creating Account..."
              ) : (
                <>
                  Sign Up
                  <ArrowRight size={20} />
                </>
              )}
            </motion.button>
          </form>

          {/* Footer Links */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8, duration: 0.5 }}
            className="mt-6 text-center"
          >
            <p className="text-white/80">
              Already have an account?{" "}
              <Link to="/login" className="text-[#F4E4B7] font-semibold hover:underline">
                Login
              </Link>
            </p>
            <Link to="/" className="text-white/60 hover:text-white/90 text-sm mt-2 inline-block">
              Back to Home
            </Link>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
