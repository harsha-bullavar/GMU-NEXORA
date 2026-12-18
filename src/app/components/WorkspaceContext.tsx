import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Bookmark } from "lucide-react";
import { backendFetch, openOwnedDocument } from "@/lib/apiClient";
import "./workspace.css";

export type Tab = "bookmarks" | "notes" | "reminders";
export type Item = {
  id: string; title: string; category: string; kind?: string; document_id?: number; faculty_id?: string;
  is_pinned?: boolean; pinned_at?: string; is_archived?: boolean; content?: string; color_label?: string;
  created_at: string; updated_at: string; description?: string; priority?: string; is_completed?: boolean;
  due_date?: string; due_time?: string; due_at?: string; timezone?: string; deadline?: string; status?: string;
};
type Summary = {
  bookmarks: number; notes: number; pending: number; overdue: number; attention: number;
  next_change?: string; pinned: Item[]; reminders: Item[];
};
export const workspacePath = (tab: Tab, id?: string) => "/dashboard/workspace?tab=" + tab + (id ? "&item=" + id : "");
export const noteCategories = ["General","Academic","Research","Meeting","Project","Personal"];
export const taskCategories = ["Assignment","Examination","Project","Meeting","Personal","Other"];
export const priorities = ["High","Medium","Low"];
export function dueText(item: Item) {
  const date = new Date(item.due_date + "T12:00:00").toLocaleDateString("en-GB", { day:"numeric",month:"short",year:"numeric" });
  return item.due_time ? date + " · " + item.due_time + " " + item.timezone : date;
}
export function problem(error: unknown) {
  const { status, message } = error as {status?: number;message?: string};
  if (status === 401) return "Please sign in again.";
  if (status === 404) return "Item unavailable. Refresh to see your latest workspace.";
  if (status === 429) return "Please wait a minute before trying again.";
  if ((status === 400 || status === 409) && message) return message;
  return "Workspace unavailable. Check your connection and try again.";
}

export async function loadItems(tab: Tab, signal: AbortSignal) {
  const records: Item[] = [];
  while (!signal.aborted) {
    const page = await backendFetch("/" + tab + "?offset=" + records.length, {signal});
    records.push(...page.items);
    if (!page.items.length || records.length >= page.total) break;
  }
  return records;
}

type Workspace = {
  summary?: Summary; error: string; bookmarks?: Item[]; revision: number; busy: boolean;
  notify: (message: string) => void; refresh: () => void;
  save: (path: string, method: string, body: object | undefined, message: string) => Promise<void>;
  open: (resource: Item) => void;
};
const Context = createContext<Workspace | null>(null);
export const useWorkspace = () => useContext(Context)!;

export function WorkspaceProvider({children}: {children: ReactNode}) {
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const [revision, setRevision] = useState(0);
  const [summary, setSummary] = useState<Summary>();
  const [bookmarks, setBookmarks] = useState<Item[]>();
  const [error, setError] = useState("");
  const [toast, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const refresh = useCallback(() => setRevision(n=>n+1), []);
  const needBookmarks = /^\/dashboard\/(documents|faculty)(\/|$)/.test(pathname);

  useEffect(() => {
    const sync = typeof BroadcastChannel === "function" ? new BroadcastChannel("nexora-workspace") : null;
    channel.current = sync;
    if (sync) sync.onmessage = refresh;
    const visible = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", visible);
    return () => { sync?.close(); channel.current = null; document.removeEventListener("visibilitychange", visible); };
  }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError("");
    backendFetch("/workspace/overview", {signal}).then(data => {
      if (!signal.aborted) setSummary(data);
    }).catch(reason => {
      if (!signal.aborted) { setSummary(undefined); setError(problem(reason)); }
    });
    if (needBookmarks) loadItems("bookmarks",signal).then(rows => {
      if (!signal.aborted) setBookmarks(rows);
    }).catch(reason => {
      if (!signal.aborted) { setBookmarks(undefined); notify(problem(reason)); }
    });
    else setBookmarks(undefined);
    return () => controller.abort();
  }, [key, revision, needBookmarks]);

  useEffect(() => {
    if (!summary?.next_change) return;
    const delay = Date.parse(summary.next_change) - Date.now() + 500;
    const timer = setTimeout(refresh, Math.max(1000, Math.min(delay, 2147483647)));
    return () => clearTimeout(timer);
  }, [summary,refresh]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => notify(""), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  async function save(path: string, method: string, body: object | undefined, message: string) {
    if (lock.current) throw new Error();
    lock.current = true;
    setBusy(true);
    try {
      await backendFetch(path, {method, body: body && JSON.stringify(body)});
      refresh();
      channel.current?.postMessage("changed");
      window.dispatchEvent(new Event("workspace-change"));
      notify(message);
    } finally { lock.current = false; setBusy(false); }
  }

  async function open(item: Item) {
    if (item.kind === "Quick note") return navigate(workspacePath("notes",item.id));
    try {
      const { item: current } = await backendFetch("/bookmarks/" + item.id);
      if (current.faculty_id) navigate("/dashboard/faculty/" + current.faculty_id);
      else await openOwnedDocument(current.document_id);
    } catch (reason) { notify(problem(reason)); refresh(); }
  }

  return <Context.Provider value={{summary, error, bookmarks, revision, busy, notify, refresh, save, open}}>
    {children}
    {toast && <div className="ws-toast" role="status">{toast}</div>}
  </Context.Provider>;
}

export function BookmarkToggle({documentId, facultyId}: {documentId?: number; facultyId?: string}) {
  const { bookmarks, busy, save, notify, refresh } = useWorkspace();
  const saved = bookmarks?.find(b => facultyId ? b.faculty_id === facultyId : b.document_id === documentId);
  const label = saved ? "Remove bookmark" : "Add bookmark";
  return <button type="button" className="ws-toggle" aria-label={label} aria-pressed={!!saved} title={label}
    disabled={busy} onClick={async event => {
      event.preventDefault();
      event.stopPropagation();
      if (!bookmarks) { refresh(); notify("Refreshing bookmarks…"); return; }
      try {
        if (saved) await save("/bookmarks/" + saved.id,"DELETE",undefined,"Bookmark removed");
        else await save("/bookmarks","POST",facultyId ? {faculty_id:facultyId} : {document_id:documentId},"Bookmark saved");
      } catch (reason) { notify(problem(reason)); refresh(); }
    }}><Bookmark size={19} fill={saved ? "currentColor" : "none"}/></button>;
}

export function ReminderCheck({item}: {item: Item}) {
  const {save,busy,notify} = useWorkspace();
  return <input type="checkbox" className="ws-check" disabled={busy} checked={!!item.is_completed}
    aria-label={(item.is_completed ? "Reopen " : "Complete ") + item.title}
    onChange={async () => {
      try { await save("/reminders/" + item.id,"PATCH",{ is_completed: !item.is_completed },
        item.is_completed ? "Reminder reopened" : "Reminder completed"); }
      catch (reason) { notify(problem(reason)); }
    }}/>;
}

export function WorkspaceError({message, retry}: {message: string;retry:()=>void}) {
  return <div role="alert" className="ws-error">{message} {message === "Please sign in again." ?
    <Link to="/login">Sign in</Link> : <button onClick={retry}>Retry</button>}</div>;
}
