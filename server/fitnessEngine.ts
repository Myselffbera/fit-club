export type Gender = 'male' | 'female' | 'other';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete';
export type FitnessGoal = 'lose_fat' | 'maintain' | 'build_muscle' | 'endurance';
export type DietPreference = 'veg' | 'eggetarian' | 'non_veg' | 'vegan';

export interface UserProfileInput {
  name: string;
  age: number;
  gender: Gender;
  height_cm: number;
  weight_kg: number;
  target_weight_kg: number;
  activity_level: ActivityLevel;
  goal: FitnessGoal;
  diet_preference: DietPreference;
  medical_notes: string;
  water_target_ml: number;
}

export interface CalculatedTargets {
  bmr: number;
  tdee: number;
  calorie_target: number;
  protein_target_g: number;
  carbs_target_g: number;
  fat_target_g: number;
  bmi: number;
  bmi_category: string;
}

export interface FoodItem {
  id: number;
  name: string;
  serving_size: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  diet_type: string;
  category: string;
  is_custom: number;
}

export interface FoodReplacementOption {
  food: FoodItem;
  calorie_delta: number;
  protein_delta: number;
  reason: string;
  match_score: number;
}

export interface HabitScoreBreakdown {
  total_score: number;
  grade_label: string;
  streak_days: number;
  pillars: {
    calorie_adherence: { score: number; max: number; detail: string };
    protein_hit: { score: number; max: number; detail: string };
    hydration: { score: number; max: number; detail: string };
    activity_consistency: { score: number; max: number; detail: string };
  };
}

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  athlete: 1.9,
};

export function calculateNutritionTargets(profile: UserProfileInput): CalculatedTargets {
  const baseBmr = 10 * profile.weight_kg + 6.25 * profile.height_cm - 5 * profile.age;
  const genderOffset = profile.gender === 'male' ? 5 : profile.gender === 'female' ? -161 : -78;
  const bmr = Math.round(Math.max(1000, baseBmr + genderOffset));

  const multiplier = ACTIVITY_MULTIPLIERS[profile.activity_level] ?? 1.55;
  const tdee = Math.round(bmr * multiplier);

  let calorie_target = tdee;
  if (profile.goal === 'lose_fat') {
    calorie_target = Math.max(1200, tdee - 450);
  } else if (profile.goal === 'build_muscle') {
    calorie_target = tdee + 300;
  } else if (profile.goal === 'endurance') {
    calorie_target = tdee + 180;
  }

  // Macro calculation grounded in body weight & goal
  const proteinPerKg =
    profile.goal === 'build_muscle' ? 2.0 : profile.goal === 'lose_fat' ? 1.8 : 1.5;
  const protein_target_g = Math.round(profile.weight_kg * proteinPerKg);
  const fatCalories = Math.round(calorie_target * 0.25);
  const fat_target_g = Math.round(fatCalories / 9);
  const remainingCalories = Math.max(200, calorie_target - protein_target_g * 4 - fat_target_g * 9);
  const carbs_target_g = Math.round(remainingCalories / 4);

  const heightM = profile.height_cm / 100;
  const bmi = heightM > 0 ? Number((profile.weight_kg / (heightM * heightM)).toFixed(1)) : 22.0;

  let bmi_category = 'Normal';
  if (bmi < 18.5) bmi_category = 'Underweight';
  else if (bmi < 25) bmi_category = 'Normal';
  else if (bmi < 30) bmi_category = 'Overweight';
  else bmi_category = 'Obese';

  return {
    bmr,
    tdee,
    calorie_target,
    protein_target_g,
    carbs_target_g,
    fat_target_g,
    bmi,
    bmi_category,
  };
}

export function isDietCompatible(foodDietType: string, userPref: DietPreference): boolean {
  if (userPref === 'non_veg') return true;
  if (userPref === 'eggetarian') return foodDietType !== 'non_veg';
  if (userPref === 'veg') return foodDietType === 'veg' || foodDietType === 'vegan';
  return foodDietType === 'vegan';
}

export function findSmartFoodReplacements(
  sourceFood: FoodItem,
  allFoods: FoodItem[],
  userPref: DietPreference,
  priority: 'higher_protein' | 'lower_calorie' | 'balanced' = 'balanced'
): FoodReplacementOption[] {
  const candidates = allFoods.filter(
    (f) => f.id !== sourceFood.id && isDietCompatible(f.diet_type, userPref)
  );

  const scored: FoodReplacementOption[] = candidates
    .map((candidate) => {
      const calorieDelta = Math.round(candidate.calories - sourceFood.calories);
      const proteinDelta = Number((candidate.protein_g - sourceFood.protein_g).toFixed(1));
      const sameCategoryBonus = candidate.category === sourceFood.category ? 20 : 0;

      let matchScore = 50 + sameCategoryBonus;
      const reasons: string[] = [];

      if (priority === 'higher_protein') {
        if (proteinDelta > 0) {
          matchScore += Math.min(35, proteinDelta * 2);
          reasons.push(`+${proteinDelta}g more protein`);
        } else {
          matchScore -= 25;
        }
        if (calorieDelta <= 30) {
          matchScore += 10;
          if (calorieDelta < 0) reasons.push(`${Math.abs(calorieDelta)} fewer kcal`);
        }
      } else if (priority === 'lower_calorie') {
        if (calorieDelta < 0) {
          matchScore += Math.min(35, Math.abs(calorieDelta) / 4);
          reasons.push(`${Math.abs(calorieDelta)} fewer kcal`);
        } else {
          matchScore -= 25;
        }
        if (proteinDelta >= 0) {
          matchScore += 12;
          if (proteinDelta > 0) reasons.push(`+${proteinDelta}g protein`);
        }
      } else {
        // Balanced: close in calories or better protein-to-calorie ratio
        const calDiff = Math.abs(calorieDelta);
        matchScore += Math.max(0, 25 - calDiff / 8);
        if (proteinDelta >= 2) {
          matchScore += 15;
          reasons.push(`+${proteinDelta}g protein`);
        }
        if (calorieDelta <= -20) {
          matchScore += 10;
          reasons.push(`${Math.abs(calorieDelta)} kcal lighter`);
        }
        if (candidate.fiber_g > sourceFood.fiber_g + 1) {
          reasons.push(`+${(candidate.fiber_g - sourceFood.fiber_g).toFixed(1)}g fiber`);
        }
      }

      if (reasons.length === 0) {
        reasons.push(
          candidate.category === sourceFood.category
            ? 'Similar meal slot with balanced macros'
            : 'Fits dietary preference and calorie budget'
        );
      }

      return {
        food: candidate,
        calorie_delta: calorieDelta,
        protein_delta: proteinDelta,
        reason: reasons.slice(0, 2).join(' · '),
        match_score: Math.round(Math.max(0, Math.min(100, matchScore))),
      };
    })
    .filter((item) => item.match_score >= 45)
    .sort((a, b) => b.match_score - a.match_score)
    .slice(0, 5);

  return scored;
}

export function computeHabitScore(params: {
  consumedCalories: number;
  burnedCalories: number;
  calorieTarget: number;
  consumedProtein: number;
  proteinTarget: number;
  waterMl: number;
  waterTargetMl: number;
  workoutsToday: number;
  mealsLoggedToday: number;
  streakDays: number;
}): HabitScoreBreakdown {
  const netCalories = Math.max(0, params.consumedCalories - params.burnedCalories * 0.5);
  const calorieRatio = params.calorieTarget > 0 ? netCalories / params.calorieTarget : 0;

  let calorieScore = 0;
  let calorieDetail = 'No meals logged yet';
  if (params.mealsLoggedToday > 0) {
    const deviation = Math.abs(1 - calorieRatio);
    if (deviation <= 0.1) {
      calorieScore = 30;
      calorieDetail = 'Within 10% of daily calorie target';
    } else if (deviation <= 0.25) {
      calorieScore = 22;
      calorieDetail = 'Within 25% of daily calorie target';
    } else if (deviation <= 0.45) {
      calorieScore = 14;
      calorieDetail = calorieRatio < 1 ? 'Under calorie target' : 'Above calorie target';
    } else {
      calorieScore = 8;
      calorieDetail = calorieRatio < 1 ? 'Still building toward target' : 'Significantly over target';
    }
  }

  const proteinPct = params.proteinTarget > 0 ? params.consumedProtein / params.proteinTarget : 0;
  const proteinScore = Math.min(25, Math.round(proteinPct * 25));
  const proteinDetail =
    params.proteinTarget > 0
      ? `${Math.round(params.consumedProtein)}g / ${params.proteinTarget}g (${Math.round(proteinPct * 100)}%)`
      : 'Set profile protein target';

  const waterPct = params.waterTargetMl > 0 ? params.waterMl / params.waterTargetMl : 0;
  const hydrationScore = Math.min(20, Math.round(waterPct * 20));
  const hydrationDetail = `${params.waterMl}ml / ${params.waterTargetMl}ml`;

  const workoutPts = params.workoutsToday > 0 ? 15 : 0;
  const loggingPts = Math.min(10, params.mealsLoggedToday * 3);
  const activityScore = workoutPts + loggingPts;
  const activityDetail =
    params.workoutsToday > 0
      ? `${params.workoutsToday} workout + ${params.mealsLoggedToday} meals logged`
      : `${params.mealsLoggedToday} meals logged · Add workout for +15 pts`;

  const totalScore = Math.min(100, calorieScore + proteinScore + hydrationScore + activityScore);

  let gradeLabel = 'Getting Started';
  if (totalScore >= 85) gradeLabel = 'Peak Consistency';
  else if (totalScore >= 70) gradeLabel = 'Strong Momentum';
  else if (totalScore >= 50) gradeLabel = 'Building Rhythm';

  return {
    total_score: totalScore,
    grade_label: gradeLabel,
    streak_days: params.streakDays,
    pillars: {
      calorie_adherence: { score: calorieScore, max: 30, detail: calorieDetail },
      protein_hit: { score: proteinScore, max: 25, detail: proteinDetail },
      hydration: { score: hydrationScore, max: 20, detail: hydrationDetail },
      activity_consistency: { score: activityScore, max: 25, detail: activityDetail },
    },
  };
}
