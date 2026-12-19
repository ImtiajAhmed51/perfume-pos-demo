'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Boxes,
  ReceiptText,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  ChartNoAxesCombined,
  Settings as SettingsIcon,
  LogOut,
  Menu,
  ChevronLeft,
  ArrowRight,
  LoaderCircle,
  Store,
  CalendarDays,
  X,
} from 'lucide-react';
import Dashboard from '../components/dashboard';
import { Products } from '../components/products';
import { Checkout, History } from '../components/transactions';
import { Stock } from '../components/stock';
import Parties from '../components/parties';
import { Collections } from '../components/collections';
import BranchPerformance from '../components/branch-performance';
import Transfers from '../components/transfers';
import { Settings } from '../components/settings';
import Shifts from '../components/shifts';
import Expenses from '../components/expenses';
import Procurement, { StockBatches } from '../components/procurement';
import DayClosing from '../components/day-closing';
import AuditLog from '../components/audit-log';
import Branches from '../components/branches';
import {
  api,
  setApiBranch,
  Button,
  Field,
  Input,
  Notice,
  Select,
  useAction,
  useOverlayFocus,
} from '../components/ui';
const groups = [
  {
    label: 'WORKSPACE',
    items: [
      ['dashboard', 'Overview', LayoutDashboard, true],
      ['pos', 'Point of sale', ShoppingBag, false],
      ['sales', 'Sales history', ReceiptText, false],
      ['shifts', 'Cashier shifts', Wallet, false],
      ['day-closing', 'Day closing', Wallet, true],
    ],
  },
  {
    label: 'INVENTORY',
    items: [
      ['products', 'Products & stock', Package, true],
      ['stock', 'Stock movements', Boxes, true],
      ['batches', 'Stock batches', Boxes, true],
      ['transfers', 'Stock transfers', Truck, true],
      ['purchase', 'New purchase', ShoppingCart, 'admin'],
      ['purchases', 'Purchase history', Truck, 'admin'],
      ['orders', 'Purchase orders', Truck, 'admin'],
    ],
  },
  {
    label: 'MANAGEMENT',
    items: [
      ['customers', 'Customers', Users, false],
      ['suppliers', 'Suppliers', Truck, 'admin'],
      ['collections', 'Outstanding balances', Wallet, true],
      ['branch-performance', 'Branch performance', ChartNoAxesCombined, true],
      ['expenses', 'Branch expenses', Wallet, true],
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      ['settings', 'Settings', SettingsIcon, false],
      ['branches', 'Branches', Store, 'admin'],
      ['audit-log', 'Audit log', ReceiptText, 'admin'],
    ],
  },
];
function Brand() {
  return (
    <div className="brand">
      <Image
        src="/walian-perfumes-logo.png"
        alt="Walian Perfumes"
        width={536}
        height={256}
        unoptimized
        className="brand-logo"
      />
      <small>PERFUME POS</small>
    </div>
  );
}
export default function Home() {
  const [user, setUser] = useState(null),
    [branches, setBranches] = useState([]),
    [branch, setBranch] = useState(null),
    [branchError, setBranchError] = useState(''),
    [loading, setLoading] = useState(true),
    [page, setPage] = useState('dashboard'),
    [menu, setMenu] = useState(false),
    [storeName, setStoreName] = useState(''),
    [checkoutPages, setCheckoutPages] = useState({});
  const sidebar = useRef(null);
  const loadBranches = async (operator) => {
    const list = await api('/branches');
    const key = 'scentdesk:branch:' + operator.id;
    let preferred;
    try {
      preferred = sessionStorage.getItem(key);
    } catch {}
    const selected = list.find((item) => String(item.id) === preferred) ?? list[0];
    setApiBranch(selected?.id);
    setBranches(list);
    setBranch(selected ?? null);
    setBranchError('');
  };
  const changeBranch = (id) => {
    const next = branches.find((item) => String(item.id) === id);
    if (!next || next.id === branch?.id) return;
    if (!window.dispatchEvent(new Event('scentdesk:branch-switch', { cancelable: true }))) return;
    setApiBranch(next.id);
    setBranch(next);
    try {
      sessionStorage.setItem('scentdesk:branch:' + user.id, String(next.id));
    } catch {}
    window.scrollTo(0, 0);
  };
  const closeMenu = () => setMenu(false);
  useOverlayFocus(sidebar, Boolean(user && menu), closeMenu, '.main');
  useEffect(() => {
    const compact = window.matchMedia('(max-width: 900px)');
    const resize = () => {
      if (!compact.matches) setMenu(false);
    };
    compact.addEventListener('change', resize);
    return () => compact.removeEventListener('change', resize);
  }, []);
  // Re-read on page change so an edited store name shows without a reload.
  useEffect(() => {
    if (user && branch)
      api('/store')
        .then((s) => setStoreName(s.name))
        .catch(() => {});
  }, [user, page, branch]);
  useEffect(() => {
    api('/me')
      .then((u) => {
        setUser(u);
        setPage(u.role === 'cashier' ? 'pos' : 'dashboard');
        if (u.role === 'cashier') setCheckoutPages({ pos: true });
        return loadBranches(u).catch((error) => setBranchError(error.message));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    const onExpired = () => {
      setApiBranch(null);
      setBranch(null);
      setUser(null);
      setCheckoutPages({});
      setMenu(false);
    };
    window.addEventListener('session-expired', onExpired);
    return () => window.removeEventListener('session-expired', onExpired);
  }, []);
  const navigate = (p) => {
    if (p === 'pos' || p === 'purchase') setCheckoutPages((pages) => ({ ...pages, [p]: true }));
    setPage(p);
    setMenu(false);
    window.scrollTo(0, 0);
  };
  const signedIn = async (u) => {
    setLoading(true);
    setUser(u);
    await loadBranches(u).catch((error) => setBranchError(error.message));
    setLoading(false);
    navigate(u.role === 'cashier' ? 'pos' : 'dashboard');
  };
  if (loading)
    return (
      <div className="boot">
        <Brand />
        <LoaderCircle className="spin" />
      </div>
    );
  if (!user) return <Login done={signedIn} />;
  const resetDemo = async () => {
    if (!window.confirm('Reset this browser’s demo data to the original sample catalogue?')) return;
    try {
      await api('/demo-reset', { method: 'POST' });
      for (const key of Object.keys(sessionStorage)) {
        if (key.startsWith('scentdesk:') && key !== 'scentdesk:demo-role')
          sessionStorage.removeItem(key);
      }
      window.location.reload();
    } catch (error) {
      setBranchError(error.message);
    }
  };
  const title = groups.flatMap((g) => g.items).find((x) => x[0] === page)?.[1] || 'Overview';
  const screens = {
    dashboard: <Dashboard navigate={navigate} user={user} />,
    sales: <History key="sales" user={user} navigate={navigate} />,
    shifts: <Shifts canSupervise={user.role !== 'cashier'} />,
    'day-closing': <DayClosing />,
    'branch-performance': <BranchPerformance isAdmin={user.role === 'admin'} />,
    expenses: <Expenses />,
    collections: <Collections isAdmin={user.role === 'admin'} />,
    products: <Products canEdit={user.role === 'admin'} />,
    stock: <Stock />,
    batches: <StockBatches navigate={navigate} />,
    orders: <Procurement />,
    transfers: <Transfers branch={branch} />,
    purchases: <History key="purchases" purchase user={user} navigate={navigate} />,
    customers: <Parties key="customer" type="customer" user={user} />,
    suppliers: <Parties key="supplier" type="supplier" user={user} />,
    'audit-log': <AuditLog />,
    branches: <Branches onChange={() => loadBranches(user)} />,
    settings: <Settings user={user} onStoreNameChange={setStoreName} />,
  };
  const signout = async () => {
    try {
      await api('/logout', { method: 'POST' });
      setApiBranch(null);
      setBranch(null);
      setUser(null);
      setCheckoutPages({});
      setMenu(false);
    } catch (e) {
      if (!/sign in|Session expired/i.test(e.message)) alert(e.message);
      else setUser(null);
    }
  };
  return (
    <div className="app-frame">
      {menu && <div className="sidebar-shade" onClick={closeMenu} />}
      <aside
        ref={sidebar}
        id="workspace-sidebar"
        className={'sidebar ' + (menu ? 'open' : '')}
        tabIndex={menu ? -1 : undefined}
        role={menu ? 'dialog' : undefined}
        aria-modal={menu || undefined}
        aria-label={menu ? 'Navigation menu' : undefined}
      >
        <Brand />
        {menu && (
          <button
            type="button"
            aria-label="Close menu"
            className="icon-btn sidebar-close"
            onClick={closeMenu}
          >
            <X size={18} />
          </button>
        )}
        <div className="store-tag">
          <Store size={17} />
          <strong>{storeName}</strong>
          <span className="online-dot" />
        </div>
        {branches.length > 1 ? (
          <Select
            className="branch-selector"
            aria-label="Active branch"
            value={branch?.id}
            onChange={changeBranch}
            options={branches.map((item) => ({
              value: item.id,
              label: item.name,
            }))}
          />
        ) : branch && branch.id !== 1 ? (
          <div className="branch-caption">{branch.name}</div>
        ) : null}
        <nav aria-label="Main navigation">
          {groups.map((g) => {
            const items = g.items.filter(
              ([key, , , restricted]) =>
                !restricted ||
                user.role === 'admin' ||
                (restricted === true && user.role === 'manager'),
            );
            return items.length ? (
              <div className="nav-group" key={g.label}>
                <div className="nav-label">{g.label}</div>
                {items.map(([key, label, Icon]) => (
                  <button
                    key={key}
                    className={'nav-item ' + (page === key ? 'active' : '')}
                    aria-current={page === key ? 'page' : undefined}
                    onClick={() => navigate(key)}
                  >
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{label}</span>
                    {page === key && <span className="nav-indicator" />}
                  </button>
                ))}
              </div>
            ) : null;
          })}
        </nav>
        <div className="sidebar-foot">
          <div className="sidebar-user">
            <span className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{user.name}</strong>
              <small>{user.role}</small>
            </div>
            <button title="Sign out" aria-label="Sign out" className="icon-btn" onClick={signout}>
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-btn mobile-menu"
              onClick={() => setMenu(true)}
              aria-label="Open menu"
              aria-controls="workspace-sidebar"
              aria-expanded={menu}
            >
              <Menu />
            </button>
            <span>Interactive demo</span>
            <ChevronLeft size={15} className="breadcrumb-chevron" />
            <strong>{title}</strong>
          </div>
          <div className="header-right">
            <CalendarDays size={17} />
            <span>
              {new Date().toLocaleDateString('en-GB', {
                timeZone: 'Asia/Dhaka',
                weekday: 'short',
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
            </span>
            <div className="header-avatar">{user.name[0]}</div>
          </div>
        </header>
        <div className="page" key={branch?.id}>
          {branchError && <Notice error={branchError} />}
          {branch && screens[page]}
          {branch && checkoutPages.pos && (
            <div hidden={page !== 'pos'}>
              <Checkout
                branchId={branch.id}
                cashierDiscountPct={branch.cashier_discount_pct}
                user={user}
                navigate={navigate}
                active={page === 'pos'}
              />
            </div>
          )}
          {branch && checkoutPages.purchase && user.role === 'admin' && (
            <div hidden={page !== 'purchase'}>
              <Checkout
                branchId={branch.id}
                purchase
                user={user}
                navigate={navigate}
                active={page === 'purchase'}
              />
            </div>
          )}
        </div>
        <footer className="main-footer">
          <span>Demo data is stored in this browser.</span>
          {user.role === 'admin' && (
            <Button variant="ghost" onClick={resetDemo}>
              Reset demo data
            </Button>
          )}
        </footer>
      </main>
    </div>
  );
}
function Login({ done }) {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [examples, setExamples] = useState([]),
    action = useAction(done);
  useEffect(() => {
    const controller = new AbortController();
    api('/demo-accounts', { signal: controller.signal })
      .then(setExamples)
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return (
    <main className="login-shell">
      <section className="login-side">
        <Brand />
        <div className="login-copy">
          <div className="eyebrow">
            <span className="online-dot" /> RETAIL MANAGEMENT
          </div>
          <h1>
            Make every
            <br />
            sale count.
          </h1>
          <p>
            A cleaner way to run your perfume shop. From first purchase to final receipt, manage
            your business in one place.
          </p>
          <div className="login-feature">
            <Package />
            <div>
              <b>Intelligent inventory</b>
              <span>PCS, ML and decant stock tracking</span>
            </div>
          </div>
          <div className="login-feature">
            <Wallet />
            <div>
              <b>Connected accounting</b>
              <span>Every transaction, automatically recorded</span>
            </div>
          </div>
          <div className="login-feature">
            <ShoppingBag />
            <div>
              <b>Fast checkout</b>
              <span>Barcode search and printable receipts</span>
            </div>
          </div>
        </div>
        <div className="login-bottom">Walian Perfumes · Interactive POS demo</div>
      </section>
      <section className="login-main">
        <div className="login-form">
          <div className="login-mobile">
            <Brand />
          </div>
          <div className="eyebrow">WELCOME BACK</div>
          <h2>Sign in to your store</h2>
          <p>Enter your credentials to access the workspace.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              action.run(() => api('/login', { method: 'POST', body: { email, password } }));
            }}
          >
            <Field label="Email address">
              <Input
                type="email"
                autoComplete="username"
                placeholder="you@example.com"
                required
                value={email}
                onChange={setEmail}
              />
            </Field>
            <Field label="Password">
              <Input
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                required
                value={password}
                onChange={setPassword}
              />
            </Field>
            {examples.length > 0 && (
              <fieldset className="login-demo">
                <legend>Demo accounts</legend>
                {examples.map(({ label, email, password }) => (
                  <button
                    type="button"
                    className="login-demo-account"
                    key={email}
                    aria-label={'Fill ' + label + ' demo credentials'}
                    onClick={() => {
                      setEmail(email);
                      setPassword(password);
                    }}
                  >
                    <strong>{label}</strong>
                    <span>{email}</span>
                  </button>
                ))}
              </fieldset>
            )}
            <Notice error={action.error} />
            <Button disabled={action.busy} className="login-button" type="submit">
              {action.busy ? 'Signing in…' : 'Sign in'}
              <ArrowRight size={18} />
            </Button>
          </form>
          <small>Interactive demo · Data is saved in this browser.</small>
        </div>
      </section>
    </main>
  );
}
