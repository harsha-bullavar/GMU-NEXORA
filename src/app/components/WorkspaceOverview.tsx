import { Link } from "react-router";
import { ArrowUpRight, Bookmark, CalendarClock, FileText, Pin, UserRound } from "lucide-react";
import { useWorkspace, workspacePath, dueText, ReminderCheck, WorkspaceError } from "./WorkspaceContext";
import { Skeleton } from "./ui/skeleton";

export default function WorkspaceOverview() {
  const { summary, error, refresh, open } = useWorkspace();
  return <section className="dash-panel ws-summary">
    <div className="dash-heading"><h2>Workspace Overview</h2>
      <Link to={workspacePath("bookmarks")}>Open My Workspace <ArrowUpRight size={16}/></Link>
    </div>
    {error ? <WorkspaceError message={error} retry={refresh}/> : !summary ?
      <Skeleton className="h-16 bg-white/10 motion-reduce:animate-none"/> :
      <div className="ws-columns">
        <div>
          <header><Pin size={16}/>Pinned Resources
            <Link to={workspacePath("bookmarks") + "&pinned=1"}>View all</Link>
          </header>
          {summary.pinned.map(item => <button className="ws-mini" key={item.id} onClick={() => open(item)}>
            {item.kind === "Faculty" ? <UserRound size={17}/> : item.kind === "Quick note" ? <FileText size={17}/> : <Bookmark size={17}/>}
            <span><strong title={item.title}>{item.title}</strong><small>{item.kind}</small></span><ArrowUpRight size={16}/>
          </button>)}
          {!summary.pinned.length && <Link className="ws-hint" to={workspacePath("notes")}>Pin a bookmark or note to keep it handy.</Link>}
        </div>
        <div>
          <header><CalendarClock size={16}/>Upcoming Reminders
            <Link to={workspacePath("reminders")}>View all</Link>
          </header>
          {summary.reminders.map(item => <div key={item.id} className="ws-mini">
            <ReminderCheck item={item}/>
            <Link to={workspacePath("reminders",item.id)}><strong title={item.title}>{item.title}</strong>
              <small><span data-status={item.status}>{item.status}</span> · {dueText(item)} · {item.priority}</small>
            </Link>
          </div>)}
          {!summary.reminders.length && <Link className="ws-hint" to={workspacePath("reminders")}>No pending reminders. Schedule a task.</Link>}
        </div>
      </div>}
  </section>;
}
