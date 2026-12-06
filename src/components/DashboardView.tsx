import { useState, type FormEvent } from 'react';
import { ArrowRight, Droplets, Flame, Plus, Scale, Sparkles, Utensils } from 'lucide-react';
import type { DashboardPayload, NavTab } from '../types';
import { CalorieTrendChart, WeightTrendChart } from './Charts';

interface DashboardViewProps {
  data: DashboardPayload;
  onNavigate: (tab: NavTab) => void;
  onAdjustWater: (deltaMl: number) => Promise<void>;
  onLogWeight: (weightKg: number, notes: string) => Promise<void>;
  onQuickOpenFoodModal: () => void;
}

export function DashboardView({
  data,
  onNavigate,
  onAdjustWater,
  onLogWeight,
  onQuickOpenFoodModal,
}: DashboardViewProps) {
  const { profile, summary, habit_score, trend, weight_history, food_logs, workout_logs } = data;

  const [weightInput, setWeightInput] = useState(String(profile.weight_kg));
  const [weightSaving, setWeightSaving] = useState(false);

  const calorieProgressPct = Math.min(
    100,
    Math.round((summary.calories_consumed / Math.max(1, summary.calorie_goal)) * 100)
  );
  const isOverCalories = summary.calories_remaining < 0;

  const macroRows = [
    {
      label: 'Protein',
      current: summary.protein_g,
      target: profile.protein_target_g,
      barColor: 'bg-emerald-500',
    },
    {
      label: 'Carbohydrates',
      current: summary.carbs_g,
      target: profile.carbs_target_g,
      barColor: 'bg-slate-200',
    },
    {
      label: 'Healthy Fats',
      current: summary.fat_g,
      target: profile.fat_target_g,
      barColor: 'bg-amber-400',
    },
  ];

  const waterPct = Math.min(
    100,
    Math.round((summary.water_ml / Math.max(1, profile.water_target_ml)) * 100)
  );

  async function handleWeightSubmit(e: FormEvent) {
    e.preventDefault();
    const val = Number(weightInput);
    if (!Number.isFinite(val) || val < 25 || val > 350) return;
    setWeightSaving(true);
    try {
      await onLogWeight(val, 'Dashboard check-in');
    } finally {
      setWeightSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Calorie Budget & Macro Ledger */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-400">
                Daily Calorie Balance · {data.date}
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-slate-100 mt-1">
                {isOverCalories
                  ? `${Math.abs(summary.calories_remaining)} kcal over budget`
                  : `${summary.calories_remaining} kcal remaining`}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onQuickOpenFoodModal}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Log Food
              </button>
              <button
                onClick={() => onNavigate('diet_planner')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-emerald-400" />
                AI Meal Plan
              </button>
            </div>
          </div>

          {/* MyFitnessPal-style Equation Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 my-5 border-y border-slate-800">
            <div>
              <span className="text-xs text-slate-400 block">Base Goal</span>
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-100">
                {summary.calorie_goal}
              </span>
              <span className="text-xs text-slate-500 ml-1">kcal</span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block">Food Logged</span>
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-100">
                {summary.calories_consumed}
              </span>
              <span className="text-xs text-slate-500 ml-1">kcal</span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block">Exercise Burned</span>
              <span className="text-2xl font-bold font-mono tabular-nums text-emerald-400">
                +{summary.calories_burned}
              </span>
              <span className="text-xs text-slate-500 ml-1">kcal</span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block">Net Remaining</span>
              <span
                className={`text-2xl font-bold font-mono tabular-nums ${
                  isOverCalories ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {summary.calories_remaining}
              </span>
              <span className="text-xs text-slate-500 ml-1">kcal</span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-2 mb-6">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Intake Progress</span>
              <span className="font-mono tabular-nums font-medium text-slate-200">
                {calorieProgressPct}% of base goal
              </span>
            </div>
            <div className="h-2.5 w-full bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isOverCalories ? 'bg-red-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${calorieProgressPct}%` }}
              />
            </div>
          </div>

          {/* Macros Split */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {macroRows.map((macro) => {
              const pct = Math.min(100, Math.round((macro.current / Math.max(1, macro.target)) * 100));
              return (
                <div key={macro.label} className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-medium text-slate-300">{macro.label}</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      <strong className="text-slate-100">{Math.round(macro.current)}g</strong> / {macro.target}g
                    </span>
                  </div>
                  <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${macro.barColor} rounded-full transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Habit Score Card */}
        <div className="xl:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-400">
                  Daily Habit Score · {habit_score.streak_days} day streak
                </p>
                <h3 className="text-lg font-semibold text-slate-100 mt-0.5">
                  {habit_score.grade_label}
                </h3>
              </div>
              <div className="text-right">
                <span className="text-3xl font-bold font-mono tabular-nums text-emerald-400">
                  {habit_score.total_score}
                </span>
                <span className="text-sm font-mono text-slate-500">/100</span>
              </div>
            </div>

            <div className="mt-5 divide-y divide-slate-800">
              {[
                { label: 'Calorie Adherence', ...habit_score.pillars.calorie_adherence },
                { label: 'Protein Hit Rate', ...habit_score.pillars.protein_hit },
                { label: 'Hydration Target', ...habit_score.pillars.hydration },
                { label: 'Training & Logging', ...habit_score.pillars.activity_consistency },
              ].map((pillar) => (
                <div key={pillar.label} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-200">{pillar.label}</p>
                    <p className="text-xs text-slate-400 truncate">{pillar.detail}</p>
                  </div>
                  <span className="text-sm font-mono tabular-nums font-semibold text-slate-100 shrink-0">
                    {pillar.score}/{pillar.max}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => onNavigate('community')}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Share Progress to Fit Club
            <ArrowRight className="w-4 h-4 text-emerald-400" />
          </button>
        </div>
      </section>

      {/* Analytics Row: 7-Day Calorie Trend + Weight & Hydration */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                7-Day Calorie & Activity Trend
              </h3>
              <p className="text-xs text-slate-400">
                Daily food intake vs exercise expenditure against your {profile.calorie_target} kcal target
              </p>
            </div>
            <button
              onClick={() => onNavigate('food_tracker')}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap cursor-pointer"
            >
              Open Food Diary
            </button>
          </div>
          <CalorieTrendChart data={trend} targetCalories={profile.calorie_target} />
        </div>

        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-slate-300" />
                <h3 className="text-base font-semibold text-slate-100">Weight Progress</h3>
              </div>
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                BMI {profile.bmi} ({profile.bmi_category})
              </span>
            </div>
            <WeightTrendChart data={weight_history} targetWeightKg={profile.target_weight_kg} />

            <form onSubmit={handleWeightSubmit} className="mt-4 flex items-center gap-2">
              <label htmlFor="quick-weight" className="sr-only">
                Today's weight in kg
              </label>
              <input
                id="quick-weight"
                type="number"
                step="0.1"
                min="25"
                max="350"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="w-28 px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-950 border border-slate-800 text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <span className="text-xs text-slate-400">kg</span>
              <button
                type="submit"
                disabled={weightSaving}
                className="ml-auto px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-white text-slate-900 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                {weightSaving ? 'Saving...' : 'Check In Weight'}
              </button>
            </form>
          </div>

          {/* Water Tracker */}
          <div className="pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-sky-400" />
                <span className="text-sm font-semibold text-slate-100">Hydration</span>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {summary.water_ml} / {profile.water_target_ml} ml ({waterPct}%)
              </span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden mb-3">
              <div
                className="h-full bg-sky-500 rounded-full transition-all duration-300"
                style={{ width: `${waterPct}%` }}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onAdjustWater(250)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                +250 ml Glass
              </button>
              <button
                onClick={() => onAdjustWater(500)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                +500 ml Bottle
              </button>
              <button
                onClick={() => onAdjustWater(-250)}
                className="px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer ml-auto"
              >
                -250 ml
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Today's Activity & Meal Snapshot */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-slate-300" />
              <h3 className="text-base font-semibold text-slate-100">Today's Food Logs</h3>
            </div>
            <button
              onClick={() => onNavigate('food_tracker')}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap cursor-pointer"
            >
              Manage & Swap Foods
            </button>
          </div>
          {food_logs.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              No meals logged for {data.date} yet. Click "Log Food" to start tracking.
            </div>
          ) : (
            <div className="divide-y divide-slate-800">
              {food_logs.slice(0, 5).map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">{item.food_name}</p>
                    <p className="text-xs text-slate-400">
                      {item.meal_type} · {item.servings}x serving · P {item.protein_g}g · C {item.carbs_g}g · F {item.fat_g}g
                    </p>
                  </div>
                  <span className="text-sm font-mono tabular-nums font-semibold text-slate-100 shrink-0">
                    {item.calories} kcal
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-emerald-400" />
              <h3 className="text-base font-semibold text-slate-100">Today's Workouts</h3>
            </div>
            <button
              onClick={() => onNavigate('workouts')}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap cursor-pointer"
            >
              Plan or Log Workout
            </button>
          </div>
          {workout_logs.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              No workouts logged for {data.date}. Head to Workouts to generate or log a session.
            </div>
          ) : (
            <div className="divide-y divide-slate-800">
              {workout_logs.map((w) => (
                <div key={w.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">{w.title}</p>
                    <p className="text-xs text-slate-400">
                      {w.category} · {w.duration_min} min · {w.intensity} intensity
                    </p>
                  </div>
                  <span className="text-sm font-mono tabular-nums font-semibold text-emerald-400 shrink-0">
                    -{w.calories_burned} kcal
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
