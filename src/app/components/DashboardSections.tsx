import { useInstitution } from "./institutionContext";
import { Link } from "react-router";
import { ArrowUpRight, CalendarDays, ChevronRight, Clock3, CloudUpload, Download, ExternalLink,
  File, FileText, FolderOpen, Image, Link2, LogIn, MessageSquare, RefreshCw, Sparkles, Trash2,
  UserRoundPen, Users, type LucideIcon } from "lucide-react";
import ProfileAvatar from "./ProfileAvatar";
import { Skeleton } from "./ui/skeleton";

const documents = "/dashboard/documents";
const upload = documents + "?upload=1";
const assistant = "/dashboard/query?focus=1";
const profilePath = "/dashboard/profile";
const faculty = "/dashboard/faculty";

type Profile = { name?: string; role?: string; department?: string; profileImage?: string };
export type Resource = { id: number; title: string; document_type?: string; file_type?: string; is_link: boolean; created_at: string };
const workspace = "/dashboard/workspace?tab=";
const events = {
  resource_create: [FileText,"Created a resource draft","/dashboard/resources?tab=mine"],
  resource_edit: [FileText,"Updated an academic resource","/dashboard/resources?tab=mine"],
  resource_submit: [CloudUpload,"Submitted a resource for review","/dashboard/resources?tab=mine"],
  resource_delete: [Trash2,"Deleted a resource draft","/dashboard/resources?tab=mine"],
  resource_approve: [FolderOpen,"Approved an academic resource","/dashboard/resources"],
  resource_reject: [FileText,"Requested resource revisions","/dashboard/resources"],
  bookmark_document: [FolderOpen, "Bookmarked a document or link", workspace + "bookmarks"],
  bookmark_faculty: [Users, "Bookmarked a faculty profile", workspace + "bookmarks"],
  bookmark_removed: [FolderOpen, "Removed a bookmark", workspace + "bookmarks"],
  note_created: [FileText, "Created a personal note", workspace + "notes"],
  note_updated: [FileText, "Updated a personal note", workspace + "notes"],
  note_archived: [FileText, "Archived a personal note", workspace + "notes"],
  note_restored: [FileText, "Restored a personal note", workspace + "notes"],
  note_deleted: [Trash2, "Deleted a personal note", ""],
  reminder_created: [CalendarDays, "Created an academic reminder", workspace + "reminders"],
  reminder_updated: [CalendarDays, "Updated a reminder", workspace + "reminders"],
  reminder_completed: [Clock3, "Completed an academic reminder", workspace + "reminders"],
  reminder_reopened: [Clock3, "Reopened an academic reminder", workspace + "reminders"],
  reminder_deleted: [Trash2, "Deleted a reminder", ""],
  login: [LogIn, "Signed in successfully", ""],
  profile: [UserRoundPen, "Updated profile information", profilePath],
  assistant: [MessageSquare, "Asked NEXORA Assistant", assistant],
  delete: [Trash2, "Deleted a document", ""],
  upload: [CloudUpload, "Uploaded a document", documents],
  link: [Link2, "Added an external link", documents],
} as const;
type Activity = { id: string; activity_type: keyof typeof events; created_at: string; title?: string; document_id?: number };
const metrics = [
  ["totalDocuments", "My Documents", "Your saved academic resources", FolderOpen, documents],
  ["facultyCount", "Faculty Directory", "Available faculty profiles", Users, faculty],
  ["savedQueries", "Saved Queries", "Your saved assistant history", MessageSquare, assistant],
  ["recentUploads", "Recent Uploads", "Uploaded in the past 7 days", CloudUpload, documents + "?recent=7d"],
] as const;
type Stats = Record<typeof metrics[number][0], number | null>;
export type Overview = {
  profile: Profile | null;
  lastLogin?: string | null;
  statistics: Stats;
  recentDocuments: Resource[] | null;
  recentActivities: Activity[] | null;
};
type Retry = { retry: () => void };

function RetryPanel({ retry }: Retry) {
  return <div className="dash-empty" role="alert">Information unavailable.
    <button onClick={retry}><RefreshCw size={15}/>Retry</button>
  </div>;
}

function Loading({ rows = 1 }: { rows?: number }) {
  return <div className="space-y-3" aria-label="Loading" role="status">
    {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-12 w-full rounded-xl bg-white/15 motion-reduce:animate-none"/>)}
  </div>;
}

export function greeting(hour: number) {
  if (hour < 5 || hour >= 21) return "Welcome back";
  if (hour < 12) return "Good morning";
  return hour < 17 ? "Good afternoon" : "Good evening";
}

export function WelcomeBanner({ profile, retry, now, lastLogin }: Retry & { profile?: Profile | null; now: Date; lastLogin?: string | null }) {
  const {current}=useInstitution();
  if (profile === undefined) return <Loading rows={2}/>;
  if (!profile) return <RetryPanel retry={retry}/>;
  const name = String(profile.name || "").trim();
  const first = name.split(/\s+/)[0];
  const title = [profile.role, current?.name].filter(Boolean).join(" • ");
  return <header className="dash-banner">
    <Link className="dash-identity" aria-label="View profile" to={profilePath}>
      <ProfileAvatar src={profile.profileImage?.startsWith("/uploads/") ? profile.profileImage : undefined}
        name={name || "NEXORA"} className="dash-avatar"/>
      <div>
        <h1>{greeting(now.getHours())}{first ? ", " + first : ""}!</h1>
        <p>Welcome to your academic workspace.</p>
        <strong>{title || "Complete your profile"} <ChevronRight size={15}/></strong>
      </div>
    </Link>
    <div className="dash-dates"><time dateTime={now.toISOString()}><CalendarDays size={17}/>
      {now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
    </time>
      {lastLogin && <small>Last sign-in ? {new Date(lastLogin).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</small>}
    </div>
  </header>;
}

export function Statistics({ statistics, retry }: Retry & { statistics?: Stats }) {
  return <section className="dash-stats" aria-label="Academic overview">
    {metrics.map(([key, label, description, Icon, to]) => {
      const count = statistics?.[key];
      if (count === undefined) return <Loading key={key} rows={2}/>;
      if (count === null) return <div key={key} className="dash-panel"><strong>{label}</strong><RetryPanel retry={retry}/></div>;
      return <Link key={key} to={to} className="dash-panel dash-stat">
        <div><Icon size={20}/><span>{label}</span><ArrowUpRight size={16}/></div>
        <strong key={count}>{count.toLocaleString()}</strong>
        <small>{description}</small>
      </Link>;
    })}
  </section>;
}

const actions = [
  [CloudUpload, "Upload Document", "Add a file or link", upload],
  [Users, "Find Faculty", "Search the directory", faculty + "?focus=1"],
  [Sparkles, "Ask NEXORA", "Find academic resources", assistant],
  [UserRoundPen, "Edit Profile", "Update your details", profilePath + "?edit=1"],
] as const;

export function QuickActions() {
  return <section className="dash-panel dash-quick">
    <h2>Quick Actions</h2>
    <div>{actions.map(([Icon, title, description, to]) =>
      <Link key={title} to={to}><Icon size={22}/><strong>{title}</strong><small>{description}</small></Link>
    )}</div>
  </section>;
}

function relative(stamp: string, now: Date) {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(stamp)) / 60000));
  if (minutes < 1) return "Just now";
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "short" });
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 1440) return format.format(-Math.floor(minutes / 60), "hour");
  return format.format(-Math.floor(minutes / 1440), "day");
}

export function RecentActivity({ items, retry, now }: Retry & { items?: Activity[] | null; now: Date }) {
  return <section className="dash-panel">
    <h2>Recent Activity</h2>
    {items === undefined ? <Loading rows={4}/> : !items ? <RetryPanel retry={retry}/> : !items.length ?
      <div className="dash-empty"><Clock3 size={26}/>Your recent activity will appear here as you use NEXORA.</div> :
      <ol className="dash-timeline">{items.map(event => {
        const [Icon, label, to] = events[event.activity_type];
        const caption = event.title ? (event.activity_type === "link" ? "Added link · " : "Uploaded · ") + event.title : label;
        const fullDate = new Date(event.created_at).toLocaleString();
        return <li key={event.id}>
          <Icon size={17}/>
          {to && (event.document_id || !["upload","link"].includes(event.activity_type)) ?
            <Link title={caption} to={to}>{caption}</Link> : <span>{caption}</span>}
          <time dateTime={event.created_at} title={fullDate} aria-label={fullDate}>{relative(event.created_at, now)}</time>
        </li>;
      })}</ol>}
  </section>;
}

export function documentFormat(doc: Resource) {
  if (doc.is_link) return "External link";
  if (doc.file_type?.includes("wordprocessingml")) return "DOCX";
  if (doc.file_type === "application/msword") return "DOC";
  return doc.file_type?.split("/").pop()?.toUpperCase() || "File";
}

export function DocumentIcon({ doc }: { doc: Resource }) {
  const Icon: LucideIcon = doc.is_link ? Link2 : doc.file_type?.startsWith("image/") ? Image :
    ["PDF", "DOC", "DOCX", "PLAIN"].includes(documentFormat(doc)) ? FileText : File;
  return <Icon size={19}/>;
}

export function RecentDocuments({ items, open, retry }: Retry & { items?: Resource[] | null; open: (id: number) => void }) {
  return <section className="dash-panel">
    <div className="dash-heading"><h2>Recent Documents</h2>
      <Link to={documents}>View all documents <ChevronRight size={15}/></Link>
    </div>
    {items === undefined ? <Loading rows={2}/> : !items ? <RetryPanel retry={retry}/> : !items.length ?
      <div className="dash-empty"><FolderOpen size={26}/>Upload your first document to get started.
        <Link to={upload}>Upload Document <ArrowUpRight size={15}/></Link></div> :
      <ul>{items.map(doc => <li className="dash-doc" key={doc.id}>
        <DocumentIcon doc={doc}/>
        <div><strong title={doc.title}>{doc.title}</strong><small>{documentFormat(doc)} · {doc.document_type || "Document"} · {new Date(doc.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</small></div>
        <button onClick={() => open(doc.id)} title={doc.title} aria-label={(doc.is_link ? "Visit " : "Download ") + doc.title}>
          {doc.is_link ? <><ExternalLink size={16}/>Visit</> : <><Download size={16}/>Download</>}
        </button>
      </li>)}</ul>}
  </section>;
}

export function AssistantShortcut() {
  return <section className="dash-shortcut">
    <Sparkles size={25}/>
    <div><h2>Need help finding something?</h2>
      <p>Ask NEXORA to find your documents, explore faculty information or access your profile.</p></div>
    <Link to={assistant}>Ask NEXORA <ArrowUpRight size={16}/></Link>
  </section>;
}
