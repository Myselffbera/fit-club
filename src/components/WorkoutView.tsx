import { useEffect, useState, type FormEvent } from 'react';
import { Check, Dumbbell, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import type {
  GeneratedWorkoutPlan,
  ProfileData,
  SavedWorkoutPlanRow,
  WorkoutLogEntry,
} from '../types';
import { apiFetch } from '../lib/apiClient';

interface WorkoutViewProps {
  date: string;
  profile: ProfileData;
  workoutLogs: WorkoutLogEntry[];
  onRefreshDashboard: () => Promise<void>;
}

export function WorkoutView({
  date,
  profile,
  workoutLogs,
  onRefreshDashboard,
}: WorkoutViewProps) {
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCategory, setQuickCategory] = useState('Strength');
  const [quickDuration, setQuickDuration] = useState('40');
  const [quickCalories, setQuickCalories] = useState('280');
  const [quickIntensity, setQuickIntensity] = useState('Moderate');
  const [savingQuick, setSavingQuick] = useState(false);

  const [focusArea, setFocusArea] = useState('Upper Body Strength & Core');
  const [equipment, setEquipment] = useState('Dumbbells, Bench & Bodyweight');
  const [durationMin, setDurationMin] = useState(45);
  const [experienceLevel, setExperienceLevel] = useState('Intermediate');
  const [generating, setGenerating] = useState(false);
  const [activePlan, setActivePlan] = useState<GeneratedWorkoutPlan | null>(null);
  const [loggedGenerated, setLoggedGenerated] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    apiFetch('/api/workout-plans')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: SavedWorkoutPlanRow[]) => {
        if (rows.length > 0 && !activePlan) {
          setActivePlan(rows[0].plan);
        }
      })
      .catch(() => {});
  }, []);

  async function handleQuickLog(e: FormEvent) {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setSavingQuick(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/workouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          log_date: date,
          title: quickTitle.trim(),
          category: quickCategory,
          duration_min: Number(quickDuration),
          calories_burned: Number(quickCalories),
          intensity: quickIntensity,
        }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Could not log workout.');
      }
      setQuickTitle('');
      await onRefreshDashboard();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSavingQuick(false);
    }
  }

  async function handleDeleteWorkout(id: number) {
    await apiFetch(`/api/workouts/${id}`, { method: 'DELETE' });
    await onRefreshDashboard();
  }

  async function handleGenerateWorkout(e: FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setErrorMsg(null);
    setLoggedGenerated(false);
    try {
      const res = await apiFetch('/api/ai/workout-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          focus_area: focusArea,
          equipment,
          duration_min: durationMin,
          experience_level: experienceLevel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate workout.');
      setActivePlan(data.plan);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleLogGeneratedWorkout() {
    if (!activePlan) return;
    try {
      const res = await apiFetch('/api/workouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          log_date: date,
          title: activePlan.title,
          category: activePlan.split_type,
          duration_min: activePlan.duration_min,
          calories_burned: activePlan.estimated_calories_burned,
          intensity: activePlan.intensity,
          notes: activePlan.coach_notes,
        }),
      });
      if (!res.ok) throw new Error('Could not log session.');
      setLoggedGenerated(true);
      await onRefreshDashboard();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3 bg-red-950/60 border border-red-800/70 text-red-300 text-sm rounded-lg">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Column */}
        <div className="xl:col-span-5 space-y-6">
          <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-100">Log Completed Workout</h2>
            <form onSubmit={handleQuickLog} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Session Name</label>
                <input
                  required
                  type="text"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="e.g., 5km Morning Run or Push Day"
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
                  <select
                    value={quickCategory}
                    onChange={(e) => setQuickCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
                  >
                    <option value="Strength">Strength</option>
                    <option value="Cardio">Cardio</option>
                    <option value="HIIT">HIIT</option>
                    <option value="Yoga & Mobility">Yoga & Mobility</option>
                    <option value="Sports">Sports</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Intensity</label>
                  <select
                    value={quickIntensity}
                    onChange={(e) => setQuickIntensity(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
                  >
                    <option value="Light">Light</option>
                    <option value="Moderate">Moderate</option>
                    <option value="High">High</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Duration (min)</label>
                  <input
                    type="number"
                    min="5"
                    max="300"
                    value={quickDuration}
                    onChange={(e) => setQuickDuration(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Calories Burned</label>
                  <input
                    type="number"
                    min="10"
                    max="2500"
                    value={quickCalories}
                    onChange={(e) => setQuickCalories(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingQuick}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-100 hover:bg-white text-slate-900 text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {savingQuick ? 'Logging...' : `Add to ${date}`}
              </button>
            </form>
          </section>

          <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-100">AI Workout Generator</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Adapted for {profile.goal.replace('_', ' ')} goal · {profile.weight_kg} kg
              </p>
            </div>
            <form onSubmit={handleGenerateWorkout} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Focus Area</label>
                <input
                  type="text"
                  value={focusArea}
                  onChange={(e) => setFocusArea(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Equipment</label>
                <select
                  value={equipment}
                  onChange={(e) => setEquipment(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
                >
                  <option value="Full Commercial Gym">Full Commercial Gym</option>
                  <option value="Dumbbells, Bench & Bodyweight">Dumbbells, Bench & Bodyweight</option>
                  <option value="Bodyweight Only (Home)">Bodyweight Only (Home)</option>
                  <option value="Kettlebell & Resistance Bands">Kettlebell & Resistance Bands</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Duration (min)</label>
                  <select
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
                  >
                    <option value={25}>25 min</option>
                    <option value={35}>35 min</option>
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Level</label>
                  <select
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={generating}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Designing Workout...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Generate AI Workout
                  </>
                )}
              </button>
            </form>
          </section>
        </div>

        {/* Right Column */}
        <div className="xl:col-span-7 space-y-6">
          <section className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-100">
                Logged Sessions · {date}
              </h3>
              <span className="text-xs font-mono tabular-nums text-emerald-400 font-semibold">
                {workoutLogs.reduce((s, w) => s + w.calories_burned, 0)} kcal burned
              </span>
            </div>
            {workoutLogs.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">
                No sessions logged yet today. Log a completed workout or generate a plan below.
              </p>
            ) : (
              <div className="divide-y divide-slate-800">
                {workoutLogs.map((w) => (
                  <div key={w.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-100">{w.title}</p>
                      <p className="text-xs text-slate-400">
                        {w.category} · {w.duration_min} min · {w.intensity}
                        {w.notes ? ` · ${w.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-mono tabular-nums font-semibold text-emerald-400">
                        -{w.calories_burned} kcal
                      </span>
                      <button
                        onClick={() => handleDeleteWorkout(w.id)}
                        className="p-1.5 text-slate-500 hover:text-red-400 cursor-pointer"
                        title="Remove workout"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            {!activePlan ? (
              <div className="py-12 text-center space-y-2">
                <Dumbbell className="w-8 h-8 text-slate-500 mx-auto" />
                <h3 className="text-base font-semibold text-slate-100">
                  No AI Workout Routine Generated Yet
                </h3>
                <p className="text-sm text-slate-400">
                  Use the AI Workout Generator on the left to build a custom routine with sets, reps, and rest timers.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-800">
                  <div>
                    <p className="text-xs font-medium text-emerald-400">
                      {activePlan.split_type} · {activePlan.intensity} Intensity
                    </p>
                    <h3 className="text-xl font-bold text-slate-100 mt-0.5">{activePlan.title}</h3>
                    <p className="text-xs font-mono tabular-nums text-slate-400 mt-1">
                      {activePlan.duration_min} min · Est. burn {activePlan.estimated_calories_burned} kcal
                    </p>
                  </div>
                  <button
                    onClick={handleLogGeneratedWorkout}
                    disabled={loggedGenerated}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      loggedGenerated
                        ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-700/60'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    {loggedGenerated ? (
                      <>
                        <Check className="w-4 h-4" />
                        Logged as Completed
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        Log Completed Workout
                      </>
                    )}
                  </button>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-300 mb-1.5">Warm-Up</h4>
                  <p className="text-sm text-slate-400">{activePlan.warmup.join(' · ')}</p>
                </div>

                <div className="overflow-x-auto border border-slate-800 rounded-lg">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-950 border-b border-slate-800 text-xs font-medium text-slate-400">
                        <th className="py-2.5 px-3">Exercise</th>
                        <th className="py-2.5 px-3 text-right">Sets</th>
                        <th className="py-2.5 px-3 text-right">Reps / Time</th>
                        <th className="py-2.5 px-3 text-right">Rest</th>
                        <th className="py-2.5 px-3">Form Cue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-sm">
                      {activePlan.exercises.map((ex, i) => (
                        <tr key={`${ex.name}-${i}`}>
                          <td className="py-2.5 px-3">
                            <p className="font-medium text-slate-100">{ex.name}</p>
                            <p className="text-xs text-slate-400">{ex.muscle_group}</p>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-100">
                            {ex.sets}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                            {ex.reps_or_duration}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                            {ex.rest_seconds}s
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-400">{ex.form_cue}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="text-xs text-slate-400 space-y-1">
                  <p>
                    <strong className="text-slate-100">Cool-Down:</strong> {activePlan.cooldown.join(' · ')}
                  </p>
                  <p>
                    <strong className="text-slate-100">Coach Notes:</strong> {activePlan.coach_notes}
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
