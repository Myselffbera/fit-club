import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  Activity,
  Bot,
  Calendar,
  Dumbbell,
  Flame,
  LayoutDashboard,
  LogOut,
  Plus,
  Sparkles,
  User,
  Utensils,
} from 'lucide-react';
import type { DashboardPayload, NavTab, ProfileData } from './types';
import { auth, googleAuthProvider } from './lib/firebase';
import { apiFetch, setAuthTokenProvider } from './lib/apiClient';
import { DashboardView } from './components/DashboardView';
import { CommunityView } from './components/CommunityView';
import { FoodTrackerView } from './components/FoodTrackerView';
import { DietPlannerView } from './components/DietPlannerView';
import { WorkoutView } from './components/WorkoutView';
import { ProfileView } from './components/ProfileView';
import { CoachView } from './components/CoachView';

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'community', label: 'Fit Club Feed', icon: Flame },
  { id: 'food_tracker', label: 'Food Tracker', icon: Utensils },
  { id: 'diet_planner', label: 'AI Diet Planner', icon: Sparkles },
  { id: 'workouts', label: 'Workouts', icon: Dumbbell },
  { id: 'coach', label: 'AI Coach', icon: Bot },
  { id: 'profile', label: 'Fitness Profile', icon: User },
];

const VIEW_TITLES: Record<NavTab, string> = {
  dashboard: 'Progress Dashboard',
  community: 'Fit Club Community Feed',
  food_tracker: 'Smart Food & Diet Tracker',
  diet_planner: 'Smart AI Diet Planner',
  workouts: 'Workout Planner & Log',
  coach: 'Fitness AI Coach',
  profile: 'Personal Fitness Profile',
};

export default function App() {
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayISO);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthTokenProvider(user ? () => user.getIdToken() : null);
      setAuthReady(true);
      if (!user) {
        setDashboard(null);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const loadDashboard = useCallback(
    async (dateStr: string = selectedDate) => {
      if (!authUser) return;
      try {
        const res = await apiFetch(`/api/dashboard?date=${encodeURIComponent(dateStr)}`);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Unable to load Fit Club data.');
        }
        const payload = (await res.json()) as DashboardPayload;
        setDashboard(payload);
        setErrorMsg(null);
      } catch (err) {
        setErrorMsg((err as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [selectedDate, authUser]
  );

  useEffect(() => {
    if (!authUser) return;
    setLoading(true);
    loadDashboard(selectedDate);
  }, [selectedDate, authUser, loadDashboard]);

  async function handleGoogleSignIn() {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError((err as Error).message || 'Sign-in was cancelled or failed.');
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  async function handleAdjustWater(deltaMl: number) {
    await apiFetch('/api/water', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ log_date: selectedDate, delta_ml: deltaMl }),
    });
    await loadDashboard(selectedDate);
  }

  async function handleLogWeight(weightKg: number, notes: string) {
    await apiFetch('/api/weight', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ log_date: selectedDate, weight_kg: weightKg, notes }),
    });
    await loadDashboard(selectedDate);
  }

  async function handleProfileUpdated(_updated: ProfileData) {
    await loadDashboard(selectedDate);
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center">
        <div className="text-sm text-slate-400">Initializing Fit Club...</div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-8 space-y-6">
          <div className="flex items-center gap-2.5">
            <Activity className="w-6 h-6 text-emerald-400" />
            <span className="text-2xl font-bold tracking-tight text-slate-100 font-display">
              Fit Club
            </span>
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold text-slate-100">
              Sign in to track macros, build AI meal plans, and share your journey
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Your personal fitness profile, Indian food logs, workout sessions, and Fit Club community posts sync securely to your account.
            </p>
          </div>

          {authError && (
            <div className="p-3 bg-red-950/60 border border-red-800/70 text-red-300 text-xs rounded-lg">
              {authError}
            </div>
          )}

          <button
            onClick={handleGoogleSignIn}
            disabled={signingIn}
            className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>

          <div className="pt-4 border-t border-slate-800 grid grid-cols-3 gap-3 text-xs text-slate-400">
            <span>Personal Profile</span>
            <span>AI Meal &amp; Workout</span>
            <span>Fit Club Feed</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-slate-900 border-r border-slate-800 shrink-0 justify-between">
        <div>
          <div className="h-16 px-6 flex items-center gap-2.5 border-b border-slate-800">
            <Activity className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap font-display">
              Fit Club
            </span>
          </div>

          <nav className="p-4 space-y-1" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/50'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Member Summary Footer in Sidebar */}
        <div className="p-4 border-t border-slate-800 space-y-2">
          {dashboard && (
            <button
              onClick={() => setActiveTab('profile')}
              className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-slate-800/70 transition-colors text-left cursor-pointer"
            >
              {!avatarFailed ? (
                <img
                  src="/src/assets/images/avatar_fitclub_member_1796536595887.jpg"
                  alt={`${dashboard.profile.name} profile`}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-9 h-9 rounded-full object-cover border border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center shrink-0">
                  {dashboard.profile.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-100 truncate">
                  {dashboard.profile.name}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-400 truncate">
                  {dashboard.profile.weight_kg} kg · {dashboard.profile.calorie_target} kcal
                </p>
              </div>
            </button>
          )}
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="h-16 bg-slate-900 border-b border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden text-base font-bold text-slate-100 whitespace-nowrap font-display">
              Fit Club
            </span>
            <span className="hidden sm:inline text-sm text-slate-500">Fit Club</span>
            <span className="hidden sm:inline text-sm text-slate-700">/</span>
            <h1 className="text-sm sm:text-base font-semibold text-slate-100 truncate">
              {VIEW_TITLES[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1.5 border border-slate-800 rounded-lg px-2.5 py-1.5 bg-slate-950">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="date"
                aria-label="Select tracking date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="text-xs font-mono bg-transparent text-slate-200 focus:outline-none"
              />
            </div>
            <button
              onClick={() => setActiveTab(activeTab === 'community' ? 'food_tracker' : 'community')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {activeTab === 'community' ? 'Log Food' : 'Fit Club Feed'}
            </button>
          </div>
        </header>

        {/* Mobile Nav Strip */}
        <nav
          className="lg:hidden bg-slate-900 border-b border-slate-800 px-3 py-2 flex items-center gap-1 overflow-x-auto"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Viewport Body */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1320px] w-full mx-auto">
          {errorMsg && (
            <div className="mb-6 p-4 bg-red-950/60 border border-red-800/70 text-red-300 text-sm rounded-xl">
              {errorMsg}
            </div>
          )}

          {loading || !dashboard ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-56 bg-slate-900 border border-slate-800 rounded-xl" />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="h-64 bg-slate-900 border border-slate-800 rounded-xl" />
                <div className="h-64 bg-slate-900 border border-slate-800 rounded-xl" />
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  data={dashboard}
                  onNavigate={setActiveTab}
                  onAdjustWater={handleAdjustWater}
                  onLogWeight={handleLogWeight}
                  onQuickOpenFoodModal={() => setActiveTab('food_tracker')}
                />
              )}
              {activeTab === 'community' && <CommunityView dashboard={dashboard} />}
              {activeTab === 'food_tracker' && (
                <FoodTrackerView
                  date={selectedDate}
                  profile={dashboard.profile}
                  foodLogs={dashboard.food_logs}
                  onRefreshDashboard={() => loadDashboard(selectedDate)}
                />
              )}
              {activeTab === 'diet_planner' && (
                <DietPlannerView
                  date={selectedDate}
                  profile={dashboard.profile}
                  onRefreshDashboard={() => loadDashboard(selectedDate)}
                />
              )}
              {activeTab === 'workouts' && (
                <WorkoutView
                  date={selectedDate}
                  profile={dashboard.profile}
                  workoutLogs={dashboard.workout_logs}
                  onRefreshDashboard={() => loadDashboard(selectedDate)}
                />
              )}
              {activeTab === 'coach' && <CoachView dashboard={dashboard} />}
              {activeTab === 'profile' && (
                <ProfileView
                  profile={dashboard.profile}
                  onProfileUpdated={handleProfileUpdated}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
