import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Search, X, LoaderCircle, UserRound, ArrowUpRight } from "lucide-react";
import { backendFetch } from "@/lib/apiClient";
import { documentFormat, DocumentIcon, type Resource } from "./DashboardSections";

type Person = { id: string; name: string; role: string; department: string };
type Results = { documents: Resource[]; faculty: Person[] };
type Props = { open: (id: number) => void; expire: () => void; revision: number };

export default function DashboardSearch({ open, expire, revision }: Props) {
  const [compact, setCompact] = useState(() => window.matchMedia("(max-width: 640px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const update = () => setCompact(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [term, setTerm] = useState("");
  const [visible, setVisible] = useState(false);
  const [data, setData] = useState<Results>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const q = term.trim();
  const expanded = visible && !!q;

  useEffect(() => {
    setActive(0);
    setData(undefined);
    setError("");
    if (!expanded) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await backendFetch("/dashboard/search?q=" + encodeURIComponent(q), { signal: controller.signal });
        if (!controller.signal.aborted) setData(result);
      } catch (reason) {
        if (controller.signal.aborted) return;
        const status = (reason as { status?: number }).status;
        if (status === 401) return expire();
        setError(status === 429 ? "Please wait a minute before searching again." :
          status === 400 ? "Enter a name, title or keyword." : "Search is unavailable.");
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [q, expanded, retry, revision, expire]);

  const items = [
    ...(data?.documents || []).map(doc => ({
      group: "Documents", title: doc.title, detail: documentFormat(doc) + " · " + (doc.document_type || "Document"),
      icon: <DocumentIcon doc={doc}/>, action: () => open(doc.id),
    })),
    ...(data?.faculty || []).map(person => ({
      group: "Faculty", title: person.name || "Faculty member", icon: <UserRound size={18}/>,
      detail: [person.role, person.department].filter(Boolean).join(" · "),
      action: () => navigate("/dashboard/faculty/" + person.id),
    })),
  ];

  function select(index: number) {
    if (!items[index]) return;
    setVisible(false);
    items[index].action();
  }
  useEffect(() => {
    if (expanded) document.getElementById("dash-result-" + active)?.scrollIntoView({ block: "nearest" });
  }, [active, expanded]);

  return <div className="dash-search" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setVisible(false);
  }} onKeyDown={e => {
    if (e.key === "Escape") { input.current?.focus(); setVisible(false); }
  }}>
    <div className="dash-input">
      <Search size={20} aria-hidden/>
      <input type="text" ref={input} maxLength={100} value={term} autoComplete="off"
        aria-label="Search documents and faculty" role="combobox" aria-expanded={expanded}
        aria-controls={expanded ? "dashboard-results" : undefined} aria-autocomplete="list"
        aria-activedescendant={expanded && items[active] ? "dash-result-" + active : undefined}
        placeholder={compact ? "Search files and faculty?" : "Search documents, faculty and academic resources..."}
        onFocus={() => setVisible(true)} onChange={e => { setTerm(e.target.value); setVisible(true); }}
        onKeyDown={e => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setVisible(true);
            if (items.length) setActive(i => (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length);
          }
          if (e.key === "Enter" && expanded && !e.nativeEvent.isComposing) select(active);
        }}/>
      {expanded && !data && !error && <LoaderCircle size={18} className="motion-safe:animate-spin"/>}
      {term && <button aria-label="Clear search" onClick={() => { setTerm(""); input.current?.focus(); }}><X size={19}/></button>}
    </div>
    {expanded && <div className="dash-results">
      {error ? <p role="alert">{error} <button className="underline" onClick={() => setRetry(n => n + 1)}>Retry</button></p> :
        !data ? <p role="status">Searching…</p> : !items.length && <p role="status">No matches. Try a shorter title or department.</p>}
      <div role="listbox" id="dashboard-results" aria-label="Search results">
        {items.map((item, index) => <div key={index} role="presentation">
          {item.group !== items[index - 1]?.group && <div className="dash-group">{item.group}</div>}
          <button id={"dash-result-" + index} role="option" tabIndex={-1} aria-selected={index === active}
            onMouseDown={e => e.preventDefault()} onClick={() => select(index)} onMouseMove={() => setActive(index)}>
            {item.icon}<span><strong title={item.title}>{item.title}</strong><small>{item.detail}</small></span><ArrowUpRight size={15}/>
          </button>
        </div>)}
      </div>
      {!!items.length && <div className="dash-search-footer">
        {!!data?.documents.length && <button onClick={() => navigate("/dashboard/documents")}>View all documents</button>}
        {!!data?.faculty.length && <button onClick={() => navigate("/dashboard/faculty")}>View all faculty</button>}
      </div>}
    </div>}
  </div>;
}
