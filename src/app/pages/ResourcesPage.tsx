import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowUpRight, Download, Library, Link2, FileText, Plus, Search } from "lucide-react";
import { useInstitution } from "../components/institutionContext";
import { backendFetch } from "@/lib/apiClient";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import "../components/workspace.css";

const tabs = {directory:"Department Resources",mine:"My Contributions",pending:"Pending Reviews"};
type Tab = keyof typeof tabs;
type Resource = {
  id:string; title:string; description:string; contributor:string; category:string; department:string;
  department_id:string; semester:number; subject:string; academic_year:string; tags:string; status:string; revision:string;
  published_at:string|null; updated_at:string; feedback?:string; external:boolean;
};
type Data = {
  departments:{id:string;name:string;faculty:number;reviewer:boolean}[]; categories:string[];
  items:Resource[]; counts:Record<Tab,number>;
};
const path="/dashboard/resources";
const href=(tab:Tab,id?:string)=>path+"?tab="+tab+(id?"&item="+id:"");
const failure="Could not load academic resources. Check your connection or sign in again.";

function useResources(tab:Tab,summary=false) {
  const {current,ready,failed}=useInstitution();
  const [params]=useSearchParams();
  const scope=tab==="pending" && params.get("scope")==="all"?undefined:current?.id;
  const [version,reload]=useState(0);
  const [data,setData]=useState<Data>();
  const [error,setError]=useState("");
  useEffect(()=>{
    if(!ready) return;
    const controller=new AbortController();
    const {signal}=controller;
    async function load() {
      setError("");
      setData(undefined);
      try {
        const url="/resources?tab="+tab+(scope?"&department="+scope:"")+(summary?"&summary=1":"");
        const result:Data=await backendFetch(url,{signal});
        while(!summary && result.items.length<result.counts[tab]) {
          const next:Data=await backendFetch(url+"&offset="+result.items.length,{signal});
          if(!next.items.length) break;
          result.items.push(...next.items);
        }
        if(!signal.aborted) setData(result);
      } catch(e) {
        if(!signal.aborted) setError((e as {status?:number}).status===403?"Department or reviewer access changed. Refresh to check your permissions.":failure);
      }
    }
    load();
    return ()=>controller.abort();
  },[tab,summary,version,scope,current?.reviewer,ready]);
  if(failed) return {data:undefined,error:failure,refresh:()=>location.reload()};
  return {data,error,refresh:()=>reload(n=>n+1)};
}

export function ResourceSummary() {
  const {current}=useInstitution();
  return <ScopedSummary key={current?.id}/>;
}
function ScopedSummary(){
  const {data,error,refresh}=useResources("directory",true);
  return <section className="dash-panel ws-summary">
    <div className="dash-heading"><h2>Academic Resources {data && "· "+data.counts.directory}</h2>
      <Link to={path}>Browse <ArrowUpRight size={16}/></Link></div>
    {error?<button onClick={refresh}>{error} Retry</button>:!data?<p role="status">Loading resources…</p>:<>
      {data.departments[0] && <div className="flex flex-wrap gap-4 text-sm text-[#f4e4b7] mb-2">
        <Link to="/dashboard/faculty?scope=department">{data.departments[0].faculty} directory faculty</Link>
        <Link to={href("mine")}>{data.counts.mine} my contributions</Link>
      </div>}
      {data.departments.some(d=>d.reviewer) && <Link className="text-[#f4e4b7]" to={href("pending")}>{data.counts.pending} pending reviews</Link>}
      {data.items.map(r=><Link className="ws-mini" key={r.id} to={href("directory",r.id)}>
        <Library size={16}/><span className="truncate">{r.title}</span><small>{r.subject}</small></Link>)}
      {!data.items.length && <p>No published resources available yet.</p>}
    </>}
  </section>;
}

async function openResource(item:Resource,download=false) {
  const token=localStorage.getItem("nexora_token");
  if(!token) throw Error();
  const response=await fetch((import.meta.env.VITE_API_URL||"")+"/api/resources/"+item.id+"/download",{
    headers:{Authorization:"Bearer "+token},redirect:"error",cache:"no-store"
  });
  if(!response.ok) throw Error();
  const link=document.createElement("a");
  link.target="_blank";
  link.rel="noopener noreferrer";
  if(response.headers.get("content-type")?.startsWith("application/json")) {
    const url=new URL((await response.json()).url);
    if(url.protocol!=="https:" || url.username || url.password) throw Error();
    link.href=url.href;
  } else {
    const blob=await response.blob();
    if(blob.type!=="application/pdf") throw Error();
    link.href=URL.createObjectURL(blob);
    if(download) link.download="academic-resource.pdf";
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  }
  link.click();
}

type Action="create"|"edit"|"submit"|"approve"|"reject"|"delete";
const labels={create:"Save draft",edit:"Save changes",submit:"Submit for review",approve:"Approve",reject:"Reject",delete:"Delete draft"};
type Selection={action:Action;item?:Resource};

function Editor({selection,data,close,done}:{selection:Selection;data:Data;close:()=>void;done:(message:string)=>void}) {
  const {item,action}=selection;
  const editing=action==="edit" || action==="create";
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const file=form.get("file") as File|null;
    if(!file?.name) form.delete("file");
    else if(file.size>10485760 || form.get("url")) return setError("Choose one PDF up to 10 MiB or one link.");
    setBusy(true);
    try {
      const suffix=item?"/"+item.id:"";
      const transition=["approve","reject","submit"].includes(action);
      await backendFetch("/resources"+suffix+(transition?"/"+action:""),{
        method:action==="delete"?"DELETE":action==="edit"?"PUT":"POST",
        body:editing?form:JSON.stringify({
          ...Object.fromEntries(form),
          revision:action==="approve"||action==="reject"?item?.revision:undefined
        })
      });
      done({create:"Draft saved.",edit:"Changes saved.",submit:"Submitted for review.",approve:"Resource published.",reject:"Returned to contributor.",delete:"Draft deleted."}[action]);
    } catch(e) {
      const problem=e as {status:number;message:string};
      setError([400,403,404,409].includes(problem.status)?problem.message:"Action failed. Refresh and try again.");
      setBusy(false);
    }
  }
  return <Dialog open onOpenChange={open=>{if(!open&&!busy)close();}}>
    <DialogContent className="ws-dialog">
      <DialogTitle>{action==="create"?"New academic resource":labels[action]}</DialogTitle>
      <DialogDescription>{item?.title||"Only submit materials you have permission to share."}</DialogDescription>
      <form onSubmit={save}>
        {editing && <>
          <label>Resource title<input name="title" required maxLength={160} defaultValue={item?.title}/></label>
          <label>Description<textarea name="description" maxLength={3000} defaultValue={item?.description}/></label>
          <label>Department<select name="department_id" defaultValue={item?.department_id}>
            {data.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
          <label>Subject<input name="subject" required maxLength={100} defaultValue={item?.subject}/></label>
          <div className="grid grid-cols-2 gap-3">
            <label>Semester<input name="semester" required type="number" min="1" max="12" defaultValue={item?.semester}/></label>
            <label>Academic year<input name="academic_year" required placeholder="2025-26" pattern="[0-9]{4}-[0-9]{2}" defaultValue={item?.academic_year}/></label>
          </div>
          <label>Category<select name="category" defaultValue={item?.category}>{data.categories.map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Tags<input name="tags" placeholder="Separate with commas" maxLength={250} defaultValue={item?.tags}/></label>
          <label>PDF (up to 10 MiB)<input name="file" type="file" accept=".pdf,application/pdf"/></label>
          <label>Or external HTTPS link<input type="url" name="url" pattern="https://.+" maxLength={2048}/></label>
          {item && <small>Leave both blank to keep the current {item.external?"link":"PDF"}.</small>}
        </>}
        {(action==="approve" || action==="reject") && <label>Review comments {action==="reject"?"(required)":"(optional)"}
          <textarea name="comment" required={action==="reject"} maxLength={1500}/></label>}
        {action==="submit" && <p>Department reviewers will see this resource. Approval publishes it to department members.</p>}
        {action==="delete" && <p>This permanently deletes the draft and its attachment.</p>}
        {error && <p role="alert" className="ws-warn">{error}</p>}
        <footer><button type="button" disabled={busy} onClick={close}>Cancel</button>
          <button className="ws-primary" disabled={busy}>{busy?"Saving…":labels[action]}</button></footer>
      </form>
    </DialogContent>
  </Dialog>;
}

export default function ResourcesPage() {
  const {current}=useInstitution();
  const [params]=useSearchParams();
  const tab=params.get("tab");
  return <Repository key={String(current?.id)+current?.reviewer+params.toString()} tab={tab==="mine"||tab==="pending"?tab:"directory"} focus={params.get("item")}/>;
}

function Repository({tab,focus}:{tab:Tab;focus:string|null}) {
  const {data,error,refresh}=useResources(tab);
  const {refresh:refreshAccess}=useInstitution();
  const [params]=useSearchParams();
  const allReviews=tab==="pending" && params.get("scope")==="all";
  const [selected,select]=useState<Selection>();
  const [message,notify]=useState("");
  const [search,setSearch]=useState("");
  const [oldest,setOldest]=useState(false);
  const [filters,setFilters]=useState({department:"",category:"",subject:""});
  const fields=["department","category","subject"] as const;
  const items=(data?.items||[]).filter(r=>(!focus||focus===r.id) &&
    fields.every(k=>!filters[k]||r[k]===filters[k]) &&
    [r.title,r.description,r.contributor,r.tags,r.academic_year,...fields.map(k=>r[k])].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a,b)=>(oldest?1:-1)*(a.published_at||a.updated_at).localeCompare(b.published_at||b.updated_at));
  const reviewer=data?.departments.some(d=>d.reviewer);
  function open(r:Resource,download=false) {
    openResource(r,download).catch(()=>notify("Unable to open this resource. Refresh to check your access."));
  }
  return <div className="ws-page">
    <header className="ws-head"><div><h1>Academic Resources</h1><p>{allReviews?"Pending reviews across your assigned reviewer departments.":"Explore teaching materials shared by your department."}</p></div>
      {!allReviews && !!data?.departments.length && <button className="ws-primary" onClick={()=>select({action:"create"})}><Plus size={17}/>New contribution</button>}
    </header>
    <nav className="ws-tabs" aria-label="Resource views" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,12rem),1fr))"}}>
      {(Object.keys(tabs) as Tab[]).filter(t=>t!=="pending"||reviewer).map(t=>
        <Link key={t} to={allReviews && t==='pending'?href(t)+'&scope=all':href(t)} aria-current={tab===t?"page":undefined}>{tabs[t]} {data?.counts[t]}</Link>)}
    </nav>
    {message && <p role="status" className="rounded-xl bg-[#351d28] p-3 text-[#f4e4b7]">{message}</p>}
    {error?<div role="alert" className="ws-error">{error}<button onClick={refresh}>Retry</button></div>:!data?
      <p role="status" className="ws-collection">Loading resources…</p>:
    <section className="ws-collection">
      {focus?<Link className="inline-block mb-4 underline" to={href(tab)}>View all · {tabs[tab]}</Link>:
      <div className="ws-tools">
        <label><Search size={17}/><input aria-label="Search resources" placeholder="Title, contributor, tags…" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        {fields.map(k=><select key={k} aria-label={k} value={filters[k]} onChange={e=>setFilters({...filters,[k]:e.target.value})}>
          <option value="">All {k==="category"?"categories":k+"s"}</option>
          {[...new Set(data.items.map(r=>r[k]))].sort().map(value=><option key={value}>{value}</option>)}
        </select>)}
        <select aria-label="Date order" onChange={e=>setOldest(e.target.value==="old")}><option>Newest first</option><option value="old">Oldest first</option></select>
      </div>}
      {!items.length && <div className="ws-empty"><Library/><h2>{!data.departments.length?"Department membership required":focus?"Resource unavailable":"No matching resources"}</h2>
        <p>{!data.departments.length?"Ask your local administrator to assign your department.":tab==="pending"?"No submissions match this view.":"Check your filters or return later."}</p></div>}
      <div className="ws-grid">{items.map(r=><article key={r.id} className="ws-card [overflow-wrap:anywhere]">
        <header>{r.external?<Link2 size={16}/>:<FileText size={16}/>}{r.category}<b>{r.status}</b></header>
        <h2 className="font-semibold">{r.title}</h2>
        <p>{r.contributor || "Faculty"} · {r.department}</p>
        <strong>{r.subject} · Sem {r.semester} · {r.academic_year}</strong>
        {r.description && <p className="whitespace-pre-wrap">{r.description}</p>}
        {r.tags && <small>{r.tags}</small>}
        <small>{r.published_at?"Published":"Updated"} {new Date(r.published_at||r.updated_at).toLocaleDateString("en-IN")}</small>
        {r.feedback && <p>Latest review · {r.feedback}</p>}
        <footer>
          <button onClick={()=>open(r)}>View {r.external?"link":"PDF"}<ArrowUpRight size={15}/></button>
          {!r.external && <button onClick={()=>open(r,true)}><Download size={15}/>Download</button>}
          {tab==="mine" && ["draft","rejected"].includes(r.status) && <>
            <button onClick={()=>select({item:r,action:"edit"})}>Edit</button>
            <button onClick={()=>select({item:r,action:"submit"})}>{r.status==="draft"?"Submit":"Resubmit"}</button>
            {r.status==="draft" && <button onClick={()=>select({item:r,action:"delete"})}>Delete</button>}
          </>}
          {tab==="pending" && <>
            <button onClick={()=>select({item:r,action:"approve"})}>Approve</button>
            <button onClick={()=>select({item:r,action:"reject"})}>Reject</button>
          </>}
        </footer>
      </article>)}</div>
      {selected && <Editor selection={selected} data={data} close={()=>select(undefined)} done={text=>{select(undefined);notify(text);refresh();refreshAccess();}}/>}
    </section>}
  </div>;
}
