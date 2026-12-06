export type NavTab =
  | 'dashboard'
  | 'community'
  | 'food_tracker'
  | 'diet_planner'
  | 'workouts'
  | 'profile'
  | 'coach';

export interface ProfileData {
  id: number;
  name: string;
  age: number;
  gender: 'male' | 'female' | 'other';
  height_cm: number;
  weight_kg: number;
  target_weight_kg: number;
  activity_level: 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete';
  goal: 'lose_fat' | 'maintain' | 'build_muscle' | 'endurance';
  diet_preference: 'veg' | 'eggetarian' | 'non_veg' | 'vegan';
  medical_notes: string;
  water_target_ml: number;
  bmr: number;
  tdee: number;
  calorie_target: number;
  protein_target_g: number;
  carbs_target_g: number;
  fat_target_g: number;
  bmi: number;
  bmi_category: string;
  updated_at: string;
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

export interface FoodLogEntry {
  id: number;
  log_date: string;
  meal_type: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
  food_id: number | null;
  food_name: string;
  servings: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  created_at: string;
}

export interface WorkoutLogEntry {
  id: number;
  log_date: string;
  title: string;
  category: string;
  duration_min: number;
  calories_burned: number;
  intensity: string;
  notes: string;
  created_at: string;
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

export interface TrendPoint {
  date: string;
  label: string;
  calories_in: number;
  calories_burned: number;
  protein_g: number;
  water_ml: number;
}

export interface WeightLogPoint {
  id: number;
  log_date: string;
  weight_kg: number;
  notes: string;
}

export interface DashboardPayload {
  date: string;
  profile: ProfileData;
  summary: {
    calorie_goal: number;
    calories_consumed: number;
    calories_burned: number;
    calories_remaining: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    water_ml: number;
  };
  habit_score: HabitScoreBreakdown;
  food_logs: FoodLogEntry[];
  workout_logs: WorkoutLogEntry[];
  trend: TrendPoint[];
  weight_history: WeightLogPoint[];
}

export interface GeneratedMealItem {
  food_name: string;
  serving_size: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  prep_note: string;
}

export interface GeneratedMealSlot {
  meal_type: string;
  time_suggestion: string;
  slot_calories: number;
  slot_protein_g: number;
  items: GeneratedMealItem[];
}

export interface GeneratedDietPlan {
  title: string;
  strategy_summary: string;
  total_calories: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  hydration_tip: string;
  meals: GeneratedMealSlot[];
}

export interface SavedDietPlanRow {
  id: number;
  plan_date: string;
  title: string;
  plan: GeneratedDietPlan;
  created_at: string;
}

export interface GeneratedExercise {
  name: string;
  muscle_group: string;
  sets: number;
  reps_or_duration: string;
  rest_seconds: number;
  form_cue: string;
}

export interface GeneratedWorkoutPlan {
  title: string;
  split_type: string;
  duration_min: number;
  estimated_calories_burned: number;
  intensity: string;
  warmup: string[];
  exercises: GeneratedExercise[];
  cooldown: string[];
  coach_notes: string;
}

export interface SavedWorkoutPlanRow {
  id: number;
  title: string;
  goal: string;
  split_type: string;
  plan: GeneratedWorkoutPlan;
  created_at: string;
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export type CommunityPostType = 'progress_photo' | 'blog' | 'journey' | 'meal_prep';

export interface CommunityComment {
  id: number;
  post_id: number;
  author_name: string;
  content: string;
  created_at: string;
}

export interface CommunityPost {
  id: number;
  author_name: string;
  author_handle: string;
  author_avatar: string;
  post_type: CommunityPostType;
  title: string;
  caption: string;
  blog_body: string;
  image_url: string;
  metric_highlight: string;
  likes_count: number;
  liked_by_me: number;
  bookmarked: number;
  is_own: number;
  created_at: string;
  comments: CommunityComment[];
}

