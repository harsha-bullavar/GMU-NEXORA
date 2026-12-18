import { useEffect, useState, type FormEvent } from "react";
import { useBlocker } from "react-router";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { noteCategories, priorities, problem, taskCategories, useWorkspace, type Item } from "./WorkspaceContext";

type Props = { note: boolean; item?: Item; close: () => void };

function alreadyDue(date: string, time: string, zone: string) {
  if (!date) return false;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone, year:"numeric", month:"2-digit", day:"2-digit",
    hour:"2-digit", minute:"2-digit", hourCycle:"h23",
  }).formatToParts(new Date());
  const get = (key: string) => parts.find(p => p.type === key)?.value;
  const today = [get("year"),get("month"),get("day")].join("-");
  return date < today || (date === today && !!time && time <= get("hour") + ":" + get("minute"));
}

export default function WorkspaceEditor({ note, item, close }: Props) {
  const { save, busy } = useWorkspace();
  const [requestId] = useState(() => crypto.randomUUID());
  const [title,setTitle] = useState(item?.title ?? "");
  const [body,setBody] = useState((note ? item?.content : item?.description) || "");
  const [category,setCategory] = useState(item?.category || (note ? "General" : "Other"));
  const [label,setLabel] = useState(item?.color_label || "");
  const [pin,setPin] = useState(!!item?.is_pinned);
  const [date,setDate] = useState(item?.due_date || "");
  const [time,setTime] = useState(item?.due_time || "");
  const [priority,setPriority] = useState(item?.priority || "Medium");
  const zone = item?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [dirty,setDirty] = useState(false);
  const [error,setError] = useState("");
  const titleLimit = note ? 120 : 150;
  const bodyLimit = note ? 10000 : 2000;
  const confirmClose = () => !dirty || window.confirm("Discard your unsaved changes?");
  const cancel = () => { if (!busy && confirmClose()) close(); };
  const blocker = useBlocker(dirty && !busy);
  useEffect(() => {
    if (blocker.state === "blocked") {
      if (window.confirm("Discard your unsaved changes?")) blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  },[dirty]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError("Enter a title.");
    if (note && !body.trim()) return setError("Write something in your note.");
    if (!note && !date) return setError("Choose a due date.");
    const data = note ? {content:body, color_label:label || null, is_pinned:pin} :
      {description:body, priority, due_date:date, due_time:time || null, timezone:zone};
    try {
      await save((note ? "/notes" : "/reminders") + (item ? "/" + item.id : ""), item ? "PATCH" : "POST",
        {title,category,...data,...(!item && {request_id:requestId})}, note ? "Note saved" : "Reminder saved");
      close();
    } catch (reason) { setError(problem(reason)); }
  }

  return <Dialog open onOpenChange={open => { if (!open) cancel(); }}>
    <DialogContent className="ws-dialog">
      <DialogTitle>{note ? item ? "Edit Quick Note" : "Create Note" : item ? "Edit Reminder" : "Add Reminder"}</DialogTitle>
      <DialogDescription>{note ? "Only you can see this note." : "Leave time blank for an end-of-day deadline."}</DialogDescription>
      <form onSubmit={submit} onChange={() => setDirty(true)}>
        <label>Title<input required value={title} maxLength={titleLimit} onChange={e=>setTitle(e.target.value)} autoFocus/></label>
        <label>{note ? "Note content" : "Description (optional)"}
          <textarea required={note} rows={note ? 7 : 3} value={body} maxLength={bodyLimit} onChange={e=>setBody(e.target.value)}/>
          <small>{body.length} / {bodyLimit}</small>
        </label>
        {!note && <>
          <div className="ws-pair">
            <label>Due date<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
            <label>Due time (optional)<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
          </div>
          <small>Time zone · {zone}</small>
          {!item?.is_completed && alreadyDue(date,time,zone) && <p className="ws-warn">This deadline has passed. It will appear as overdue.</p>}
        </>}
        <div className="ws-pair">
          <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>
            {(note ? noteCategories : taskCategories).map(c=><option key={c}>{c}</option>)}
          </select></label>
          {note ? <label>Color label<select value={label} onChange={e=>setLabel(e.target.value)}>
            <option value="">None</option>{["Gold","Rose","Sage","Sky"].map(c=><option key={c}>{c}</option>)}
          </select></label> : <label>Priority<select value={priority} onChange={e=>setPriority(e.target.value)}>
            {priorities.map(c=><option key={c}>{c}</option>)}
          </select></label>}
        </div>
        {note && <label className="ws-choice"><input type="checkbox" className="ws-check" checked={pin} onChange={e=>setPin(e.target.checked)}/>Pin note</label>}
        {error && <p className="ws-warn" role="alert">{error}</p>}
        <footer><button type="button" onClick={cancel}>Cancel</button>
          <button className="ws-primary" disabled={busy}>{busy ? "Saving…" : note ? "Save note" : "Save reminder"}</button></footer>
      </form>
    </DialogContent>
  </Dialog>;
}
