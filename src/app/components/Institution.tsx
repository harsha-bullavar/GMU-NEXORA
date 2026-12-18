import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, Link } from "react-router";
import { Landmark } from "lucide-react";
import { backendFetch } from "@/lib/apiClient";
import { Institution, useInstitution, type Access, type AccessState, type Department } from "./institutionContext";

function validAccess(value:unknown):value is Access {
  const data = value as Access | null;
  return typeof data?.admin === "boolean" && Array.isArray(data.departments) &&
    data.departments.every(d=>typeof d?.id==="string" && typeof d.name==="string" && typeof d.reviewer==="boolean");
}

export function InstitutionProvider({children}:{children:ReactNode}) {
  const [data,setData]=useState<Access>();
  const [state,setState]=useState<AccessState>("checking");
  const [selected,select]=useState("");
  const [version,setVersion]=useState(0);
  const pending=useRef<AbortController|null>(null);
  const {pathname}=useLocation();
  const refresh=useCallback(()=>setVersion(n=>n+1),[]);
  const rejectAccess=useCallback((status:number)=>{
    pending.current?.abort();
    setData(undefined);
    setState(status===401?"expired":status===403?"denied":"unavailable");
  },[]);

  useEffect(()=>{
    if(!localStorage.getItem("nexora_token")) {rejectAccess(401);return;}
    const controller=new AbortController();
    pending.current=controller;
    setState(previous=>previous==="ready"?previous:"checking");
    backendFetch("/institution",{signal:controller.signal,cache:"no-store"}).then(response=>{
      if(controller.signal.aborted) return;
      if(!validAccess(response)) throw new Error("Invalid access response");
      setData(response);
      setState("ready");
      select(previous=>response.departments.some((d:Department)=>d.id===previous)?previous:"");
    }).catch(error=>{
      if(!controller.signal.aborted) rejectAccess(error?.status);
    }).finally(()=>{if(pending.current===controller) pending.current=null;});
    const onFocus=()=>{if(!pending.current) refresh();};
    window.addEventListener("focus",onFocus);
    return ()=>{controller.abort();window.removeEventListener("focus",onFocus);};
  },[version,pathname,refresh,rejectAccess]);

  const departments=data?.departments||[];
  const current=departments.find(d=>d.id===selected)||departments[0];
  const ready=state==="ready"||state==="denied";
  const failed=state==="expired"||state==="unavailable";
  return <Institution.Provider value={{admin:state==="ready" && data?.admin===true,departments,current,state,ready,failed,refresh,select,rejectAccess}}>
    {children}
  </Institution.Provider>;
}

export function DepartmentControl() {
  const {admin,state,failed,refresh,ready,current,departments,select}=useInstitution();
  const {pathname,search}=useLocation();
  if(!["/dashboard","/dashboard/personal","/dashboard/resources","/dashboard/query","/dashboard/faculty"].includes(pathname)) return null;
  const params=new URLSearchParams(search);
  if(pathname==="/dashboard/resources" && params.get("tab")==="pending" && params.get("scope")==="all") return null;
  return <div className="flex flex-wrap items-center gap-3 bg-[#341922] text-[#f4e4b7] px-4 py-3 text-sm">
    <Landmark size={18}/>
    {state==="expired"?<Link to="/login">Session expired · Sign in again</Link>:failed?<button onClick={refresh}>Department access unavailable · Retry</button>:!ready?"Loading departments…":
      !current && admin?"University administrator · No departmental assignment":
      !current?"Ask your university administrator for department access. Your private tools remain available.":
      departments.length===1?<strong>{current.name}</strong>:
      <select className="max-w-full bg-[#49222d] rounded-lg p-2" aria-label="Active department" value={current.id} onChange={e=>select(e.target.value)}>
        {departments.map(d=><option key={d.id} value={d.id}>{d.name}{d.is_primary?" · Primary":""}</option>)}
      </select>}
    {current?.reviewer && <span>Reviewer</span>}
    {admin && <Link className="ml-auto underline" to="/dashboard/admin">Administration</Link>}
  </div>;
}


