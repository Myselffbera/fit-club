import { useState, type FormEvent } from 'react';
import { Check, UserCheck } from 'lucide-react';
import type { ProfileData } from '../types';
import { apiFetch } from '../lib/apiClient';

interface ProfileViewProps {
  profile: ProfileData;
  onProfileUpdated: (updated: ProfileData) => Promise<void>;
}

export function ProfileView({ profile, onProfileUpdated }: ProfileViewProps) {
  const [form, setForm] = useState({
    name: profile.name,
    age: String(profile.age),
    gender: profile.gender,
    height_cm: String(profile.height_cm),
    weight_kg: String(profile.weight_kg),
    target_weight_kg: String(profile.target_weight_kg),
    activity_level: profile.activity_level,
    goal: profile.goal,
    diet_preference: profile.diet_preference,
    water_target_ml: String(profile.water_target_ml),
    medical_notes: profile.medical_notes ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          age: Number(form.age),
          gender: form.gender,
          height_cm: Number(form.height_cm),
          weight_kg: Number(form.weight_kg),
          target_weight_kg: Number(form.target_weight_kg),
          activity_level: form.activity_level,
          goal: form.goal,
          diet_preference: form.diet_preference,
          water_target_ml: Number(form.water_target_ml),
          medical_notes: form.medical_notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save profile.');
      await onProfileUpdated(data);
      setSavedBanner(true);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <section className="xl:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex items-center gap-4 pb-5 border-b border-slate-800">
          {!imgFailed ? (
            <img
              src="/src/assets/images/avatar_fitclub_member_1796536595887.jpg"
              alt={`${profile.name} Fit Club member portrait`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-16 h-16 rounded-full object-cover border border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-slate-800 border border-slate-700 text-slate-100 flex items-center justify-center font-bold text-lg shrink-0">
              {profile.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h2 className="text-xl font-bold text-slate-100">Personal Fitness Profile</h2>
            <p className="text-sm text-slate-400">
              Updating your biometrics recalculates BMR, TDEE, and daily macro targets across the entire app.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-950/60 border border-red-800/70 text-red-300 text-sm rounded-lg">
            {errorMsg}
          </div>
        )}
        {savedBanner && (
          <div className="p-3 bg-emerald-950/60 border border-emerald-800/70 text-emerald-300 text-sm rounded-lg flex items-center gap-2">
            <Check className="w-4 h-4" />
            Profile saved and nutrition targets recalculated.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Age (years)</label>
              <input
                required
                type="number"
                min="13"
                max="110"
                value={form.age}
                onChange={(e) => setForm((f) => ({ ...f, age: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Gender</label>
              <select
                value={form.gender}
                onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value as ProfileData['gender'] }))}
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Height (cm)</label>
              <input
                required
                type="number"
                step="0.5"
                min="100"
                max="250"
                value={form.height_cm}
                onChange={(e) => setForm((f) => ({ ...f, height_cm: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Current Weight (kg)</label>
              <input
                required
                type="number"
                step="0.1"
                min="25"
                max="350"
                value={form.weight_kg}
                onChange={(e) => setForm((f) => ({ ...f, weight_kg: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Target Weight (kg)</label>
              <input
                required
                type="number"
                step="0.1"
                min="25"
                max="350"
                value={form.target_weight_kg}
                onChange={(e) => setForm((f) => ({ ...f, target_weight_kg: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Water Goal (ml)</label>
              <input
                required
                type="number"
                step="100"
                min="1000"
                max="8000"
                value={form.water_target_ml}
                onChange={(e) => setForm((f) => ({ ...f, water_target_ml: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Activity Level</label>
              <select
                value={form.activity_level}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    activity_level: e.target.value as ProfileData['activity_level'],
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
              >
                <option value="sedentary">Sedentary (Desk job)</option>
                <option value="light">Lightly Active (1-3 days/wk)</option>
                <option value="moderate">Moderately Active (3-5 days/wk)</option>
                <option value="active">Very Active (6-7 days/wk)</option>
                <option value="athlete">Athlete (2x daily training)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Primary Goal</label>
              <select
                value={form.goal}
                onChange={(e) =>
                  setForm((f) => ({ ...f, goal: e.target.value as ProfileData['goal'] }))
                }
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
              >
                <option value="lose_fat">Fat Loss (-450 kcal/day)</option>
                <option value="maintain">Maintain Weight</option>
                <option value="build_muscle">Build Lean Muscle (+300 kcal)</option>
                <option value="endurance">Athletic Endurance (+180 kcal)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Dietary Preference</label>
              <select
                value={form.diet_preference}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    diet_preference: e.target.value as ProfileData['diet_preference'],
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 rounded-lg"
              >
                <option value="veg">Vegetarian</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="non_veg">Non-Vegetarian</option>
                <option value="vegan">Vegan</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Allergies, Preferences & Injury Notes
            </label>
            <textarea
              rows={3}
              value={form.medical_notes}
              onChange={(e) => setForm((f) => ({ ...f, medical_notes: e.target.value }))}
              placeholder="e.g., Lactose intolerant, mild knee discomfort during deep squats..."
              className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-800 text-slate-100 placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              {saving ? 'Recalculating & Saving...' : 'Save Profile & Targets'}
            </button>
          </div>
        </form>
      </section>

      <section className="xl:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5 h-fit">
        <div>
          <p className="text-xs font-medium text-slate-400">Mifflin-St Jeor Engine</p>
          <h3 className="text-lg font-semibold text-slate-100 mt-0.5">Calculated Daily Targets</h3>
        </div>

        <div className="divide-y divide-slate-800">
          <div className="py-3 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-200">Daily Calorie Target</p>
              <p className="text-xs text-slate-400">Adjusted for {profile.goal.replace('_', ' ')}</p>
            </div>
            <span className="text-xl font-bold font-mono tabular-nums text-emerald-400">
              {profile.calorie_target} kcal
            </span>
          </div>
          <div className="py-3 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-200">Basal Metabolic Rate (BMR)</p>
              <p className="text-xs text-slate-400">Resting energy burn</p>
            </div>
            <span className="text-base font-mono tabular-nums font-semibold text-slate-100">
              {profile.bmr} kcal
            </span>
          </div>
          <div className="py-3 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-200">Total Daily Expenditure (TDEE)</p>
              <p className="text-xs text-slate-400">Maintenance calories</p>
            </div>
            <span className="text-base font-mono tabular-nums font-semibold text-slate-100">
              {profile.tdee} kcal
            </span>
          </div>
          <div className="py-3 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-200">Body Mass Index (BMI)</p>
              <p className="text-xs text-slate-400">{profile.bmi_category}</p>
            </div>
            <span className="text-base font-mono tabular-nums font-semibold text-slate-100">
              {profile.bmi}
            </span>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800 space-y-2.5">
          <p className="text-xs font-semibold text-slate-300">Daily Macro Split</p>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg">
              <span className="text-xs text-slate-400 block">Protein</span>
              <span className="text-lg font-bold font-mono tabular-nums text-emerald-400">
                {profile.protein_target_g}g
              </span>
            </div>
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg">
              <span className="text-xs text-slate-400 block">Carbs</span>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-100">
                {profile.carbs_target_g}g
              </span>
            </div>
            <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg">
              <span className="text-xs text-slate-400 block">Fats</span>
              <span className="text-lg font-bold font-mono tabular-nums text-amber-400">
                {profile.fat_target_g}g
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
