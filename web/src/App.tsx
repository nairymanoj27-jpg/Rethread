import { useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppLayout, PublicLayout } from "./components/Layout";
import { LoadingState } from "./components/ui";
import { hasRole, homePath, isPendingOrg, useAuth, type Role } from "./lib/auth";

import Landing from "./pages/Landing";
import Impact from "./pages/Impact";
import Shop from "./pages/shop/Shop";
import ShopProduct from "./pages/shop/ShopProduct";
import Cart from "./pages/shop/Cart";
import Checkout from "./pages/shop/Checkout";
import Pay from "./pages/shop/Pay";
import OrderConfirmation from "./pages/shop/OrderConfirmation";
import Sales from "./pages/maker/Sales";
import AdminOrders from "./pages/admin/Orders";
import AdminCollectors from "./pages/admin/Collectors";
import HubStock from "./pages/maker/HubStock";
import Privacy from "./pages/Privacy";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Pending from "./pages/Pending";
import History from "./pages/History";
import Profile from "./pages/Profile";
import NotFound from "./pages/NotFound";

import ProductDetails from "./pages/products/ProductDetails";
import Passport from "./pages/passport/Passport";

import SellerDashboard from "./pages/seller/Dashboard";
import NewLot from "./pages/seller/NewLot";
import Inventory from "./pages/seller/Inventory";
import LotDetails from "./pages/seller/LotDetails";
import SellerCollections from "./pages/seller/Collections";

import MakerDashboard from "./pages/maker/Dashboard";
import NewRequest from "./pages/maker/NewRequest";
import Requests from "./pages/maker/Requests";
import RequestDetails from "./pages/maker/RequestDetails";
import Tracking from "./pages/maker/Tracking";
import MakerProducts from "./pages/maker/Products";

import NgoDashboard from "./pages/ngo/Dashboard";
import Organisation from "./pages/ngo/Organisation";
import CollectionBatches from "./pages/ngo/CollectionBatches";
import BatchDetails from "./pages/ngo/BatchDetails";
import HubReceiving from "./pages/ngo/HubReceiving";
import NgoMap from "./pages/ngo/NgoMap";

import ProcessorQueue from "./pages/processor/Queue";
import ProcessingDetail from "./pages/processor/ProcessingDetail";

import AdminOverview from "./pages/admin/Overview";
import AdminUsers from "./pages/admin/Users";
import AdminNgos from "./pages/admin/NGOs";
import AdminInventory from "./pages/admin/Inventory";
import AdminRequests from "./pages/admin/Requests";
import AdminAllocations from "./pages/admin/Allocations";
import AdminBatches from "./pages/admin/Batches";
import AdminProcessing from "./pages/admin/Processing";
import AdminProducts from "./pages/admin/Products";
import AdminAudit from "./pages/admin/AuditLogs";
import AdminDemo from "./pages/admin/DemoControls";
import AdminNetworkMap from "./pages/admin/NetworkMap";

/** UI guard only. The API enforces every permission independently. */
function Guard({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingState text="Checking your session…" />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  if (roles && !hasRole(user, ...roles)) return <Navigate to={homePath(user)} replace />;
  if (roles && roles.every((r) => ["ngo", "collector", "processor"].includes(r)) && isPendingOrg(user)) {
    return <Navigate to="/pending" replace />;
  }
  return <AppLayout>{children}</AppLayout>;
}

function Home() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState />;
  if (user) return <Navigate to={homePath(user)} replace />;
  return <PublicLayout><Landing /></PublicLayout>;
}

/** New pages start at the top (the router keeps the previous scroll position otherwise). */
function ScrollToTop() {
  const { pathname } = useLocation();
  // Braces matter: newer browsers return a Promise from scrollTo, and an effect must not return one.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const g = (roles: Role[] | undefined, el: ReactNode) => <Guard roles={roles}>{el}</Guard>;
  return (
    <>
    <ScrollToTop />
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/about" element={<PublicLayout><Landing /></PublicLayout>} />
      <Route path="/login" element={<PublicLayout><Login /></PublicLayout>} />
      <Route path="/register" element={<PublicLayout><Register /></PublicLayout>} />
      <Route path="/shop" element={<PublicLayout><Shop /></PublicLayout>} />
      <Route path="/shop/:code" element={<PublicLayout><ShopProduct /></PublicLayout>} />
      <Route path="/cart" element={<PublicLayout><Cart /></PublicLayout>} />
      <Route path="/checkout" element={<PublicLayout><Checkout /></PublicLayout>} />
      <Route path="/pay/:code" element={<PublicLayout><Pay /></PublicLayout>} />
      <Route path="/order/:code" element={<PublicLayout><OrderConfirmation /></PublicLayout>} />
      {/* Old showcase URLs: unpriced products still have a public detail page. */}
      <Route path="/products" element={<Navigate to="/shop" replace />} />
      <Route path="/products/:code" element={<PublicLayout><ProductDetails /></PublicLayout>} />
      <Route path="/p/:code" element={<PublicLayout><Passport /></PublicLayout>} />
      <Route path="/impact" element={<PublicLayout><Impact /></PublicLayout>} />
      <Route path="/privacy" element={<PublicLayout><Privacy /></PublicLayout>} />

      <Route path="/pending" element={g(undefined, <Pending />)} />
      <Route path="/history" element={g(undefined, <History />)} />
      <Route path="/profile" element={g(undefined, <Profile />)} />

      <Route path="/seller" element={g(["seller"], <SellerDashboard />)} />
      <Route path="/seller/new" element={g(["seller"], <NewLot />)} />
      <Route path="/seller/inventory" element={g(["seller"], <Inventory />)} />
      <Route path="/seller/lots/:code" element={g(["seller"], <LotDetails />)} />
      <Route path="/seller/collections" element={g(["seller"], <SellerCollections />)} />

      <Route path="/maker" element={g(["maker"], <MakerDashboard />)} />
      <Route path="/maker/new" element={g(["maker"], <NewRequest />)} />
      <Route path="/maker/requests" element={g(["maker"], <Requests />)} />
      <Route path="/maker/matching" element={g(["maker"], <Requests matchingOnly />)} />
      <Route path="/maker/requests/:code" element={g(["maker"], <RequestDetails />)} />
      <Route path="/maker/tracking" element={g(["maker"], <Tracking />)} />
      <Route path="/maker/products" element={g(["maker"], <MakerProducts />)} />
      <Route path="/maker/sales" element={g(["maker"], <Sales />)} />
      <Route path="/maker/hub-stock" element={g(["maker"], <HubStock />)} />

      <Route path="/ngo" element={g(["ngo", "processor"], <NgoDashboard />)} />
      <Route path="/ngo/organisation" element={g(["ngo", "collector", "processor"], <Organisation />)} />
      <Route path="/ngo/batches" element={g(["ngo", "collector", "processor"], <CollectionBatches />)} />
      <Route path="/ngo/map" element={g(["ngo", "collector", "processor"], <NgoMap />)} />
      <Route path="/ngo/receiving" element={g(["ngo", "processor"], <HubReceiving />)} />
      <Route path="/collector" element={g(["collector"], <CollectionBatches collectorView />)} />
      <Route path="/batches/:code" element={g(undefined, <BatchDetails />)} />

      <Route path="/processor" element={g(["processor"], <ProcessorQueue />)} />
      <Route path="/processor/records" element={g(["processor"], <ProcessorQueue completed />)} />
      <Route path="/processor/:code" element={g(["processor"], <ProcessingDetail />)} />

      <Route path="/admin" element={g(["admin"], <AdminOverview />)} />
      <Route path="/admin/map" element={g(["admin"], <AdminNetworkMap />)} />
      <Route path="/admin/users" element={g(["admin"], <AdminUsers />)} />
      <Route path="/admin/ngos" element={g(["admin"], <AdminNgos />)} />
      <Route path="/admin/inventory" element={g(["admin"], <AdminInventory />)} />
      <Route path="/admin/requests" element={g(["admin"], <AdminRequests />)} />
      <Route path="/admin/allocations" element={g(["admin"], <AdminAllocations />)} />
      <Route path="/admin/batches" element={g(["admin"], <AdminBatches />)} />
      <Route path="/admin/processing" element={g(["admin"], <AdminProcessing />)} />
      <Route path="/admin/products" element={g(["admin"], <AdminProducts />)} />
      <Route path="/admin/orders" element={g(["admin"], <AdminOrders />)} />
      <Route path="/admin/collectors" element={g(["admin"], <AdminCollectors />)} />
      <Route path="/admin/audit" element={g(["admin"], <AdminAudit />)} />
      <Route path="/admin/demo" element={g(["admin"], <AdminDemo />)} />

      <Route path="*" element={<PublicLayout><NotFound /></PublicLayout>} />
    </Routes>
    </>
  );
}
