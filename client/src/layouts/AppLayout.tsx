import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  Flame,
  GraduationCap,
  HelpCircle,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Sparkles,
  Sun,
  UserCircle,
  X,
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { cn } from '../components/ui/Primitives';

interface NavGroup {
  label: string;
  items: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Utama',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/tutor', label: 'AI Tutor', icon: MessageSquare },
      { to: '/summary', label: 'Smart Summary', icon: FileText },
      { to: '/quiz', label: 'Quiz Generator', icon: HelpCircle },
    ],
  },
  {
    label: 'Personalisasi',
    items: [
      { to: '/adaptive', label: 'Adaptive Learning', icon: Sparkles },
      { to: '/flashcards', label: 'Flashcards', icon: Layers },
      { to: '/learning-path', label: 'Learning Path', icon: Compass },
      { to: '/planner', label: 'Study Planner', icon: CalendarDays },
    ],
  },
  {
    label: 'Evaluasi',
    items: [
      { to: '/progress', label: 'Progress Tracker', icon: BarChart3 },
      { to: '/daily-challenge', label: 'Daily Challenge', icon: Flame },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/tutor': 'AI Tutor',
  '/summary': 'Smart Summary',
  '/quiz': 'Quiz Generator',
  '/adaptive': 'Adaptive Learning',
  '/flashcards': 'Flashcards',
  '/learning-path': 'Learning Path',
  '/planner': 'Study Planner',
  '/progress': 'Progress Tracker',
  '/daily-challenge': 'Daily Challenge',
  '/profile': 'Profil & Preferensi',
};

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { profile, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const currentTitle = ROUTE_TITLES[location.pathname] || 'SmartStudy AI';

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-3.5 dark:border-[#262c36]">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white dark:bg-indigo-500">
              <GraduationCap className="h-4 w-4" />
            </div>
            {(!collapsed || isMobile) && (
              <div className="min-w-0">
                <span className="block truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  SmartStudy AI
                </span>
                <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                  Personal EdTech Workspace
                </span>
              </div>
            )}
          </div>
          {isMobile ? (
            <button
              onClick={() => setMobileOpen(false)}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1f2630]"
              aria-label="Tutup menu"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={() => setCollapsed((prev) => !prev)}
              className="hidden rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:block dark:hover:bg-[#1f2630] dark:hover:text-slate-200"
              aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="space-y-5 px-2.5 py-4" aria-label="Navigasi utama">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {(!collapsed || isMobile) && (
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed && !isMobile ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                            isActive
                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                              : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1c2128] dark:hover:text-slate-100',
                            collapsed && !isMobile && 'justify-center px-2'
                          )
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Profile & Sign out */}
      <div className="border-t border-slate-200 p-2.5 dark:border-[#262c36]">
        <NavLink
          to="/profile"
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors',
              isActive
                ? 'bg-slate-100 text-slate-900 dark:bg-[#1f2630] dark:text-slate-100'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1c2128]',
              collapsed && !isMobile && 'justify-center px-2'
            )
          }
        >
          <UserCircle className="h-4 w-4 shrink-0 text-slate-500" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                {profile?.full_name || 'Pelajar'}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {profile?.education_level || 'SMA'} · {profile?.grade_level || 'Kelas 10'}
              </p>
            </div>
          )}
        </NavLink>
        <button
          onClick={handleSignOut}
          className={cn(
            'mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/30 dark:hover:text-red-300',
            collapsed && !isMobile && 'justify-center px-2'
          )}
          title="Keluar"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Keluar</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#FAFAFB] text-slate-900 dark:bg-[#0D1117] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:block dark:border-[#262c36] dark:bg-[#161b22]',
          collapsed ? 'w-[68px]' : 'w-60'
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-slate-200 bg-white dark:border-[#262c36] dark:bg-[#161b22]">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-sm sm:px-6 dark:border-[#262c36] dark:bg-[#161b22]/90">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden dark:border-[#30363d] dark:text-slate-300 dark:hover:bg-[#1c2128]"
              aria-label="Buka navigasi"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <BookOpen className="hidden h-3.5 w-3.5 sm:block" />
              <span className="hidden sm:inline">SmartStudy AI</span>
              <span className="hidden sm:inline">/</span>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {currentTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {profile?.education_level && (
              <span className="hidden rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 sm:inline-flex dark:border-[#30363d] dark:bg-[#0d1117] dark:text-slate-300">
                {profile.education_level} · {profile.grade_level}
              </span>
            )}
            <button
              onClick={toggleTheme}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-[#30363d] dark:bg-[#0d1117] dark:text-slate-300 dark:hover:bg-[#1c2128]"
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
