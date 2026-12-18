import AdminPage from "./pages/AdminPage";
import ResourcesPage from "./pages/ResourcesPage";
import WorkspacePage from "./pages/WorkspacePage";
import { useInstitution } from "./components/institutionContext";
import { Navigate, createBrowserRouter } from "react-router";
import LandingPage from "./pages/LandingPage";
import ConnectNexoraPage from "./pages/ConnectNexoraPage";
import NexoraMailsPage from "./pages/NexoraMailsPage";
import ExFacultyDashboardPage from "./pages/ExFacultyDashboardPage";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import DashboardLayout from "./layouts/DashboardLayout";
import DashboardPage from "./pages/DashboardPage";
import QueryAssistantPage from "./pages/QueryAssistantPage";
import GetDataPage from "./pages/GetDataPage";
import FacultyDetailPage from "./pages/FacultyDetailPage";
import ProfilePage from "./pages/ProfilePage";
import DocumentsPage from "./pages/DocumentsPage";
import NotFoundPage from "./pages/NotFoundPage";

function PortalHome() {
  const {admin,state,refresh}=useInstitution();
  if(state==="checking") return <p role="status" className="ws-page">Opening dashboard...</p>;
  if(state==="unavailable") return <div className="ws-page"><button className="ws-primary" onClick={refresh}>Dashboard unavailable. Retry</button></div>;
  return admin ? <Navigate replace to="/dashboard/admin"/> : <DashboardPage/>;
}

export const router = createBrowserRouter([
  {
    path: "/",
    Component: ConnectNexoraPage,
  },
  {
    path: "/landing",
    Component: LandingPage,
  },
  {
    path: "/login",
    Component: LoginPage,
  },
  {
    path: "/signup",
    Component: SignupPage,
  },
  {
    path: "/nexora-mails",
    Component: NexoraMailsPage,
  },
  {
    path: "/nexora-mails/ex-faculty",
    Component: ExFacultyDashboardPage,
  },
  {
    path: "/dashboard",
    Component: DashboardLayout,
    children: [
      {
        index: true,
        Component: PortalHome,
      },
      {
        path: "personal",
        Component: DashboardPage,
      },
      {
        path: "query",
        Component: QueryAssistantPage,
      },
      {
        path: "faculty",
        Component: GetDataPage,
      },
      {
        path: "faculty/:id",
        Component: FacultyDetailPage,
      },
      {
        path: "admin", Component: AdminPage,
      },
      {
        path: "resources", Component: ResourcesPage,
      },
      {
        path: "workspace",
        Component: WorkspacePage,
      },
      {
        path: "profile",
        Component: ProfilePage,
      },
      {
        path: "documents",
        Component: DocumentsPage,
      },
    ],
  },
  {
    path: "*",
    Component: NotFoundPage,
  },
]);
