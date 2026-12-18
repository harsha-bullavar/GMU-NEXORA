import {useEffect,useState,type FormEvent} from "react";
import {Link,useSearchParams} from "react-router";
import {Landmark,Plus,Search,ShieldCheck} from "lucide-react";
import {backendFetch} from "@/lib/apiClient";
import {useInstitution} from "../components/institutionContext";
import {Dialog,DialogContent,DialogDescription,DialogTitle} from "../components/ui/dialog";
import "../components/workspace.css";

type Department={id:string; name:string;code:string|null;description:string;active:boolean;created_at:string;updated_at:string;
  faculty:number;reviewers:number;approved:number;pending:number};
type Summary={departments:Department[];counts:{faculty:number;reviewers:number;inactive:number}};
type Member={user_id:string;department_id:string;name:string;full_name:string;active:boolean;enabled:boolean;reviewer:boolean;is_primary:boolean};
type Account={id:string;full_name:string;ref:string};
type EventRow={id:string;actor:string;action:string;name:string;target:string;destination_name:string;created_at:string};
type Page={items:Member[]|Account[]|EventRow[];more?:boolean};
const tabs={overview:"Overview",departments:"Departments",faculty:"Faculty Management",reviewers:"Reviewer Management",resources:"Academic Resources",audit:"Audit Logs"};
type Tab=keyof typeof tabs;
const actions={assign:"Assign faculty",restore:"Restore access",primary:"Make primary",revoke:"Revoke access",transfer:"Transfer",appoint:"Appoint reviewer",dismiss:"Revoke reviewer"};
type Choice={kind:"department";dept?:Department}|{kind:keyof typeof actions;user:string;name:string;dept?:Department};
const route=(tab:Tab)=>"/dashboard/admin?tab="+tab;
const date=(s:string)=>new Date(s).toLocaleString("en-IN");
function problem(e:unknown){
  const {status,message}=e as {status:number;message:string};
  return [400,403,404,409].includes(status)?message:"Administration unavailable. Check your connection and try again.";
}
export default function AdminPage(){
  const {admin,state,refresh}=useInstitution();
  const [params]=useSearchParams();
  const key=params.get("tab")||"overview";
  const tab=Object.hasOwn(tabs,key)?key as Tab:"overview";
  if(!admin) return <div className="ws-page"><div className="ws-empty ws-collection" role="status">
    {state==="checking"?"Checking access...":
      state==="expired"?<>Session expired. <Link to="/login">Sign in again</Link></>:
      state==="unavailable"?<>Access service unavailable. <button onClick={refresh}>Retry</button></>:
      <>University administrator access required. <button onClick={refresh}>Check access again</button></>}
    <Link to="/dashboard">Return to dashboard</Link></div></div>;
  return <div className="ws-page">
    <header className="ws-head"><div><h1><Landmark className="inline mr-2"/>Administration</h1>
      <p>GM University · Departments and institutional permissions</p></div></header>
    <nav className="ws-tabs" aria-label="Administration" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,10rem),1fr))"}}>
      {(Object.keys(tabs) as Tab[]).map(t=><Link key={t} aria-current={tab===t?"page":undefined} to={route(t)}>{tabs[t]}</Link>)}
    </nav>
    <Panel key={params.toString()} tab={tab} initial={params.get("department")||""}/>
  </div>;
}

function Panel({tab,initial}:{tab:Tab;initial:string}) {
  const {refresh,rejectAccess,departments:memberships,select}=useInstitution();
  const [summary,setSummary]=useState<Summary>();
  const [page,setPage]=useState<Page>();
  const [department,filter]=useState(initial);
  const [search,find]=useState("");
  const [accounts,lookup]=useState(false);
  const [offset,move]=useState(0);
  const [choice,choose]=useState<Choice>();
  const [error,fail]=useState("");
  const [notice,notify]=useState("");
  const [version,reload]=useState(0);
  const managing=tab==="faculty"||tab==="reviewers";
  const paged=managing||tab==="audit";
  const step=accounts?10:25;
  useEffect(()=>{
    const c=new AbortController();
    const options={signal:c.signal};
    setSummary(undefined);
    fail("");
    backendFetch("/admin/overview",options).then(result=>{if(!c.signal.aborted)setSummary(result);})
      .catch(e=>{
        if(c.signal.aborted)return;
        if(e.status===401||e.status===403)rejectAccess(e.status);
        else fail(problem(e));
      });
    return ()=>c.abort();
  },[version,rejectAccess]);
  useEffect(()=>{
    if(!paged||!summary)return;
    setPage(undefined);
    fail("");
    if(accounts&&search.trim().length<2)return;
    const c=new AbortController();
    const endpoint=accounts?"accounts":tab==="audit"?"audit":"memberships";
    const params=new URLSearchParams({search,department:accounts?"":department,offset:String(offset)});
    const timer=setTimeout(()=>backendFetch("/admin/"+endpoint+"?"+params,{signal:c.signal})
      .then(result=>{if(!c.signal.aborted)setPage(result);})
      .catch(e=>{
        if(c.signal.aborted)return;
        if(e.status===401||e.status===403)rejectAccess(e.status);
        else fail(problem(e));
      }),300);
    return ()=>{clearTimeout(timer);c.abort();};
  },[summary,tab,search,department,offset,accounts,paged,rejectAccess]);
  const departments=summary?.departments||[];
  const active=departments.filter(d=>d.active);
  const visible=departments.filter(d=>[d.name,d.code,d.description].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  const stats=summary?[
    ["Active departments",active.length],["Authorized faculty",summary.counts.faculty],["Reviewers",summary.counts.reviewers],
    ["Approved resources",departments.reduce((n,d)=>n+d.approved,0)],["Pending reviews",departments.reduce((n,d)=>n+d.pending,0)],
    ["Inactive memberships",summary.counts.inactive]]:[];
  const oversight=tab==="resources";
  function update(){reload(v=>v+1);refresh();}
  return <>
    {notice&&<p className="ws-collection" role="status">{notice}</p>}
    {(tab==="overview"||oversight)&&summary&&<div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
      {(oversight?stats.slice(3,5):stats).map(([label,n])=><div key={label} className="ws-collection"><strong className="block text-2xl text-[#f4e4b7]">{n}</strong>{label}</div>)}
    </div>}
    <section className="ws-collection min-w-0">
      {oversight && <div className="mb-4">
        <h2 className="text-xl text-[#f4e4b7]">University resource oversight</h2>
        <p>Totals include retained resources in inactive departments. File access requires active departmental membership.</p>
      </div>}
      <div className="ws-tools">
        <label><Search size={17}/><input aria-label="Search" maxLength={100} placeholder={accounts?"Name, exact College ID or UUID":"Search "+tabs[tab].toLowerCase()} value={search}
          onChange={e=>{find(e.target.value);move(0);}}/></label>
        {paged&&!accounts&&<select aria-label="Filter department" value={department} onChange={e=>{filter(e.target.value);move(0);}}>
          <option value="">All departments</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>}
        {tab==="departments"&&<button className="ws-primary" onClick={()=>choose({kind:"department"})}><Plus size={16}/>New department</button>}
        {tab==="faculty"&&<button className="ws-primary" onClick={()=>{lookup(!accounts);move(0);find("");setPage(undefined);}}>
          {accounts?"View memberships":"Find verified account"}</button>}
      </div>
      {error?<div role="alert" className="ws-error">{error}<button onClick={update}>Retry</button></div>:
        accounts&&search.trim().length<2?<p>Enter at least two characters to find a verified account.</p>:
        !summary||(paged&&!page)?<p role="status">Loading records…</p>:
        !paged?<div className="ws-grid">
          {!visible.length&&<p>No matching departments.</p>}
          {visible.map(d=><article key={d.id} className="ws-card [overflow-wrap:anywhere]">
            <header>{d.code||"Code unassigned"}<b>{d.active?"Active":"Inactive"}</b></header>
            <h2 className="font-semibold">{d.name}</h2>
            <p>{d.faculty} faculty · {d.reviewers} reviewers</p>
            <p>{d.approved} approved · {d.pending} pending</p>
            {d.pending>0&&!d.reviewers&&<p className="ws-warn">Reviewer needed</p>}
            {tab==="departments"&&<><p>{d.description}</p><small>Created {date(d.created_at)}<br/>Updated {date(d.updated_at)}</small></>}
            {oversight?<footer>
              {memberships.some(m=>m.id===d.id) && d.active &&
                <Link to="/dashboard/resources" onClick={()=>select(d.id)} className="text-sm underline">Open resources</Link>}
              {memberships.some(m=>m.id===d.id && m.reviewer) && d.active &&
                <Link to="/dashboard/resources?tab=pending" onClick={()=>select(d.id)} className="text-sm underline">Review queue</Link>}
              <Link className="text-sm underline" to={route("reviewers")+"&department="+d.id}>Manage reviewers</Link>
            </footer>:<footer><button onClick={()=>choose({kind:"department",dept:d})}>Edit details</button>
              <Link className="text-sm underline" to={route("faculty")+"&department="+d.id}>Memberships</Link></footer>}
          </article>)}
        </div>:page&&<>
          {!page.items.length?<p>No matching records.</p>:<div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-left text-sm [overflow-wrap:anywhere] [&_td]:p-3 [&_th]:p-3 [&_tr]:border-b [&_tr]:border-white/15">
              <thead className="text-[#f4e4b7]"><tr>{(accounts?["Verified account","Access"]:tab==="audit"?["Action","Scope","Actor / Time"]:["Faculty","Department","Permissions"]).map(h=><th key={h}>{h}</th>)}</tr></thead>
              <tbody>{page.items.map((row:Member|Account|EventRow)=>{
                if("actor" in row) return <tr key={row.id}><td>{row.action.replaceAll("_"," ")}</td>
                  <td>{row.name||"University"} {row.destination_name&&" → "+row.destination_name}<br/>{row.target}</td><td>{row.actor}<br/>{date(row.created_at)}</td></tr>;
                if("ref" in row) return <tr key={row.id}><td>{row.full_name} · {row.ref}</td><td><button className="ws-primary" onClick={()=>choose({kind:"assign",user:row.id,name:row.full_name})}>Assign</button></td></tr>;
                const dept=departments.find(d=>d.id===row.department_id);
                function action(kind:keyof typeof actions){
                  return <button className="underline min-h-10 text-[#f4e4b7]" onClick={()=>choose({kind,user:(row as Member).user_id,name:(row as Member).full_name,dept})}>{actions[kind]}</button>;
                }
                return <tr key={row.user_id+row.department_id}>
                  <td>{row.full_name}<br/><small>{row.user_id.slice(-8)}</small></td>
                  <td>{row.name} {row.is_primary&&"· Primary"}<br/>
                    <span className="bg-white/10 rounded-lg px-2">{!row.active?"Revoked":!row.enabled?"Department inactive":"Active"}</span></td>
                  <td><div className="flex flex-wrap items-center gap-3">
                    {row.reviewer?<span><ShieldCheck size={16} className="inline"/> Reviewer</span>:"Faculty"}
                    {tab==="reviewers"?row.active&&(row.reviewer?action("dismiss"):row.enabled&&action("appoint")):
                      row.active?<>{row.enabled&&!row.is_primary&&action("primary")}{action("transfer")}{action("revoke")}</>:row.enabled&&action("restore")}
                  </div></td></tr>;
              })}</tbody>
            </table></div>}
          <div className="flex gap-4 mt-4"><button disabled={!offset} onClick={()=>move(offset-step)}>Previous</button>
            <span>Page {offset/step+1}</span><button disabled={!(page.more??page.items.length===step)} onClick={()=>move(offset+step)}>Next</button></div>
        </>}
    </section>
    {choice&&<Editor choice={choice} departments={active} close={()=>choose(undefined)} saved={()=>{
      choose(undefined);notify("Changes saved and recorded in the audit log.");update();
    }}/>}
  </>;
}

function Editor({choice,departments,close,saved}:{choice:Choice;departments:Department[];close:()=>void;saved:()=>void}) {
  const {rejectAccess}=useInstitution();
  const [busy,setBusy]=useState(false);
  const [error,fail]=useState("");
  const d=choice.dept;
  const label=choice.kind==="department"?d?"Edit department":"Create department":actions[choice.kind];
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    setBusy(true);
    try {
      if(choice.kind==="department"){
        await backendFetch("/admin/departments"+(d?"/"+d.id:""),{method:d?"PUT":"POST",body:JSON.stringify({
          name:form.get("name"),code:form.get("code"),description:form.get("description"),active:form.has("active")
        })});
      } else {
        await backendFetch("/admin/memberships",{method:"POST",body:JSON.stringify({
          action:choice.kind,user:choice.user,department:d?.id||form.get("destination"),
          ...(choice.kind==="transfer"?{destination:form.get("destination"),confirm:form.has("confirm")}:{})
        })});
      }
      saved();
    }catch(e){
      const status=(e as {status?:number}).status;
      if(status===401||status===403) rejectAccess(status);
      else {setBusy(false);fail(problem(e));}
    }
  }
  return <Dialog open onOpenChange={v=>{if(!v&&!busy)close();}}><DialogContent className="ws-dialog">
    <DialogTitle>{label}</DialogTitle>
    <DialogDescription>{choice.kind==="department"?"Deactivation suspends departmental access and preserves records.":choice.name+" · "+(d?.name||"New membership")+" · "+choice.user.slice(-8)}</DialogDescription>
    <form onSubmit={save}>
      {choice.kind==="department"&&<>
        <label>Name<input name="name" required maxLength={100} defaultValue={d?.name}/></label>
        <label>Code<input name="code" required maxLength={20} defaultValue={d?.code||""}/></label>
        <label>Description<textarea name="description" maxLength={1000} defaultValue={d?.description}/></label>
        <label className="ws-choice"><input type="checkbox" name="active" defaultChecked={d?.active??true}/>Active department</label>
      </>}
      {(choice.kind==="assign"||choice.kind==="transfer")&&<label>Destination department<select name="destination" required defaultValue="">
        <option value="">Select department</option>{departments.filter(v=>v.id!==d?.id).map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}
      {(choice.kind==="transfer"||choice.kind==="revoke")&&<p>Access and reviewer rights in the original department end immediately. Contributions and pending reviews stay there.</p>}
      {choice.kind==="transfer"&&<label className="ws-choice"><input name="confirm" type="checkbox" required/>I confirm this transfer.</label>}
      {error&&<p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={close}>Cancel</button><button disabled={busy} className="ws-primary">{busy?"Saving…":label}</button></footer>
    </form>
  </DialogContent></Dialog>;
}
