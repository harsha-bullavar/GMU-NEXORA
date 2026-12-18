import { BookmarkToggle } from "../components/WorkspaceContext";
import ProfileAvatar from "../components/ProfileAvatar";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { useParams, Link } from "react-router";
import { ArrowLeft, Mail, BookOpen, Badge, User } from "lucide-react";
import { backendFetch, openPrivateFile } from "@/lib/apiClient";

const apiBaseUrl = import.meta.env.VITE_API_URL || "";

const DEFAULT_FACULTY_SUBJECTS: Record<string, string[]> = {
  "Swathi A": ["UDNT", "FDBMS", "OOPS"],
  "Madhu M C": ["PSC", "PYTHON"],
  "Nayana M R": ["FCN", "IOT", "SDM"],
  "Shwetha D S": ["OS", "ADA", "SDM"],
};

const DEFAULT_FACULTY_RESUMES: Record<string, string> = {
  "Madhu M C": "/uploads/madhu.pdf",
};

interface Faculty {
  id: string;
  name: string;
  designation: string;
  department: string;
  subjects: string[];
  status: "Current" | "Old";
  image: string;
  email?: string;
  phone?: string;
  resume_url?: string;
  bio?: string;
}

function resolveResumeUrl(url?: string) {
  if (!url) return undefined;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  const path = url.startsWith("/") ? url : `/${url}`;
  return apiBaseUrl ? `${apiBaseUrl}${path}` : path;
}

function normalizeFaculty(record: any): Faculty {
  const bioFallback = (name: string | undefined) => {
    const normalizedName = String(name || "").trim();
    if (normalizedName === "Swathi A" || normalizedName === "Ms. Swathi A") {
      return (
        "Ms. Swathi A is a dedicated Tutor in the Department of Cyber Security and Information Technology at GM University, Davanagere. " +
        "She holds a Bachelor of Engineering degree and is currently pursuing her M.Tech to enhance her technical expertise. " +
        "As an NSS Coordinator, she actively contributes to student development and community engagement initiatives. " +
        "She has participated in Faculty Development Programs through LEAP, demonstrating her commitment to continuous learning and professional growth. " +
        "Her strong academic foundation and enthusiasm for emerging technologies make her a promising educator in the field of Cyber Security and Information Technology."
      );
    }
    if (normalizedName === "Nayana M R") {
      return (
        "Nayana M R is an Assistant Professor in the Department of Cyber Security and Information Technology at GM University, Davanagere. " +
        "She is dedicated to delivering quality education and fostering academic excellence among students. " +
        "With expertise in Cyber Security, Information Technology, and Computer Applications, she actively contributes to teaching, mentoring, and student development initiatives. " +
        "As an Academic Coordinator, IA Coordinator, and Internship Coordinator, she plays a significant role in organizing academic activities and enhancing industry-academia engagement. " +
        "Through her commitment to continuous learning and professional growth, she strives to prepare students for successful careers in the technology sector."
      );
    }
    if (normalizedName === "Madhu M C" || normalizedName === "Ms. Madhu M C") {
      return (
        "Ms. Madhu M C is a dedicated Assistant Professor in the Department of Cyber Security and Information Security at GM University, with expertise in Computer Science, Artificial Intelligence, Programming, and Web Development. " +
        "She holds an MCA from Dayananda Sagar College and a BCA from Bapuji Institute of Hi-tech Education. " +
        "With academic and industry experience, she is committed to bridging theoretical knowledge with real-world applications. " +
        "Her research interests include Software Engineering, Artificial Intelligence, Machine Learning, and Web Applications. " +
        "She is passionate about continuous learning, innovation, student mentoring, and academic excellence."
      );
    }
    if (normalizedName === "Shwetha D S" || normalizedName === "Shweta D S") {
      return (
        "Shweta D S is a Tutor in the Department of Cyber Security and Information Technology at GM University, Davanagere. " +
        "Currently pursuing her MCA, she is dedicated to supporting students in their academic and professional development. " +
        "Her interests include Cyber Security, Artificial Intelligence, and software-related technologies. " +
        "She has worked on academic projects such as the SOS Alert System and Emergency Notifier App, demonstrating her commitment to practical learning and innovation. " +
        "Through continuous learning and active participation in academic activities, she strives to contribute effectively to the growth and success of her students."
      );
    }
    return record.bio ?? "";
  };

  const name = String(record.name || "").trim();
  const defaultSubjects = DEFAULT_FACULTY_SUBJECTS[name] || [];
  const subjects = Array.isArray(record.subjects)
    ? record.subjects
    : record.subjects
    ? String(record.subjects).split(",").map((subject) => subject.trim())
    : defaultSubjects;

  const resume_url = record.resume_url || DEFAULT_FACULTY_RESUMES[name] || undefined;

  return {
    id: record.id,
    name: record.name ?? "Unknown Name",
    designation: record.designation ?? "Unknown Role",
    department: record.department ?? "Unknown Department",
    subjects,
    status: record.status === "Old" ? "Old" : "Current",
    image: record.profile_image_url || record.image || (record.name ? String(record.name).charAt(0).toUpperCase() : "F"),
    email: record.email ?? "",
    phone: record.phone ?? "",
    resume_url,
    bio: bioFallback(record.name),
  };
}

export default function FacultyDetailPage() {
  const { id } = useParams();
  const [faculty, setFaculty] = useState<Faculty | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resumeUrl = resolveResumeUrl(faculty?.resume_url);

  useEffect(() => {
    async function loadFaculty() {
      if (!id) return;

      setLoading(true);
      setError(null);

      const response = await backendFetch(`/faculty/${encodeURIComponent(id)}`);

      setLoading(false);

      if (!response?.faculty) {
        setError("Faculty member not found.");
        return;
      }

      setFaculty(normalizeFaculty(response.faculty));
    }

    loadFaculty();
  }, [id]);

  return (
    <div className="p-8">
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.4 }}
        className="mb-6"
      >
        <Link
          to="/dashboard/faculty"
          className="inline-flex items-center gap-2 text-white/80 hover:text-white transition-all"
        >
          <ArrowLeft size={20} />
          Back to Faculty List
        </Link>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="bg-white/10 backdrop-blur-md rounded-2xl p-8 border border-white/20"
      >
        {loading ? (
          <p className="text-white/70">Loading faculty details...</p>
        ) : error ? (
          <p className="text-red-300">{error}</p>
        ) : faculty ? (
          <div className="space-y-6">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-4">
                <BookmarkToggle facultyId={faculty.id}/>
                <ProfileAvatar src={faculty.image} name={faculty.name} className="h-16 w-16 shrink-0 text-3xl" />
                <div>
                  <h1 className="text-3xl font-bold text-white">{faculty.name}</h1>
                  <p className="text-white/70">{faculty.designation} • {faculty.department}</p>
                </div>
              </div>
              <span className="px-4 py-2 rounded-full bg-white/10 border border-white/20 text-white/80">
                {faculty.status}
              </span>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div className="flex items-center gap-3 text-white/80">
                  <User size={20} className="text-[#F4E4B7]" />
                  <span>{faculty.name}</span>
                </div>
                <div className="flex items-center gap-3 text-white/80">
                  <Mail size={20} className="text-[#F4E4B7]" />
                  <span>{faculty.email || "Email not available"}</span>
                </div>
                <div className="flex items-center gap-3 text-white/80">
                  <BookOpen size={20} className="text-[#F4E4B7]" />
                  <span>{faculty.phone || "Phone not available"}</span>
                </div>
                {resumeUrl ? (
                  <a
                    href={resumeUrl}
                    onClick={event => {
                      if (faculty.resume_url?.startsWith("/uploads/")) {
                        event.preventDefault();
                        openPrivateFile(faculty.resume_url);
                      }
                    }}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-flex items-center justify-center rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/15"
                  >
                    View Resume
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="mt-4 inline-flex items-center justify-center rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium text-white/50 cursor-not-allowed"
                  >
                    View Resume
                  </button>
                )}
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 className="text-xl font-semibold text-white mb-3">Subjects</h2>
                <ul className="space-y-2 text-white/80">
                  {faculty.subjects.length > 0 ? (
                    faculty.subjects.map((subject) => <li key={subject}>• {subject}</li>)
                  ) : (
                    <li>No subjects configured.</li>
                  )}
                </ul>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
              <h2 className="text-xl font-semibold text-white mb-3">About</h2>
              <p className="text-white/80">{faculty.bio || "No bio available for this faculty member."}</p>
            </div>
          </div>
        ) : (
          <p className="text-white/70">No faculty information is currently configured for this page.</p>
        )}
      </motion.div>
    </div>
  );
}
