import { useEffect, useState } from "react";
import { InstitutionProvider, DepartmentControl } from "../components/Institution";
import { WorkspaceProvider } from "../components/WorkspaceContext";
import { Outlet } from "react-router";
import Sidebar from "../components/Sidebar";
import bgImage from "figma:asset/7a7cc6de9d9f400c5eb0e9e4dc317f6941cab6fe.png";

export default function DashboardLayout() {
  const [account, reset] = useState(0);
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (!event.key || event.key === "nexora_token") reset(n => n + 1);
    };
    const restore = (event: PageTransitionEvent) => { if (event.persisted) reset(n => n + 1); };
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  return (
    <InstitutionProvider key={account}><WorkspaceProvider>
    <div className="flex min-h-screen relative">
      {/* Background Image with Overlay */}
      <div 
        className="fixed inset-0 z-0"
        style={{
          backgroundImage: `url(${bgImage})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundAttachment: 'fixed',
        }}
      >
        <div className="absolute inset-0 bg-black/40"></div>
      </div>
      
      {/* Content */}
      <Sidebar />
      <main className="min-w-0 flex-1 relative z-10">
        <DepartmentControl/><Outlet />
      </main>
    </div>
    </WorkspaceProvider></InstitutionProvider>
  );
}
