import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Archive, ArchiveRestore, ArrowUpRight, Bookmark, CalendarClock, Check, Copy, FileText,
  Link2, NotebookPen, Pencil, Pin, PinOff, Plus, Search, Trash2, UserRound } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { Skeleton } from "../components/ui/skeleton";
import { dueText, loadItems, noteCategories, priorities, problem, ReminderCheck, taskCategories,
  useWorkspace, workspacePath, WorkspaceError, type Item, type Tab } from "../components/WorkspaceContext";
import WorkspaceEditor from "../components/WorkspaceEditor";

const tabs = [
  ["bookmarks","Bookmarks",Bookmark],
  ["notes","Quick Notes",NotebookPen],
  ["reminders","Reminders",CalendarClock],
] as const;
const filters = {
  bookmarks:["All","Documents","Faculty","External Links","Pinned"],
  notes:["All Notes","Pinned Notes","Archived Notes"],
  reminders:["All","Today","Upcoming","Overdue","Completed"],
};
const sorts = {
  bookmarks:["Recently bookmarked","Oldest first","Alphabetical"],
  notes:["Recently updated","Alphabetical"],
  reminders:["Nearest deadline","Priority","Recently created"],
};
const formatDate = (stamp: string) => new Date(stamp).toLocaleString("en-GB", {dateStyle:"medium",timeStyle:"short"});

function relative(item: Item, now: number) {
  if (item.is_completed) return "Completed";
  const delta = Date.parse(item.deadline!) - now;
  const minutes = Math.ceil(Math.abs(delta) / 60000);
  const [value,unit] = minutes >= 1440 ? [Math.floor(minutes / 1440),"d"] : minutes >= 60 ?
    [Math.floor(minutes / 60),"h"] : [minutes,"min"];
  return item.status + " · " + value + unit + (delta > 0 ? " left" : " ago");
}

export default function WorkspacePage() {
  const [params] = useSearchParams();
  const tab = tabs.find(([key]) => key === params.get("tab"))?.[0] || "bookmarks";
  const {summary,error,refresh} = useWorkspace();
  return <div className="ws-page">
    <header className="ws-head">
      <div><h1>My Workspace</h1><p>Organize your academic resources, personal notes and upcoming reminders in one place.</p></div>
      {summary && <dl>{([["Bookmarks",summary.bookmarks],["Notes",summary.notes],["Pending",summary.pending],["Overdue",summary.overdue]] as const)
        .map(([title,count])=><div key={title}><dt>{title}</dt><dd>{count}</dd></div>)}</dl>}
    </header>
    <nav className="ws-tabs" aria-label="Workspace sections">
      {tabs.map(([key,label,Icon])=><Link key={key} to={workspacePath(key)} aria-current={tab===key ? "page" : undefined}>
        <Icon size={18}/>{label}</Link>)}
    </nav>
    {error ? <WorkspaceError message={error} retry={refresh}/> : !summary ?
      <Skeleton className="h-44 bg-white/10 motion-reduce:animate-none"/> :
      <Collection key={params.toString()} tab={tab} target={params.get("item")} pinned={tab==="bookmarks" && params.has("pinned")}/>}
  </div>;
}

function Collection({tab,target,pinned}: {tab: Tab;target:string|null;pinned:boolean}) {
  const {revision,refresh,busy,notify,save,open} = useWorkspace();
  const notes = tab === "notes", tasks = tab === "reminders";
  const [records,setRecords] = useState<Item[]>();
  const [error,setError] = useState("");
  const [search,setSearch] = useState("");
  const [category,setCategory] = useState("");
  const [filter,setFilter] = useState(pinned ? "Pinned" : filters[tab][0]);
  const [sort,setSort] = useState(sorts[tab][0]);
  const [editor,setEditor] = useState<{item?: Item}>();
  const [remove,setRemove] = useState<Item>();
  const [now,setNow] = useState(Date.now);
  const [selected,setSelected] = useState(target);
  const create = notes ? "Create Note" : "Add Reminder";

  useEffect(() => {
    if (!tasks) return;
    const timer = setInterval(()=>setNow(Date.now()),60000);
    return () => clearInterval(timer);
  },[tasks]);

  useEffect(() => {
    setError("");
    const controller = new AbortController();
    const {signal} = controller;
    Promise.all([loadItems(tab,signal), pinned ? loadItems("notes",signal) : Promise.resolve([] as Item[])]).then(([rows,extra])=>{
      if (signal.aborted) return;
      setRecords([...rows,...extra.filter(n=>n.is_pinned && !n.is_archived).map(n=>({...n,kind:"Quick note"}))]);
      setNow(Date.now());
    }).catch(reason => { if (!signal.aborted) {setRecords(undefined); setError(problem(reason));} });
    return () => controller.abort();
  },[tab,revision,pinned]);

  useEffect(() => {
    if (!selected || !records) return;
    const row = records.find(r=>r.id===selected);
    setSelected(null);
    if (!row) {notify("This resource is no longer available.");return;}
    if (row.is_archived) setFilter("Archived Notes");
    if (notes || tasks) setEditor({item:row});
    else document.getElementById("item-"+row.id)?.focus();
  },[selected,records,notes,tasks,notify]);

  const visible = useMemo(() => (records || []).filter(item=>{
    if (item.kind === "Quick note" && filter !== "Pinned") return false;
    if (notes && !!item.is_archived !== (filter === "Archived Notes")) return false;
    if ((filter === "Pinned" || filter === "Pinned Notes") && !item.is_pinned) return false;
    if (filter === "Documents" && item.kind !== "Document") return false;
    if (filter === "External Links" && item.kind !== "External link") return false;
    if (filter === "Faculty" && item.kind !== "Faculty") return false;
    if (tasks && filter !== "All" && item.status !== (filter === "Today" ? "Due Today" : filter)) return false;
    if (category && item.category !== category) return false;
    return [item.title,item.content,item.category,item.description,item.kind].join(" ").toLowerCase().includes(search.trim().toLowerCase());
  }).sort((a,b)=>{
    const pin = Number(!!b.is_pinned) - Number(!!a.is_pinned);
    if (pin) return pin;
    if (sort === "Alphabetical") return a.title.localeCompare(b.title);
    if (sort === "Recently updated") return Date.parse(b.updated_at)-Date.parse(a.updated_at);
    if (sort === "Priority") {
      const priority = priorities.indexOf(a.priority!) - priorities.indexOf(b.priority!);
      if (priority) return priority;
    }
    if (sort === "Nearest deadline" || sort === "Priority") return Date.parse(a.deadline!) - Date.parse(b.deadline!);
    const newest = Date.parse(b.created_at)-Date.parse(a.created_at);
    return sort === "Oldest first" ? -newest : newest;
  }),[records,notes,tasks,filter,sort,category,search]);

  async function change(item: Item, data: object | undefined, message: string) {
    try {
      await save("/"+tab+"/"+item.id,data ? "PATCH" : "DELETE",data,message);
      setRemove(undefined);
    } catch (reason) {notify(problem(reason));}
  }
  async function copy(item: Item) {
    try {await navigator.clipboard.writeText(item.content!);notify("Note copied");}
    catch {notify("Clipboard unavailable. Open the note to select its text.");}
  }

  return <section className="ws-collection">
    <div className="ws-tools">
      <label><Search size={17}/><input aria-label="Search workspace" type="search" placeholder={notes ? "Search notes…" : tasks ? "Search reminders…" : "Search bookmarks…"}
        value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <select aria-label="Filter" value={filter} onChange={e=>setFilter(e.target.value)}>
        {filters[tab].map(f=><option key={f}>{f}</option>)}
      </select>
      {(notes || tasks) && <select aria-label="Filter category" value={category} onChange={e=>setCategory(e.target.value)}>
        <option value="">All categories</option>{(notes?noteCategories:taskCategories).map(c=><option key={c}>{c}</option>)}
      </select>}
      <select aria-label="Sort" value={sort} onChange={e=>setSort(e.target.value)}>
        {sorts[tab].map(s=><option key={s}>{s}</option>)}
      </select>
      {(notes || tasks) && !!records?.length && <button className="ws-primary" onClick={()=>setEditor({})}><Plus size={17}/>{create}</button>}
    </div>

    {error ? <WorkspaceError message={error} retry={refresh}/> : !records ?
      <Skeleton className="h-48 bg-white/10 motion-reduce:animate-none"/> :
      !visible.length ? <div className="ws-empty">
        {tasks ? <CalendarClock/> : notes ? <NotebookPen/> : <Bookmark/>}
        {records.length ? <>
          <h2>No matches</h2><button onClick={()=>{setSearch("");setCategory("");setFilter(filters[tab][0]);}}>Clear filters</button>
        </> : <>
          <h2>{notes ? "Capture your first idea." : tasks ? "No upcoming reminders." : "No bookmarks yet."}</h2>
          <p>{notes ? "Create a personal note to keep your academic thoughts organized." : tasks ?
            "Schedule an academic deadline or personal task." : "Save important documents and faculty profiles for quick access."}</p>
          {notes || tasks ? <button className="ws-primary" onClick={()=>setEditor({})}><Plus size={17}/>{create}</button> :
            <div><Link to="/dashboard/documents">Browse Documents</Link><Link to="/dashboard/faculty">Explore Faculty</Link></div>}
        </>}
      </div> : <div className="ws-grid">
        {visible.map(item=>{
          const pinnedNote = item.kind === "Quick note";
          const Icon = item.faculty_id ? UserRound : item.kind === "External link" ? Link2 : notes || pinnedNote ? NotebookPen : FileText;
          const pinTitle = item.is_pinned ? "Unpin" : "Pin";
          const archiveTitle = item.is_archived ? "Restore" : "Archive";
          const launch = () => notes || tasks ? setEditor({item}) : open(item);
          return <article key={item.id} data-color={item.color_label} className={"ws-card" + (item.is_completed ? " ws-done" : "")}>
            <header>
              {tasks ? <ReminderCheck item={item}/> : <Icon size={19}/>}
              <span>{item.kind || item.category}</span>
              {tasks ? <b data-priority={item.priority}>{item.priority}</b> : !pinnedNote &&
                <button title={pinTitle} aria-label={pinTitle} aria-pressed={!!item.is_pinned} disabled={busy}
                  onClick={()=>change(item,{is_pinned:!item.is_pinned}, item.is_pinned ? "Unpinned" : "Pinned")}>
                  {item.is_pinned ? <Pin size={17} fill="currentColor"/> : <Pin size={17}/>}
                </button>}
            </header>
            <button className="ws-title" id={"item-"+item.id} onClick={launch}>{item.title}</button>
            {notes || tasks ? <p className="ws-preview">{notes ? item.content : item.description}</p> : <p>{item.category}</p>}
            {tasks && <strong data-status={item.status}>{relative(item,now)}</strong>}
            <small>{tasks ? dueText(item) : notes || pinnedNote ? "Updated " + formatDate(item.updated_at) : "Saved " + formatDate(item.created_at)}</small>
            <footer>
              <button onClick={launch}>{notes || tasks ? <><Pencil size={16}/>Edit</> : <><ArrowUpRight size={16}/>Open</>}</button>
              {notes && <>
                <button title="Copy" aria-label="Copy note" onClick={()=>copy(item)}><Copy size={16}/></button>
                <button title={archiveTitle} aria-label={archiveTitle} disabled={busy} onClick={()=>change(item,{is_archived:!item.is_archived},item.is_archived ? "Note restored" : "Note archived")}>
                  {item.is_archived ? <ArchiveRestore size={16}/> : <Archive size={16}/>}
                </button>
              </>}
              {!pinnedNote && <button disabled={busy} aria-label={notes||tasks ? "Delete" : "Remove bookmark"} title={notes||tasks ? "Delete" : "Remove bookmark"}
                onClick={()=>setRemove(item)}>{notes || tasks ? <Trash2 size={16}/> : <><Bookmark size={16}/>Remove</>}</button>}
            </footer>
          </article>;
        })}
      </div>}
    {editor && <WorkspaceEditor item={editor.item} note={notes} close={()=>setEditor(undefined)}/>}
    {remove && <Dialog open onOpenChange={v=>{if (!v && !busy) setRemove(undefined);}}>
      <DialogContent className="ws-dialog">
        <DialogTitle>{notes ? "Delete note?" : tasks ? "Delete reminder?" : "Remove bookmark?"}</DialogTitle>
        <DialogDescription>{notes || tasks ? "This permanently deletes the selected item." : "The original resource will remain available."}</DialogDescription>
        <footer><button disabled={busy} onClick={()=>setRemove(undefined)}>Cancel</button>
          <button disabled={busy} className="ws-primary" onClick={()=>change(remove,undefined,notes ? "Note deleted" : tasks ? "Reminder deleted" : "Bookmark removed")}>
            {notes || tasks ? "Delete permanently" : "Remove"}
          </button></footer>
      </DialogContent>
    </Dialog>}
  </section>;
}
