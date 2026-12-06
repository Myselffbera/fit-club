import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, Plus, Sparkles } from 'lucide-react';
import type { GeneratedDietPlan, GeneratedMealSlot, ProfileData, SavedDietPlanRow } from '../types';
import { apiFetch } from '../lib/apiClient';

interface DietPlannerViewProps {
  date: string;
  profile: ProfileData;
  onRefreshDashboard: () => Promise<void>;
}

export function DietPlannerView({ date, profile, onRefreshDashboard }: DietPlannerViewProps) {
  const [cuisineFocus, setCuisineFocus] = useState('Balanced Indian Home-Cooked & High-Protein');
  const [mealCount, setMealCount] = useState(4);
  const [specialRequest, setSpecialRequest] = useState('');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activePlan, setActivePlan] = useState<GeneratedDietPlan | null>(null);
  const [savedPlans, setSavedPlans] = useState<SavedDietPlanRow[]>([]);
  const [loggedSlots, setLoggedSlots] = useState<Record<string, boolean>>({});

  async function loadSavedPlans() {
    try {
      const res = await apiFetch('/api/diet-plans');
      if (res.ok) {
        const rows = (await res.json()) as SavedDietPlanRow[];
        setSavedPlans(rows);
        if (!activePlan && rows.length > 0) {
          setActivePlan(rows[0].plan);
        }
      }
    } catch {
      // ignore initial empty fetch
    }
  }

  useEffect(() => {
    loadSavedPlans();
  }, []);

  async function handleGeneratePlan(e: FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setErrorMsg(null);
    setLoggedSlots({});
    try {
      const res = await apiFetch('/api/ai/diet-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cuisine_focus: cuisineFocus,
          meal_count: mealCount,
          special_request: specialRequest,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate AI diet plan.');
      }
      setActivePlan(data.plan);
      await loadSavedPlans();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleLogMealSlot(slot: GeneratedMealSlot) {
    try {
      const res = await apiFetch('/api/ai/diet-plan/log-slot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          log_date: date,
          meal_type: slot.meal_type,
          items: slot.items,
        }),
      });
      if (!res.ok) throw new Error('Failed to log meal slot.');
      setLoggedSlots((prev) => ({ ...prev, [slot.meal_type]: true }));
      await onRefreshDashboard();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Configuration Form */}
        <section className="xl:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5 h-fit">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Smart AI Diet Planner</h2>
            <p className="text-xs text-slate-400 mt-1">
              Tailored to {profile.name}'s targets: {profile.calorie_target} kcal · {profile.protein_target_g}g protein · {profile.diet_preference}
            </p>
          </div>

          <form onSubmit={handleGeneratePlan} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Cuisine & Meal Style
              </label>
              <select
                value={cuisineFocus}
                onChange={(e) => setCuisineFocus(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="Balanced Indian Home-Cooked & High-Protein">
                  Indian Home-Cooked & High-Protein
                </option>
                <option value="South Indian Light & Gut-Friendly">
                  South Indian Light & Gut-Friendly
                </option>
                <option value="North Indian Everyday Tiffin Friendly">
                  North Indian Everyday Tiffin Friendly
                </option>
                <option value="Quick 15-Minute Prep & Smoothies">
                  Quick 15-Minute Prep & Smoothies
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Daily Meal Slots
              </label>
              <div className="grid grid-cols-3 gap-2 p-1 bg-slate-950 border border-slate-800 rounded-lg">
                {[3, 4, 5].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setMealCount(count)}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      mealCount === count
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {count} Meals
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Custom Focus or Ingredients
              </label>
              <textarea
                rows={3}
                value={specialRequest}
                onChange={(e) => setSpecialRequest(e.target.value)}
                placeholder="e.g., Include paneer or soya chunks for dinner, avoid dairy at breakfast..."
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating AI Diet Plan...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Smart Diet Plan
                </>
              )}
            </button>
          </form>

          {savedPlans.length > 0 && (
            <div className="pt-4 border-t border-slate-800">
              <p className="text-xs font-semibold text-slate-300 mb-2">Recent Saved Plans</p>
              <div className="divide-y divide-slate-800">
                {savedPlans.slice(0, 4).map((sp) => (
                  <button
                    key={sp.id}
                    onClick={() => {
                      setActivePlan(sp.plan);
                      setLoggedSlots({});
                    }}
                    className="w-full py-2 text-left hover:bg-slate-800/50 transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-medium text-slate-100 truncate">{sp.title}</p>
                    <p className="text-[11px] font-mono text-slate-400">
                      {sp.plan_date} · {Math.round(sp.plan.total_calories)} kcal · {Math.round(sp.plan.total_protein_g)}g P
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Active Plan Display */}
        <section className="xl:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-6">
          {errorMsg && (
            <div className="mb-4 p-3 bg-red-950/60 border border-red-800/70 text-red-300 text-sm rounded-lg">
              {errorMsg}
            </div>
          )}

          {!activePlan ? (
            <div className="py-16 text-center max-w-md mx-auto space-y-3">
              <Sparkles className="w-8 h-8 text-emerald-400 mx-auto" />
              <h3 className="text-lg font-semibold text-slate-100">
                Generate Your Personalized AI Meal Plan
              </h3>
              <p className="text-sm text-slate-400">
                Fit Club combines your Mifflin-St Jeor calorie target ({profile.calorie_target} kcal) with our Indian & everyday nutrition database to build practical daily meals.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-800">
                <div>
                  <p className="text-xs font-medium text-emerald-400">AI Personalized Plan</p>
                  <h3 className="text-xl font-bold text-slate-100 mt-0.5">{activePlan.title}</h3>
                  <p className="text-sm text-slate-400 mt-1 max-w-2xl">
                    {activePlan.strategy_summary}
                  </p>
                </div>
                <div className="flex items-center gap-6 text-right font-mono tabular-nums">
                  <div>
                    <span className="text-xs text-slate-400 block">Calories</span>
                    <span className="text-lg font-bold text-slate-100">
                      {Math.round(activePlan.total_calories)}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Protein</span>
                    <span className="text-lg font-bold text-emerald-400">
                      {Math.round(activePlan.total_protein_g)}g
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Carbs / Fat</span>
                    <span className="text-sm font-semibold text-slate-200">
                      {Math.round(activePlan.total_carbs_g)}g / {Math.round(activePlan.total_fat_g)}g
                    </span>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-slate-800">
                {activePlan.meals.map((slot) => {
                  const isLogged = Boolean(loggedSlots[slot.meal_type]);
                  return (
                    <div key={slot.meal_type} className="py-5 first:pt-0 last:pb-0 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h4 className="text-base font-semibold text-slate-100">
                            {slot.meal_type}
                          </h4>
                          <p className="text-xs text-slate-400 font-mono tabular-nums">
                            {slot.time_suggestion} · {Math.round(slot.slot_calories)} kcal · {Math.round(slot.slot_protein_g)}g protein
                          </p>
                        </div>
                        <button
                          onClick={() => handleLogMealSlot(slot)}
                          disabled={isLogged}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                            isLogged
                              ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-700/60'
                              : 'bg-slate-100 hover:bg-white text-slate-900'
                          }`}
                        >
                          {isLogged ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Logged to {date}
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" />
                              Log Meal to Tracker
                            </>
                          )}
                        </button>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="text-xs text-slate-400 border-b border-slate-800">
                              <th className="py-1.5 font-medium">Dish / Portion</th>
                              <th className="py-1.5 font-medium">Prep Note</th>
                              <th className="py-1.5 font-medium text-right">Cal</th>
                              <th className="py-1.5 font-medium text-right">P / C / F</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/70 text-sm">
                            {slot.items.map((item, idx) => (
                              <tr key={`${slot.meal_type}-${idx}`}>
                                <td className="py-2 pr-3">
                                  <span className="font-medium text-slate-100">{item.food_name}</span>
                                  <span className="block text-xs text-slate-400">{item.serving_size}</span>
                                </td>
                                <td className="py-2 pr-3 text-xs text-slate-400">{item.prep_note}</td>
                                <td className="py-2 text-right font-mono tabular-nums font-medium text-slate-100 whitespace-nowrap">
                                  {Math.round(item.calories)}
                                </td>
                                <td className="py-2 pl-3 text-right font-mono tabular-nums text-xs text-slate-400 whitespace-nowrap">
                                  {item.protein_g}g / {item.carbs_g}g / {item.fat_g}g
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-slate-800 text-xs text-slate-400">
                <strong className="text-slate-100">Hydration Guidance:</strong> {activePlan.hydration_tip}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
