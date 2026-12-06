import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeftRight, Plus, Search, Trash2, X } from 'lucide-react';
import type { FoodItem, FoodLogEntry, FoodReplacementOption, ProfileData } from '../types';
import { apiFetch } from '../lib/apiClient';

interface FoodTrackerViewProps {
  date: string;
  profile: ProfileData;
  foodLogs: FoodLogEntry[];
  onRefreshDashboard: () => Promise<void>;
}

const MEAL_SLOTS: Array<'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks'> = [
  'Breakfast',
  'Lunch',
  'Dinner',
  'Snacks',
];

export function FoodTrackerView({
  date,
  profile,
  foodLogs,
  onRefreshDashboard,
}: FoodTrackerViewProps) {
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [loadingFoods, setLoadingFoods] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [dietFilter, setDietFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [selectedMealSlot, setSelectedMealSlot] = useState<'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks'>('Lunch');
  const [servingsMap, setServingsMap] = useState<Record<number, number>>({});
  const [loggingId, setLoggingId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [swapTargetLog, setSwapTargetLog] = useState<FoodLogEntry | null>(null);
  const [swapPriority, setSwapPriority] = useState<'balanced' | 'higher_protein' | 'lower_calorie'>('balanced');
  const [swapOptions, setSwapOptions] = useState<FoodReplacementOption[]>([]);
  const [loadingSwaps, setLoadingSwaps] = useState(false);

  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customForm, setCustomForm] = useState({
    name: '',
    serving_size: '1 bowl (180g)',
    calories: '200',
    protein_g: '12',
    carbs_g: '24',
    fat_g: '6',
    fiber_g: '3',
    diet_type: profile.diet_preference,
    category: 'main',
  });
  const [savingCustom, setSavingCustom] = useState(false);

  async function fetchFoods() {
    setLoadingFoods(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (dietFilter !== 'all') params.set('diet', dietFilter);
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      const res = await apiFetch(`/api/foods?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load food database.');
      const data = (await res.json()) as FoodItem[];
      setFoods(data);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoadingFoods(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      fetchFoods();
    }, 150);
    return () => clearTimeout(t);
  }, [searchQuery, dietFilter, categoryFilter]);

  async function handleLogFood(food: FoodItem) {
    setLoggingId(food.id);
    setErrorMsg(null);
    try {
      const servings = servingsMap[food.id] ?? 1;
      const res = await apiFetch('/api/food-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          log_date: date,
          meal_type: selectedMealSlot,
          food_id: food.id,
          servings,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Could not log food.');
      }
      await onRefreshDashboard();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoggingId(null);
    }
  }

  async function handleDeleteLog(id: number) {
    try {
      await apiFetch(`/api/food-logs/${id}`, { method: 'DELETE' });
      await onRefreshDashboard();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  async function loadReplacements(logEntry: FoodLogEntry, priority: 'balanced' | 'higher_protein' | 'lower_calorie') {
    setSwapTargetLog(logEntry);
    setSwapPriority(priority);
    if (!logEntry.food_id) {
      const matched = foods.find((f) =>
        f.name.toLowerCase().includes(logEntry.food_name.toLowerCase().split(' ')[0])
      );
      if (!matched) {
        setSwapOptions([]);
        return;
      }
      logEntry = { ...logEntry, food_id: matched.id };
    }

    setLoadingSwaps(true);
    try {
      const res = await apiFetch(`/api/foods/${logEntry.food_id}/replacements?priority=${priority}`);
      if (!res.ok) throw new Error('Could not find replacements.');
      const data = await res.json();
      setSwapOptions(data.replacements ?? []);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoadingSwaps(false);
    }
  }

  async function handleApplySwap(replacementFoodId: number) {
    if (!swapTargetLog) return;
    try {
      const res = await apiFetch(`/api/food-logs/${swapTargetLog.id}/swap`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ replacement_food_id: replacementFoodId }),
      });
      if (!res.ok) throw new Error('Swap failed.');
      setSwapTargetLog(null);
      await onRefreshDashboard();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  async function handleCreateCustomFood(e: FormEvent) {
    e.preventDefault();
    setSavingCustom(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/foods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...customForm,
          calories: Number(customForm.calories),
          protein_g: Number(customForm.protein_g),
          carbs_g: Number(customForm.carbs_g),
          fat_g: Number(customForm.fat_g),
          fiber_g: Number(customForm.fiber_g),
        }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Failed to add custom food.');
      }
      setShowCustomModal(false);
      setCustomForm({
        name: '',
        serving_size: '1 bowl (180g)',
        calories: '200',
        protein_g: '12',
        carbs_g: '24',
        fat_g: '6',
        fiber_g: '3',
        diet_type: profile.diet_preference,
        category: 'main',
      });
      await fetchFoods();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSavingCustom(false);
    }
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3 bg-red-950/60 border border-red-800/70 text-red-300 text-sm rounded-lg flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-red-400 hover:text-red-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Meal Diary */}
        <section className="xl:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-100">Daily Food Diary</h2>
              <p className="text-xs text-slate-400">
                {date} · Tap Swap on any logged food for macro-matched alternatives
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-800">
            {MEAL_SLOTS.map((slot) => {
              const items = foodLogs.filter((f) => f.meal_type === slot);
              const slotCals = Math.round(items.reduce((s, i) => s + i.calories, 0));
              const slotProtein = items.reduce((s, i) => s + i.protein_g, 0).toFixed(1);

              return (
                <div key={slot} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <h3 className="text-sm font-semibold text-slate-100">{slot}</h3>
                      <span className="text-xs font-mono tabular-nums text-slate-400">
                        {slotCals} kcal · {slotProtein}g P
                      </span>
                    </div>
                    <button
                      onClick={() => setSelectedMealSlot(slot)}
                      className={`text-xs font-medium px-2.5 py-1 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        selectedMealSlot === slot
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                      }`}
                    >
                      {selectedMealSlot === slot ? 'Active Slot' : '+ Add Here'}
                    </button>
                  </div>

                  {items.length === 0 ? (
                    <p className="text-xs text-slate-500 py-1">No items logged for {slot.toLowerCase()}.</p>
                  ) : (
                    <div className="divide-y divide-slate-800/70">
                      {items.map((item) => (
                        <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-200 truncate">
                              {item.food_name}
                            </p>
                            <p className="text-xs text-slate-400 font-mono tabular-nums">
                              {item.servings}x · {item.calories} kcal · P {item.protein_g}g · C {item.carbs_g}g · F {item.fat_g}g
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => loadReplacements(item, 'balanced')}
                              title="Smart Food Replacement"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-emerald-400 hover:bg-emerald-950/60 rounded-md transition-colors cursor-pointer"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                              Swap
                            </button>
                            <button
                              onClick={() => handleDeleteLog(item.id)}
                              title="Remove entry"
                              className="p-1.5 text-slate-500 hover:text-red-400 rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Indian & Fitness Food Database */}
        <section className="xl:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-100">Indian & Everyday Food Database</h2>
              <p className="text-xs text-slate-400">
                Logging into <strong className="text-slate-100">{selectedMealSlot}</strong> · {foods.length} items shown
              </p>
            </div>
            <button
              onClick={() => setShowCustomModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-white text-slate-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Custom Food
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Poha, Paneer, Chicken, Dal, Oats..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                value={dietFilter}
                onChange={(e) => setDietFilter(e.target.value)}
                aria-label="Filter by diet type"
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">All Diets</option>
                <option value="veg">Vegetarian</option>
                <option value="vegan">Vegan</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="non_veg">Non-Veg</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by food category"
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">All Categories</option>
                <option value="breakfast">Breakfast</option>
                <option value="main">Mains & Curries</option>
                <option value="protein">High Protein</option>
                <option value="grain">Roti & Grains</option>
                <option value="snack">Snacks</option>
                <option value="beverage">Beverages</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg w-fit">
            {MEAL_SLOTS.map((slot) => (
              <button
                key={slot}
                onClick={() => setSelectedMealSlot(slot)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedMealSlot === slot
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {slot}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto border border-slate-800 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-950 border-b border-slate-800 text-xs font-medium text-slate-400">
                  <th className="py-2.5 px-3">Food & Serving</th>
                  <th className="py-2.5 px-3 text-right">Cal</th>
                  <th className="py-2.5 px-3 text-right">P / C / F (g)</th>
                  <th className="py-2.5 px-3 text-right">Servings</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {loadingFoods ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Loading food database...
                    </td>
                  </tr>
                ) : foods.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No matching foods found. Try clearing filters or add a custom food.
                    </td>
                  </tr>
                ) : (
                  foods.map((food) => {
                    const servings = servingsMap[food.id] ?? 1;
                    return (
                      <tr key={food.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-slate-100">{food.name}</p>
                          <p className="text-xs text-slate-400">
                            {food.serving_size} · {food.diet_type.replace('_', '-')} · {food.category}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-100 whitespace-nowrap">
                          {Math.round(food.calories * servings)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-400 whitespace-nowrap">
                          {(food.protein_g * servings).toFixed(1)} / {(food.carbs_g * servings).toFixed(1)} /{' '}
                          {(food.fat_g * servings).toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <select
                            aria-label={`Servings for ${food.name}`}
                            value={servings}
                            onChange={(e) =>
                              setServingsMap((prev) => ({ ...prev, [food.id]: Number(e.target.value) }))
                            }
                            className="px-2 py-1 text-xs font-mono bg-slate-950 border border-slate-800 text-slate-100 rounded"
                          >
                            <option value={0.5}>0.5x</option>
                            <option value={1}>1x</option>
                            <option value={1.5}>1.5x</option>
                            <option value={2}>2x</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            onClick={() => handleLogFood(food)}
                            disabled={loggingId === food.id}
                            className="px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
                          >
                            {loggingId === food.id ? 'Adding...' : 'Log'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Smart Food Replacement Modal */}
      {swapTargetLog && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Smart Food Replacement"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-xl w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-emerald-400">Smart Food Replacement</p>
                <h3 className="text-lg font-semibold text-slate-100">
                  Swap "{swapTargetLog.food_name}"
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                  Current: {swapTargetLog.calories} kcal · P {swapTargetLog.protein_g}g · Diet filter: {profile.diet_preference}
                </p>
              </div>
              <button
                onClick={() => setSwapTargetLog(null)}
                className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg w-fit">
              {[
                { key: 'balanced', label: 'Balanced Match' },
                { key: 'higher_protein', label: 'Higher Protein' },
                { key: 'lower_calorie', label: 'Lower Calorie' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() =>
                    loadReplacements(
                      swapTargetLog,
                      opt.key as 'balanced' | 'higher_protein' | 'lower_calorie'
                    )
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    swapPriority === opt.key
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {loadingSwaps ? (
              <div className="py-8 text-center text-sm text-slate-400">
                Finding compatible swaps...
              </div>
            ) : swapOptions.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">
                No direct database swaps found for this item. Try logging from the food search table directly.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg">
                {swapOptions.map((opt) => (
                  <div
                    key={opt.food.id}
                    className="p-3.5 flex items-center justify-between gap-4 hover:bg-slate-800/50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-100">{opt.food.name}</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {opt.food.serving_size} · {opt.reason}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-300 mt-1">
                        {opt.food.calories} kcal ({opt.calorie_delta >= 0 ? `+${opt.calorie_delta}` : opt.calorie_delta}) · P {opt.food.protein_g}g ({opt.protein_delta >= 0 ? `+${opt.protein_delta}` : opt.protein_delta}g)
                      </p>
                    </div>
                    <button
                      onClick={() => handleApplySwap(opt.food.id)}
                      className="px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Use Swap
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Custom Food Modal */}
      {showCustomModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add Custom Food"
        >
          <form
            onSubmit={handleCreateCustomFood}
            className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-100">Add Custom Food</h3>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Food Name</label>
                <input
                  required
                  type="text"
                  value={customForm.name}
                  onChange={(e) => setCustomForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g., Home Paneer Wrap"
                  className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Serving Size</label>
                  <input
                    required
                    type="text"
                    value={customForm.serving_size}
                    onChange={(e) => setCustomForm((f) => ({ ...f, serving_size: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Calories (kcal)</label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={customForm.calories}
                    onChange={(e) => setCustomForm((f) => ({ ...f, calories: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Protein (g)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={customForm.protein_g}
                    onChange={(e) => setCustomForm((f) => ({ ...f, protein_g: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Carbs (g)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={customForm.carbs_g}
                    onChange={(e) => setCustomForm((f) => ({ ...f, carbs_g: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Fat (g)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={customForm.fat_g}
                    onChange={(e) => setCustomForm((f) => ({ ...f, fat_g: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Diet Type</label>
                  <select
                    value={customForm.diet_type}
                    onChange={(e) => setCustomForm((f) => ({ ...f, diet_type: e.target.value as ProfileData['diet_preference'] }))}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  >
                    <option value="veg">Vegetarian</option>
                    <option value="vegan">Vegan</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="non_veg">Non-Veg</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
                  <select
                    value={customForm.category}
                    onChange={(e) => setCustomForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  >
                    <option value="breakfast">Breakfast</option>
                    <option value="main">Main Dish</option>
                    <option value="protein">High Protein</option>
                    <option value="grain">Grain</option>
                    <option value="snack">Snack</option>
                    <option value="beverage">Beverage</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-400 hover:text-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCustom}
                className="px-4 py-2 text-sm font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {savingCustom ? 'Saving...' : 'Save Food'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
