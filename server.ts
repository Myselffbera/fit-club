import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  findSmartFoodReplacements,
  isDietCompatible,
  type ActivityLevel,
  type DietPreference,
  type FitnessGoal,
  type Gender,
} from './server/fitnessEngine.ts';
import {
  generateSmartDietPlan,
  generateSmartWorkoutPlan,
  runFitnessCoachChat,
} from './server/gemini.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  addFoodLogEntry,
  addPostCommentForUser,
  addWorkoutLogEntry,
  adjustWaterLog,
  appendChatPair,
  clearAndResetUserChat,
  createCustomFood,
  createUserCommunityPost,
  deleteFoodLogEntry,
  deleteUserCommunityPost,
  deleteWorkoutLogEntry,
  formatDateISO,
  getCommunityFeedForUser,
  getDailyDashboard,
  getFoodById,
  getFoodsForUser,
  getOrCreateUser,
  getSavedDietPlans,
  getSavedWorkoutPlans,
  getUserChatMessages,
  getUserProfile,
  recordWeightCheckIn,
  saveDietPlan,
  saveWorkoutPlan,
  swapFoodLogEntry,
  togglePostBookmarkForUser,
  togglePostLikeForUser,
  updateUserProfile,
} from './src/db/repository.ts';

const app = express();
app.use(express.json({ limit: '5mb' }));

function sanitizeDateParam(raw?: unknown): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }
  return formatDateISO();
}

function sanitizeImageInput(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const trimmed = raw.trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  if (/^\/src\/assets\/images\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

async function resolveDbUser(req: AuthRequest) {
  const uid = req.user?.uid;
  if (!uid) {
    throw new Error('Unauthorized');
  }
  const email = req.user?.email ?? `${uid}@fitclub.local`;
  const name = typeof req.user?.name === 'string' ? req.user.name : undefined;
  return await getOrCreateUser(uid, email, name);
}

// Public health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: 'Fit Club' });
});

// Dashboard overview for a date
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const dateStr = sanitizeDateParam(req.query.date);
    const data = await getDailyDashboard(dbUser.id, dateStr);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Personal Fitness Profile
app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    res.json(await getUserProfile(dbUser.id));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const body = req.body ?? {};
    const name = String(body.name ?? '').trim();
    const age = Number(body.age);
    const height_cm = Number(body.height_cm);
    const weight_kg = Number(body.weight_kg);
    const target_weight_kg = Number(body.target_weight_kg);
    const water_target_ml = Number(body.water_target_ml ?? 2800);

    if (!name || name.length > 80) {
      res.status(400).json({ error: 'Please enter a valid name (1-80 characters).' });
      return;
    }
    if (!Number.isFinite(age) || age < 13 || age > 110) {
      res.status(400).json({ error: 'Age must be between 13 and 110.' });
      return;
    }
    if (!Number.isFinite(height_cm) || height_cm < 100 || height_cm > 250) {
      res.status(400).json({ error: 'Height must be between 100 and 250 cm.' });
      return;
    }
    if (!Number.isFinite(weight_kg) || weight_kg < 25 || weight_kg > 350) {
      res.status(400).json({ error: 'Weight must be between 25 and 350 kg.' });
      return;
    }
    if (!Number.isFinite(target_weight_kg) || target_weight_kg < 25 || target_weight_kg > 350) {
      res.status(400).json({ error: 'Target weight must be between 25 and 350 kg.' });
      return;
    }

    const validGenders: Gender[] = ['male', 'female', 'other'];
    const validActivities: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active', 'athlete'];
    const validGoals: FitnessGoal[] = ['lose_fat', 'maintain', 'build_muscle', 'endurance'];
    const validDiets: DietPreference[] = ['veg', 'eggetarian', 'non_veg', 'vegan'];

    const updated = await updateUserProfile(dbUser.id, {
      name,
      age: Math.round(age),
      gender: validGenders.includes(body.gender) ? body.gender : 'male',
      height_cm: Number(height_cm.toFixed(1)),
      weight_kg: Number(weight_kg.toFixed(1)),
      target_weight_kg: Number(target_weight_kg.toFixed(1)),
      activity_level: validActivities.includes(body.activity_level)
        ? body.activity_level
        : 'moderate',
      goal: validGoals.includes(body.goal) ? body.goal : 'maintain',
      diet_preference: validDiets.includes(body.diet_preference) ? body.diet_preference : 'veg',
      medical_notes: String(body.medical_notes ?? '').slice(0, 500),
      water_target_ml: Math.max(1000, Math.min(8000, Math.round(water_target_ml))),
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Food Database & Custom Foods
app.get('/api/foods', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const diet = typeof req.query.diet === 'string' ? req.query.diet : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    res.json(await getFoodsForUser(dbUser.id, q, diet, category));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/foods', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const b = req.body ?? {};
    const name = String(b.name ?? '').trim();
    const servingSize = String(b.serving_size ?? '1 serving').trim();
    const calories = Number(b.calories);
    const proteinG = Number(b.protein_g ?? 0);
    const carbsG = Number(b.carbs_g ?? 0);
    const fatG = Number(b.fat_g ?? 0);
    const fiberG = Number(b.fiber_g ?? 0);
    const dietType = String(b.diet_type ?? 'veg');
    const category = String(b.category ?? 'main');

    if (!name || !Number.isFinite(calories) || calories < 0 || calories > 5000) {
      res.status(400).json({ error: 'Valid food name and calorie count are required.' });
      return;
    }

    const created = await createCustomFood(dbUser.id, {
      name,
      servingSize,
      calories,
      proteinG,
      carbsG,
      fatG,
      fiberG,
      dietType,
      category,
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Smart Food Replacement Engine
app.get('/api/foods/:id/replacements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const foodId = Number(req.params.id);
    const priorityRaw = String(req.query.priority ?? 'balanced');
    const priority =
      priorityRaw === 'higher_protein' || priorityRaw === 'lower_calorie' ? priorityRaw : 'balanced';

    const sourceFood = await getFoodById(dbUser.id, foodId);
    if (!sourceFood) {
      res.status(404).json({ error: 'Food item not found.' });
      return;
    }

    const profile = await getUserProfile(dbUser.id);
    const allFoods = await getFoodsForUser(dbUser.id);
    const replacements = findSmartFoodReplacements(
      sourceFood,
      allFoods,
      profile.diet_preference as DietPreference,
      priority
    );
    res.json({ source: sourceFood, replacements });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Food Logs
app.post('/api/food-logs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const b = req.body ?? {};
    const logDate = sanitizeDateParam(b.log_date);
    const validMeals = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
    const mealType = validMeals.includes(b.meal_type) ? b.meal_type : 'Snacks';
    const servings = Math.max(0.25, Math.min(20, Number(b.servings ?? 1)));

    const foodId: number | null = b.food_id ? Number(b.food_id) : null;
    let foodName = String(b.food_name ?? '').trim();
    let calories = Number(b.calories ?? 0);
    let proteinG = Number(b.protein_g ?? 0);
    let carbsG = Number(b.carbs_g ?? 0);
    let fatG = Number(b.fat_g ?? 0);

    if (foodId) {
      const food = await getFoodById(dbUser.id, foodId);
      if (!food) {
        res.status(404).json({ error: 'Selected food not found.' });
        return;
      }
      foodName = food.name;
      calories = Math.round(food.calories * servings);
      proteinG = Number((food.protein_g * servings).toFixed(1));
      carbsG = Number((food.carbs_g * servings).toFixed(1));
      fatG = Number((food.fat_g * servings).toFixed(1));
    } else {
      if (!foodName || !Number.isFinite(calories) || calories < 0) {
        res.status(400).json({ error: 'Food name and valid calories are required.' });
        return;
      }
      calories = Math.round(calories * servings);
      proteinG = Number((proteinG * servings).toFixed(1));
      carbsG = Number((carbsG * servings).toFixed(1));
      fatG = Number((fatG * servings).toFixed(1));
    }

    const created = await addFoodLogEntry(dbUser.id, {
      logDate,
      mealType,
      foodId,
      foodName,
      servings,
      calories,
      proteinG,
      carbsG,
      fatG,
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.put('/api/food-logs/:id/swap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const logId = Number(req.params.id);
    const replacementFoodId = Number(req.body?.replacement_food_id);

    const replacement = await getFoodById(dbUser.id, replacementFoodId);
    if (!replacement) {
      res.status(404).json({ error: 'Replacement food not found.' });
      return;
    }

    const updated = await swapFoodLogEntry(dbUser.id, logId, replacement);
    if (!updated) {
      res.status(404).json({ error: 'Food log entry not found.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/food-logs/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    await deleteFoodLogEntry(dbUser.id, Number(req.params.id));
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Water Intake
app.post('/api/water', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const logDate = sanitizeDateParam(req.body?.log_date);
    const deltaMl = Number(req.body?.delta_ml ?? 250);
    res.json(await adjustWaterLog(dbUser.id, logDate, deltaMl));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Weight Check-In
app.post('/api/weight', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const logDate = sanitizeDateParam(req.body?.log_date);
    const weightKg = Number(req.body?.weight_kg);
    const notes = String(req.body?.notes ?? '').slice(0, 200);
    if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 350) {
      res.status(400).json({ error: 'Weight must be between 25 and 350 kg.' });
      return;
    }
    res.status(201).json(await recordWeightCheckIn(dbUser.id, logDate, weightKg, notes));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Workout Logs
app.post('/api/workouts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const b = req.body ?? {};
    const logDate = sanitizeDateParam(b.log_date);
    const title = String(b.title ?? '').trim();
    const category = String(b.category ?? 'Strength').trim();
    const durationMin = Math.max(5, Math.min(360, Math.round(Number(b.duration_min ?? 30))));
    const caloriesBurned = Math.max(
      10,
      Math.min(3000, Math.round(Number(b.calories_burned ?? 200)))
    );
    const intensity = String(b.intensity ?? 'Moderate').trim();
    const notes = String(b.notes ?? '').slice(0, 300);

    if (!title) {
      res.status(400).json({ error: 'Workout title is required.' });
      return;
    }

    const created = await addWorkoutLogEntry(dbUser.id, {
      logDate,
      title,
      category,
      durationMin,
      caloriesBurned,
      intensity,
      notes,
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/workouts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    await deleteWorkoutLogEntry(dbUser.id, Number(req.params.id));
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Saved Diet & Workout Plans
app.get('/api/diet-plans', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    res.json(await getSavedDietPlans(dbUser.id));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/workout-plans', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    res.json(await getSavedWorkoutPlans(dbUser.id));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// AI: Smart Diet Planner
app.post('/api/ai/diet-plan', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const profile = await getUserProfile(dbUser.id);
    const allFoods = await getFoodsForUser(dbUser.id);
    const compatibleFoods = allFoods.filter((f) =>
      isDietCompatible(f.diet_type, profile.diet_preference as DietPreference)
    );

    const cuisineFocus = String(
      req.body?.cuisine_focus ?? 'Balanced Indian home-cooked & high-protein'
    ).slice(0, 120);
    const mealCount = Math.max(3, Math.min(5, Number(req.body?.meal_count ?? 4)));
    const specialRequest = String(req.body?.special_request ?? '').slice(0, 300);

    const plan = await generateSmartDietPlan({
      profile,
      availableFoods: compatibleFoods,
      cuisineFocus,
      mealCount,
      specialRequest,
    });

    const today = formatDateISO();
    const saved = await saveDietPlan(dbUser.id, today, plan as unknown as Record<string, unknown>);
    res.json({ id: saved.id, plan_date: today, plan });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Failed to generate AI diet plan.' });
  }
});

app.post('/api/ai/diet-plan/log-slot', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const logDate = sanitizeDateParam(req.body?.log_date);
    const mealTypeRaw = String(req.body?.meal_type ?? 'Lunch');
    const normalizedMeal = mealTypeRaw.toLowerCase().includes('breakfast')
      ? 'Breakfast'
      : mealTypeRaw.toLowerCase().includes('lunch')
        ? 'Lunch'
        : mealTypeRaw.toLowerCase().includes('dinner')
          ? 'Dinner'
          : 'Snacks';

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      res.status(400).json({ error: 'No meal items provided.' });
      return;
    }

    for (const item of items) {
      await addFoodLogEntry(dbUser.id, {
        logDate,
        mealType: normalizedMeal,
        foodId: null,
        foodName: String(item.food_name ?? 'Planned Item').slice(0, 120),
        servings: 1,
        calories: Math.round(Number(item.calories ?? 0)),
        proteinG: Number(Number(item.protein_g ?? 0).toFixed(1)),
        carbsG: Number(Number(item.carbs_g ?? 0).toFixed(1)),
        fatG: Number(Number(item.fat_g ?? 0).toFixed(1)),
      });
    }

    res.status(201).json({ logged: items.length, meal_type: normalizedMeal });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// AI: Smart Workout Planner
app.post('/api/ai/workout-plan', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const profile = await getUserProfile(dbUser.id);
    const focusArea = String(
      req.body?.focus_area ?? 'Full Body Strength & Metabolic Conditioning'
    ).slice(0, 120);
    const equipment = String(req.body?.equipment ?? 'Dumbbells, Kettlebell & Bodyweight').slice(
      0,
      120
    );
    const durationMin = Math.max(15, Math.min(120, Number(req.body?.duration_min ?? 45)));
    const experienceLevel = String(req.body?.experience_level ?? 'Intermediate').slice(0, 60);

    const plan = await generateSmartWorkoutPlan({
      profile,
      focusArea,
      equipment,
      durationMin,
      experienceLevel,
    });

    const saved = await saveWorkoutPlan(
      dbUser.id,
      profile.goal,
      plan as unknown as Record<string, unknown>
    );
    res.json({ id: saved.id, plan });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Fitness AI Chatbot
app.get('/api/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    res.json(await getUserChatMessages(dbUser.id));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    res.json(await clearAndResetUserChat(dbUser.id));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const message = String(req.body?.message ?? '').trim();
    if (!message || message.length > 1500) {
      res.status(400).json({ error: 'Please enter a message (1-1500 characters).' });
      return;
    }

    const today = sanitizeDateParam(req.body?.date);
    const dashboard = await getDailyDashboard(dbUser.id, today);
    const { profile, summary, habit_score, food_logs, workout_logs } = dashboard;

    const contextSummary = `Member: ${profile.name} (${profile.age}y, ${profile.gender}, ${profile.height_cm}cm, ${profile.weight_kg}kg -> target ${profile.target_weight_kg}kg)
Goal: ${profile.goal} | Activity: ${profile.activity_level} | Diet: ${profile.diet_preference}
Medical/Notes: ${profile.medical_notes || 'None'}
Daily Targets: ${profile.calorie_target} kcal | Protein ${profile.protein_target_g}g | Carbs ${profile.carbs_target_g}g | Fat ${profile.fat_target_g}g | Water ${profile.water_target_ml}ml
Today (${today}) Progress: Consumed ${summary.calories_consumed} kcal, Burned ${summary.calories_burned} kcal, Remaining ${summary.calories_remaining} kcal
Macros today: P ${summary.protein_g}g, C ${summary.carbs_g}g, F ${summary.fat_g}g | Water: ${summary.water_ml}ml
Habit Score: ${habit_score.total_score}/100 (${habit_score.grade_label}), Streak: ${habit_score.streak_days} days
Logged Foods Today: ${food_logs.map((f) => `${f.meal_type}: ${f.food_name} (${f.calories} kcal, ${f.protein_g}g P)`).join('; ') || 'None'}
Logged Workouts Today: ${workout_logs.map((w) => `${w.title} (${w.duration_min}m, ${w.calories_burned} kcal)`).join('; ') || 'None'}`;

    const priorHistory = (await getUserChatMessages(dbUser.id, 12)).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const reply = await runFitnessCoachChat({
      message,
      history: priorHistory,
      contextSummary,
    });

    const assistantMsg = await appendChatPair(dbUser.id, message, reply);
    res.json(assistantMsg);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Fit Club Social Community Feed
app.get('/api/community/posts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    res.json(await getCommunityFeedForUser(dbUser.id, category));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/community/posts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const b = req.body ?? {};
    const profile = await getUserProfile(dbUser.id);
    const validTypes = ['progress_photo', 'blog', 'journey', 'meal_prep'] as const;
    const postType = validTypes.includes(b.post_type) ? b.post_type : 'progress_photo';
    const title = String(b.title ?? '').trim().slice(0, 140);
    const caption = String(b.caption ?? '').trim().slice(0, 1200);
    const blogBody = String(b.blog_body ?? '').trim().slice(0, 5000);
    const metricHighlight = String(b.metric_highlight ?? '').trim().slice(0, 90);
    const imageUrl = sanitizeImageInput(b.image_url);

    if (!title || !caption) {
      res.status(400).json({ error: 'Post title and caption are required.' });
      return;
    }

    const handleSlug = profile.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    const created = await createUserCommunityPost(dbUser.id, {
      authorName: profile.name,
      authorHandle: `@${handleSlug || 'fitclub_member'}`,
      authorAvatar: '/src/assets/images/avatar_fitclub_member_1796536595887.jpg',
      postType,
      title,
      caption,
      blogBody,
      imageUrl,
      metricHighlight:
        metricHighlight || `${profile.weight_kg} kg · ${profile.goal.replace('_', ' ')}`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/community/posts/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const updated = await togglePostLikeForUser(Number(req.params.id), dbUser.id);
    if (!updated) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/community/posts/:id/bookmark', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const updated = await togglePostBookmarkForUser(Number(req.params.id), dbUser.id);
    if (!updated) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/community/posts/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const content = String(req.body?.content ?? '').trim().slice(0, 500);
    if (!content) {
      res.status(400).json({ error: 'Comment cannot be empty.' });
      return;
    }
    const profile = await getUserProfile(dbUser.id);
    const comment = await addPostCommentForUser(
      Number(req.params.id),
      dbUser.id,
      profile.name,
      content
    );
    if (!comment) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.status(201).json(comment);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.delete('/api/community/posts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const deleted = await deleteUserCommunityPost(Number(req.params.id), dbUser.id);
    res.json({ deleted });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fit Club server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
