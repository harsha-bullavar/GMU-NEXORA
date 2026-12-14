import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { User, Mail, Phone, IdCard, Edit, Lock, Building } from 'lucide-react';
import { backendFetch } from '@/lib/apiClient';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../components/ui/dialog';

type Profile = {
  full_name?: string;
  email?: string;
  phone?: string;
  college_id?: string;
  role?: string;
  department?: string;
  profile_image_url?: string;
  created_at?: string;
};

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile>({});
  const [loading, setLoading] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', phone: '', collegeId: '', role: '', department: '' });
  const [pictureFile, setPictureFile] = useState<File | null>(null);
  const [picturePreview, setPicturePreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const apiBaseUrl = import.meta.env.VITE_API_URL || "";

  function resolveImageUrl(imageUrl?: string | null) {
    if (!imageUrl) return undefined;
    if (imageUrl.startsWith('blob:') || imageUrl.startsWith('http')) {
      return imageUrl;
    }
    if (apiBaseUrl && imageUrl.startsWith('/')) {
      return `${apiBaseUrl}${imageUrl}`;
    }
    return imageUrl;
  }

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await backendFetch('/profile');
        setProfile(res.profile || {});
      } catch (e: any) {
        setError(e?.message || 'Failed to load profile');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    return () => {
      if (picturePreview && pictureFile) {
        URL.revokeObjectURL(picturePreview);
      }
    };
  }, [picturePreview, pictureFile]);

  function openEdit() {
    setForm({
      fullName: profile.full_name || '',
      phone: profile.phone || '',
      collegeId: profile.college_id || '',
      role: profile.role || '',
      department: profile.department || '',
    });
    setPictureFile(null);
    setPicturePreview(profile.profile_image_url || null);
    setError(null);
    setMsg(null);
    setIsEditOpen(true);
  }

  async function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const formData = new FormData();
      formData.append('full_name', form.fullName);
      formData.append('phone', form.phone);
      formData.append('college_id', form.collegeId);
      formData.append('role', form.role);
      formData.append('department', form.department);

      if (pictureFile) {
        formData.append('profileImage', pictureFile);
      } else if (profile.profile_image_url) {
        formData.append('profile_image_url', profile.profile_image_url);
      }

      const res = await backendFetch('/profile', {
        method: 'PATCH',
        body: formData,
      });
      setProfile(res.profile || profile);
      setPictureFile(null);
      setPicturePreview(res.profile?.profile_image_url || profile.profile_image_url || null);
      setMsg('Profile saved successfully.');
      setIsEditOpen(false);
    } catch (e: any) {
      setError(e?.message || 'Failed to save profile.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-8 min-h-screen bg-[#050b14] text-white">
      <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="mb-8">
        <div className="rounded-[32px] border border-white/10 bg-[#08111f]/90 p-8 shadow-[0_30px_80px_-60px_rgba(0,0,0,0.85)]">
          <p className="text-sm uppercase tracking-wide text-[#F4E4B7]/80 mb-3">Profile</p>
          <h1 className="text-3xl font-bold mb-2">{profile.full_name || 'My Profile'}</h1>
          <p className="text-white/70 text-sm">Update your profile information.</p>
        </div>
      </motion.div>

      {loading && <div className="p-6 bg-white/5 rounded-[16px] mb-6">Loading...</div>}
      {error && <div className="p-4 bg-red-500/10 text-red-200 rounded-[16px] mb-6">{error}</div>}
      {msg && <div className="p-4 bg-emerald-500/10 text-emerald-200 rounded-[16px] mb-6">{msg}</div>}

      <div className="bg-[#08111f]/90 p-8 rounded-[32px] border border-white/10 mb-6">
        <div className="flex flex-col lg:flex-row items-start gap-6 mb-6">
          <div className="w-24 h-24 rounded-full overflow-hidden bg-[#F4E4B7] border border-white/10 flex items-center justify-center">
            {picturePreview || profile.profile_image_url ? (
              <img
                src={resolveImageUrl(picturePreview || profile.profile_image_url)}
                alt="Profile picture"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-4xl">👨‍🏫</span>
            )}
          </div>
          <div className="flex-1">
            <h2 className="text-2xl font-bold">{profile.full_name || 'No name provided'}</h2>
            <p className="text-white/80">
              {profile.role ? `${profile.role} • ${profile.department || 'No department'}` : profile.department || 'No role assigned'}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button onClick={openEdit} className="inline-flex items-center gap-2 rounded-[16px] bg-[#F4E4B7] px-4 py-2 text-[#7B3034] font-semibold shadow-sm"> <Edit size={16} /> Edit Profile</button>
              <button className="inline-flex items-center gap-2 rounded-[16px] border border-white/15 bg-white/10 px-4 py-2 text-white"> <Lock size={16} /> Change Password</button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-[20px] border border-white/10 bg-[#07111f]/80 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#F4E4B7]/10"><Mail className="text-[#F4E4B7]" size={18} /></div>
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-white/50">Email</p>
                <p className="mt-1 font-medium">{profile.email || '-'}</p>
              </div>
            </div>
          </div>
          <div className="rounded-[20px] border border-white/10 bg-[#07111f]/80 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#F4E4B7]/10"><Phone className="text-[#F4E4B7]" size={18} /></div>
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-white/50">Phone</p>
                <p className="mt-1 font-medium">{profile.phone || '-'}</p>
              </div>
            </div>
          </div>
          <div className="rounded-[20px] border border-white/10 bg-[#07111f]/80 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#F4E4B7]/10"><IdCard className="text-[#F4E4B7]" size={18} /></div>
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-white/50">College ID</p>
                <p className="mt-1 font-medium">{profile.college_id || '-'}</p>
              </div>
            </div>
          </div>
          <div className="rounded-[20px] border border-white/10 bg-[#07111f]/80 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#F4E4B7]/10"><Building className="text-[#F4E4B7]" size={18} /></div>
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-white/50">Department</p>
                <p className="mt-1 font-medium">{profile.department || '-'}</p>
              </div>
            </div>
          </div>
          <div className="rounded-[20px] border border-white/10 bg-[#07111f]/80 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#F4E4B7]/10"><User className="text-[#F4E4B7]" size={18} /></div>
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-white/50">Role</p>
                <p className="mt-1 font-medium">{profile.role || '-'}</p>
              </div>
            </div>
          </div>
          <div className="rounded-[20px] border border-white/10 bg-[#07111f]/80 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#F4E4B7]/10"><IdCard className="text-[#F4E4B7]" size={18} /></div>
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-white/50">Member Since</p>
                <p className="mt-1 font-medium">{profile.join_date?.split('T')[0] || '-'}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="bg-[#08111f]/95 border border-white/10 shadow-[0_40px_100px_-70px_rgba(0,0,0,0.85)] text-white max-w-3xl">
          <DialogHeader className="text-left">
            <DialogTitle className="text-2xl text-white">Edit Profile</DialogTitle>
            <DialogDescription className="text-white/70">Update your profile details and save changes.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitEdit} className="space-y-4 mt-4">
            <div>
              <label className="block text-sm text-white/70 mb-2">Profile Picture</label>
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-4">
                <label className="cursor-pointer rounded-[16px] border border-white/10 bg-white/5 px-4 py-3 text-white transition hover:bg-white/10">
                  {pictureFile ? 'Change photo' : 'Upload photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (picturePreview && pictureFile) {
                        URL.revokeObjectURL(picturePreview);
                      }
                      setPictureFile(file);
                      setPicturePreview(URL.createObjectURL(file));
                    }}
                  />
                </label>
                {(picturePreview || profile.profile_image_url) && (
                  <img
                    src={resolveImageUrl(picturePreview || profile.profile_image_url)}
                    alt="Profile preview"
                    className="mt-3 sm:mt-0 h-16 w-16 rounded-full object-cover border border-white/10"
                  />
                )}
              </div>
            </div>
            <div>
              <label className="block text-sm text-white/70 mb-2">Full Name</label>
              <input
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-[16px] border border-white/10 bg-white/5 px-4 py-3 text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-sm text-white/70 mb-2">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-[16px] border border-white/10 bg-white/5 px-4 py-3 text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-sm text-white/70 mb-2">College ID</label>
              <input
                value={form.collegeId}
                onChange={(e) => setForm({ ...form, collegeId: e.target.value })}
                className="w-full rounded-[16px] border border-white/10 bg-white/5 px-4 py-3 text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-sm text-white/70 mb-2">Role</label>
              <input
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full rounded-[16px] border border-white/10 bg-white/5 px-4 py-3 text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-sm text-white/70 mb-2">Department</label>
              <input
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full rounded-[16px] border border-white/10 bg-white/5 px-4 py-3 text-white outline-none"
              />
            </div>
            <DialogFooter className="mt-4 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setIsEditOpen(false)} className="rounded-[16px] border border-white/10 px-5 py-3">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-[16px] bg-[#F4E4B7] px-5 py-3 text-[#7B3034] font-semibold">{busy ? 'Saving...' : 'Save Changes'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
