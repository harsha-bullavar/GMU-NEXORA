import { ResourceSummary } from "./ResourcesPage";
import WorkspaceOverview from "../components/WorkspaceOverview";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { RefreshCw, X } from "lucide-react";
import { backendFetch, openOwnedDocument } from "@/lib/apiClient";
import DashboardSearch from "../components/DashboardSearch";
import { AssistantShortcut, QuickActions, RecentActivity, RecentDocuments, Statistics,
  WelcomeBanner, type Overview } from "../components/DashboardSections";
import "./dashboard.css";

export default function DashboardPage() {
  const [overview, setOverview] = useState<Overview>();
  const [accountVersion, setAccountVersion] = useState(0);
  const [revision, setRevision] = useState(0);
  const [expired, setExpired] = useState(false);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => new Date());
  const request = useRef<AbortController | null>(null);

  const expire = useCallback(() => {
    request.current?.abort();
    setOverview(undefined);
    setExpired(true);
    setNotice("");
  }, []);

  const refresh = useCallback(() => {
    request.current?.abort();
    setFailed(false);
    setRevision(n => n + 1);
    setNow(new Date());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    backendFetch("/dashboard/overview", { signal: controller.signal }).then(data => {
      if (!data?.statistics) throw new Error();
      if (!controller.signal.aborted) setOverview(data);
    }).catch(reason => {
      if (controller.signal.aborted) return;
      if (reason?.status === 401) return expire();
      setOverview(undefined);
      setFailed(true);
    });
    return () => controller.abort();
  }, [revision, expire]);

  useEffect(() => {
    // Only the local clock ticks. Refetch on remount, account changes or return to this tab.
    const clock = setInterval(() => setNow(new Date()), 60000);
    const visible = () => { if (!document.hidden) refresh(); };
    const session = (event: StorageEvent) => {
      if (event.key && event.key !== "nexora_token") return;
      expire();
      setAccountVersion(n => n + 1);
      if (localStorage.getItem("nexora_token")) {
        setExpired(false);
        refresh();
      }
    };
    const restored = (event: PageTransitionEvent) => { if (event.persisted) session(new StorageEvent("storage")); };
    window.addEventListener("workspace-change", refresh);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("storage", session);
    window.addEventListener("pageshow", restored);
    return () => {
      clearInterval(clock);
      window.removeEventListener("workspace-change", refresh);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("storage", session);
      window.removeEventListener("pageshow", restored);
    };
  }, [refresh, expire]);

  async function open(id: number) {
    try {
      setNotice("");
      await openOwnedDocument(id);
    } catch (error) {
      if ((error as { status?: number }).status === 401) return expire();
      setNotice("This resource is no longer available. Please check your documents.");
      refresh();
    }
  }

  if (expired) return <div className="dash"><div className="dash-panel dash-empty" role="alert">
    Sign in to open your academic workspace.<Link to="/login">Sign in</Link>
  </div></div>;

  return <div className="dash">
    {failed ? <div className="dash-panel dash-empty" role="alert">
      Your overview couldn’t load. Please try again.
      <button onClick={refresh}><RefreshCw size={16}/>Retry</button>
    </div> : <WelcomeBanner lastLogin={overview?.lastLogin} profile={overview?.profile} now={now} retry={refresh}/>}
    <DashboardSearch key={accountVersion} open={open} expire={expire} revision={revision}/>
    {notice && <div className="dash-notice" role="alert">{notice}<button aria-label="Dismiss" onClick={() => setNotice("")}><X size={18}/></button></div>}
    {!failed && <Statistics statistics={overview?.statistics} retry={refresh}/>}
    <div className="dash-columns">
      <QuickActions/>
      {!failed && <RecentActivity items={overview?.recentActivities} now={now} retry={refresh}/>}
    </div>
    {!failed && <RecentDocuments items={overview?.recentDocuments} open={open} retry={refresh}/>}
    <WorkspaceOverview/>
    <ResourceSummary/>
    <AssistantShortcut/>
  </div>;
}
