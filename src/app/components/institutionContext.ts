import { createContext, useContext, type Context } from "react";

export type Department = { id:string; name:string; reviewer:boolean; pending?:number|null; is_primary:boolean };
export type Access = { admin:boolean; departments:Department[] };
export type AccessState = "checking" | "ready" | "denied" | "expired" | "unavailable";
type InstitutionValue = Access & {
  current?:Department;
  state:AccessState;
  ready:boolean;
  failed:boolean;
  refresh:()=>void;
  select:(id:string)=>void;
  rejectAccess:(status:number)=>void;
};

// Keep a single context identity across React Fast Refresh. Never cache access data here.
const hot = import.meta.hot;
export const Institution:Context<InstitutionValue|null> =
  hot?.data.institutionContext ?? createContext<InstitutionValue|null>(null);
if (hot) hot.data.institutionContext = Institution;

export function useInstitution() {
  const value = useContext(Institution);
  if (!value) throw new Error("InstitutionProvider must wrap the dashboard.");
  return value;
}
