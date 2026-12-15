import { lazy, Suspense } from 'react';
import { pageLoaders, preloadRoute } from './lib/routes.js';
import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { AuthProvider } from './lib/auth.jsx';
const Layout = lazy(pageLoaders.Layout);
import Home from './pages/Home.jsx';
import { Loading } from './components/Loading.jsx';
import { LegacyLookRedirect, LegacyPersonaRedirect, LegacyPortfolioRedirect } from './pages/LegacyRedirects.jsx';
const Overview = lazy(pageLoaders.Overview);
const FileManager = lazy(pageLoaders.FileManager);
const AddFiles = lazy(pageLoaders.AddFiles);
const Topics = lazy(pageLoaders.Topics);
const Writing = lazy(pageLoaders.Writing);
const Templates = lazy(pageLoaders.Templates);
const KnowledgeIndex = lazy(pageLoaders.KnowledgeIndex);
const Profile = lazy(pageLoaders.Profile);
const Settings = lazy(pageLoaders.Settings);
const Integrations = lazy(pageLoaders.Integrations);
const WorkspaceOperations = lazy(pageLoaders.WorkspaceOperations);
const Team = lazy(pageLoaders.Team);
const Webhooks = lazy(pageLoaders.Webhooks);
const WorkspaceExport = lazy(pageLoaders.WorkspaceExport);
const PublicProfile = lazy(pageLoaders.PublicProfile);
const SuperAdmin = lazy(pageLoaders.SuperAdmin);
const Jobs = lazy(pageLoaders.Jobs);
const JobsProfileHome = lazy(pageLoaders.JobsProfileHome);
const JobsProfileReviews = lazy(pageLoaders.JobsProfileReviews);
const Master = lazy(pageLoaders.Master);
const Invites = lazy(pageLoaders.Invites);
const Suggestions = lazy(pageLoaders.Suggestions);
const Support = lazy(pageLoaders.Support);
const PlatformPayments = lazy(pageLoaders.PlatformPayments);
const MainSiteSettings = lazy(pageLoaders.MainSiteSettings);
const Register = lazy(pageLoaders.Register);
const ContentManager = lazy(pageLoaders.ContentManager);
const Store = lazy(pageLoaders.Store);
const LegacyContentRedirect = lazy(pageLoaders.LegacyContentRedirect);
const Enquiries = lazy(pageLoaders.Enquiries);
const Purchases = lazy(pageLoaders.Purchases);
const MyPurchases = lazy(pageLoaders.MyPurchases);
const Questions = lazy(pageLoaders.Questions);
function LegacySuperAdmin() {
  const [params] = useSearchParams();
  return <Navigate to={params.get('tab') === 'invites' ? '/superadmin/invites' : '/superadmin/customers'} replace />;
}

// Start the Studio shell and the opened page downloading now, in parallel with the sign-in check,
// instead of one after the other.
if (typeof window !== 'undefined') preloadRoute(window.location.pathname);

export default function App() {
  return (
    <AuthProvider>
    <Suspense fallback={<Loading label="Opening page…" />}>
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/u/:slug" element={<LegacyPersonaRedirect />} />
      <Route path="/register" element={<Register />} />
      <Route path="/invite" element={<Register />} />
      <Route path="/invite/:code" element={<Register />} />
      <Route path="/login" element={<Navigate to="/admin" replace />} />
      <Route path="/p/:slug" element={<PublicProfile />} />
      <Route path="/p/:slug/purchases" element={<MyPurchases />} />
      <Route path="/p/:slug/:sub" element={<PublicProfile />} />
      <Route path="/admin" element={<Layout />}>
        <Route path="home" element={<JobsProfileHome />} />
        <Route path="jobs" element={<Jobs />} />
        <Route index element={<Overview />} />
        <Route path="profile" element={<Profile />} />
        <Route path="settings" element={<Settings />} />
        <Route path="integrations" element={<Integrations />} />
        <Route path="team" element={<Team />} />
        <Route path="webhooks" element={<Webhooks />} />
        <Route path="export" element={<WorkspaceExport />} />
        <Route path="files" element={<FileManager />} />
        <Route path="add" element={<AddFiles />} />
        <Route path="topics" element={<Topics />} />
        <Route path="topics/:id" element={<Topics />} />
        <Route path="writing" element={<Writing />} />
        <Route path="writing/:id" element={<Writing />} />
        <Route path="templates" element={<Templates />} />
        <Route path="knowledge" element={<KnowledgeIndex />} />
        <Route path="superadmin" element={<LegacySuperAdmin />} />
        <Route path="page" element={<LegacyLookRedirect />} />
        <Route path="portfolio" element={<LegacyPortfolioRedirect />} />
        <Route path="store" element={<Store />} />
        <Route path="activity" element={<ContentManager />} />
        <Route path="updates" element={<LegacyContentRedirect />} />
        <Route path="enquiries" element={<Enquiries />} />
        <Route path="questions" element={<Questions />} />
        <Route path="purchases" element={<Purchases />} />
        <Route path="invites" element={<Invites />} />
        <Route path="suggestions" element={<Suggestions />} />
        <Route path="support" element={<Support />} />
        <Route path="support/:id" element={<Support />} />
        <Route path="users" element={<Navigate to="/superadmin/customers" replace />} />
      </Route>
      <Route path="/superadmin" element={<Layout superadmin />}>
        <Route index element={<SuperAdmin />} />
        <Route path="customers" element={<SuperAdmin />} />
        <Route path="profiles" element={<SuperAdmin />} />
        <Route path="master" element={<Master />} />
        <Route path="job-profiles" element={<JobsProfileReviews />} />
        <Route path="workspaces" element={<WorkspaceOperations />} />
        <Route path="invites" element={<Invites />} />
        <Route path="suggestions" element={<Suggestions />} />
        <Route path="support" element={<Support />} />
        <Route path="support/:id" element={<Support />} />
        <Route path="sales" element={<PlatformPayments />} />
        <Route path="settings" element={<MainSiteSettings />} />
      </Route>
      <Route path="/superadmin/payments" element={<Navigate to="/superadmin/sales" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
    </AuthProvider>
  );
}
