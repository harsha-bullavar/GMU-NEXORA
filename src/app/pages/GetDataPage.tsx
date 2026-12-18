import { useInstitution } from "../components/institutionContext";
import { BookmarkToggle } from "../components/WorkspaceContext";
import ProfileAvatar from "../components/ProfileAvatar";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Users, BookOpen, Badge, Mail } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { backendFetch } from "@/lib/apiClient";

const DEFAULT_FACULTY_SUBJECTS: Record<string, string[]> = {
  "Swathi A": ["UDNT", "FDBMS", "OOPS"],
  "Madhu M C": ["PSC", "PYTHON"],
  "Nayana M R": ["FCN", "IOT", "SDM"],
  "Shwetha D S": ["OS", "ADA", "SDM"],
};

interface Faculty {
  id: string;
  name: string;
  department: string;
  subjects: string[];
  designation: string;
  status: "Current" | "Old";
  image: string;
  email?: string;
}

function normalizeFaculty(record: any): Faculty {
  const name = String(record.name || "").trim();
  const defaultSubjects = DEFAULT_FACULTY_SUBJECTS[name] || [];
  const subjects = Array.isArray(record.subjects)
    ? record.subjects
    : record.subjects
    ? String(record.subjects)
        .split(",")
        .map((subject) => subject.trim())
    : defaultSubjects;

  return {
    id: record.id,
    name: record.name ?? "Unknown Name",
    department: record.department ?? "Unknown Department",
    designation: record.designation ?? "Unknown Role",
    status: record.status === "Old" ? "Old" : "Current",
    image:
      record.profile_image_url ||
      record.image ||
      (record.name ? String(record.name).charAt(0).toUpperCase() : "F"),
    subjects,
    email: record.email ?? "",
  };
}

export default function GetDataPage() {
  const [params] = useSearchParams();
  const {current}=useInstitution();
  const [local,setLocal]=useState(params.get("scope")==="department");
  const [search, setSearch] = useState(params.get("q") || "");
  const [facultyList, setFacultyList] = useState<Faculty[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller=new AbortController();
    setFacultyList([]);
    async function loadFaculty() {
      setLoading(true);
      setError(null);

      const response = await backendFetch(local && current?"/institution/faculty?department="+current.id:"/faculty",{signal:controller.signal});
      if(controller.signal.aborted) return;
      const data = response.faculty;

      setLoading(false);

      if (!data || data.length === 0) {
        setFacultyList([]);
        return;
      }

      const normalized = data.map(normalizeFaculty);
      setFacultyList(normalized);
    }

    if(!local||current) loadFaculty().catch(()=>{if(!controller.signal.aborted){setLoading(false);setError("Faculty unavailable.");}});
    else setLoading(false);
    return ()=>controller.abort();
  }, [local,current?.id]);

  const matches = facultyList.filter(record => search.toLowerCase().trim().split(/\s+/).every(word =>
    [record.name, record.department].join(" ").toLowerCase().includes(word)));

  const FacultyCard = ({ faculty, index }: { faculty: Faculty; index: number }) => (
    <motion.div
      className="relative"
      initial={{ opacity: 0, scale: 0.9, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.1 }}
      whileHover={{ scale: 1.03, y: -5 }}
    >
      <Link
        to={`/dashboard/faculty/${faculty.id}`}
        className="block bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20 hover:border-[#F4E4B7] transition-all cursor-pointer"
      >
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-[#F4E4B7] flex items-center justify-center text-3xl flex-shrink-0">
            <ProfileAvatar src={faculty.image} name={faculty.name} />
          </div>

          <div className="flex-1">
            <div className="flex items-start justify-between mb-2">
              <div>
                <h3 className="text-xl font-bold text-white">{faculty.name}</h3>
                <p className="text-white/70">{faculty.designation}</p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-sm font-semibold ${
                  faculty.status === "Current"
                    ? "bg-green-500/20 text-green-300 border border-green-500/30"
                    : "bg-orange-500/20 text-orange-300 border border-orange-500/30"
                }`}
              >
                {faculty.status}
              </span>
            </div>

            <div className="space-y-2 mt-4">
              <div className="flex items-center gap-2 text-white/80">
                <Mail size={16} className="text-[#F4E4B7]" />
                <span className="text-sm">{faculty.email || "Email not available"}</span>
              </div>
              <div className="flex items-center gap-2 text-white/80">
                <Badge size={16} className="text-[#F4E4B7]" />
                <span className="text-sm">{faculty.department}</span>
              </div>
              <div className="flex items-start gap-2 text-white/80">
                <BookOpen size={16} className="text-[#F4E4B7] mt-1" />
                <div className="flex-1">
                  <p className="text-sm">{faculty.subjects.join(", ") || "Subjects not specified"}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Link>
      <div className="absolute -right-2 -top-2"><BookmarkToggle facultyId={faculty.id}/></div>
    </motion.div>
  );

  return (
    <div className="p-8">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mb-8"
      >
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
          <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-2">
            <Users className="text-[#F4E4B7]" />
            Faculty
          </h1>
          {(current||local) && <label className="flex gap-2 items-center"><input type="checkbox" checked={local} onChange={e=>setLocal(e.target.checked)}/>Only my selected department</label>}
          <input type="search" aria-label="Search faculty" placeholder="Search by name or department" autoFocus={params.has("focus")} value={search} onChange={e => setSearch(e.target.value)} className="mt-2 w-full rounded-xl border border-white/30 bg-black/30 p-3 text-white" />
        </div>
      </motion.div>

      {error && (
        <div className="mb-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-red-200">
          {error}
        </div>
      )}

      {loading && (
        <div className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-6 text-white/70 text-center">
          Loading faculty data from the backend...
        </div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="mb-12"
      >
        <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
          <div className="w-2 h-8 bg-[#F4E4B7] rounded"></div>
          All Faculty
        </h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {matches.length > 0 ? (
            matches.map((faculty, index) => (
              <FacultyCard key={faculty.id} faculty={faculty} index={index} />
            ))
          ) : (
            <div className="col-span-full rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-white/70">
              No matching faculty profiles.
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
