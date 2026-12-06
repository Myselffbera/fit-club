import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import fs from 'fs';
import path from 'path';
import { db } from './index.ts';
import {
  chatMessages,
  communityBookmarks,
  communityComments,
  communityLikes,
  communityPosts,
  foodLogs,
  foods,
  profiles,
  savedDietPlans,
  savedWorkoutPlans,
  users,
  waterLogs,
  weightLogs,
  workoutLogs,
} from './schema.ts';
import {
  calculateNutritionTargets,
  computeHabitScore,
  type ActivityLevel,
  type DietPreference,
  type FitnessGoal,
  type FoodItem,
  type Gender,
  type UserProfileInput,
} from '../../server/fitnessEngine.ts';

const CSV_PATH = path.resolve(process.cwd(), 'data', 'indian_foods.csv');

export function formatDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export interface ProfileDTO extends UserProfileInput {
  id: number;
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

function mapProfileRowToDTO(row: typeof profiles.$inferSelect): ProfileDTO {
  const input: UserProfileInput = {
    name: row.name,
    age: row.age,
    gender: row.gender as Gender,
    height_cm: row.heightCm,
    weight_kg: row.weightKg,
    target_weight_kg: row.targetWeightKg,
    activity_level: row.activityLevel as ActivityLevel,
    goal: row.goal as FitnessGoal,
    diet_preference: row.dietPreference as DietPreference,
    medical_notes: row.medicalNotes,
    water_target_ml: row.waterTargetMl,
  };
  const targets = calculateNutritionTargets(input);
  return {
    id: row.id,
    ...input,
    bmr: row.bmr,
    tdee: row.tdee,
    calorie_target: row.calorieTarget,
    protein_target_g: row.proteinTargetG,
    carbs_target_g: row.carbsTargetG,
    fat_target_g: row.fatTargetG,
    bmi: targets.bmi,
    bmi_category: targets.bmi_category,
    updated_at: row.updatedAt,
  };
}

function mapFoodRowToItem(row: typeof foods.$inferSelect): FoodItem {
  return {
    id: row.id,
    name: row.name,
    serving_size: row.servingSize,
    calories: row.calories,
    protein_g: row.proteinG,
    carbs_g: row.carbsG,
    fat_g: row.fatG,
    fiber_g: row.fiberG,
    diet_type: row.dietType,
    category: row.category,
    is_custom: row.isCustom,
  };
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const safeEmail = email || `${uid}@fitclub.local`;
    const safeName = displayName?.trim() || safeEmail.split('@')[0] || 'Fit Club Member';

    const result = await db
      .insert(users)
      .values({
        uid,
        email: safeEmail,
        displayName: safeName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: safeEmail,
          displayName: safeName,
        },
      })
      .returning();

    const user = result[0];
    await ensureCatalogSeeded();
    await ensureUserStarterData(user.id, safeName);
    await ensureCommunitySeeded();
    return user;
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

async function ensureCatalogSeeded(): Promise<void> {
  const existing = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(foods)
    .where(isNull(foods.userId));
  if ((existing[0]?.count ?? 0) > 0) return;

  if (!fs.existsSync(CSV_PATH)) return;
  const raw = fs.readFileSync(CSV_PATH, 'utf-8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length <= 1) return;

  const rowsToInsert = lines
    .slice(1)
    .map((line) => parseCsvLine(line))
    .filter((cols) => cols.length >= 9)
    .map((cols) => ({
      userId: null,
      name: cols[0],
      servingSize: cols[1],
      calories: Number(cols[2]) || 0,
      proteinG: Number(cols[3]) || 0,
      carbsG: Number(cols[4]) || 0,
      fatG: Number(cols[5]) || 0,
      fiberG: Number(cols[6]) || 0,
      dietType: cols[7] || 'veg',
      category: cols[8] || 'main',
      isCustom: 0,
    }));

  if (rowsToInsert.length > 0) {
    await db.insert(foods).values(rowsToInsert);
  }
}

async function ensureUserStarterData(userId: number, memberName: string): Promise<void> {
  const existingProfile = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  if (existingProfile.length > 0) return;

  const defaultInput: UserProfileInput = {
    name: memberName,
    age: 27,
    gender: 'male',
    height_cm: 176,
    weight_kg: 76.4,
    target_weight_kg: 71.0,
    activity_level: 'moderate',
    goal: 'lose_fat',
    diet_preference: 'veg',
    medical_notes: 'Prefers high-protein Indian vegetarian meals; mild lactose sensitivity.',
    water_target_ml: 3000,
  };

  const targets = calculateNutritionTargets(defaultInput);
  const nowIso = new Date().toISOString();

  await db
    .insert(profiles)
    .values({
      userId,
      name: defaultInput.name,
      age: defaultInput.age,
      gender: defaultInput.gender,
      heightCm: defaultInput.height_cm,
      weightKg: defaultInput.weight_kg,
      targetWeightKg: defaultInput.target_weight_kg,
      activityLevel: defaultInput.activity_level,
      goal: defaultInput.goal,
      dietPreference: defaultInput.diet_preference,
      medicalNotes: defaultInput.medical_notes,
      waterTargetMl: defaultInput.water_target_ml,
      bmr: targets.bmr,
      tdee: targets.tdee,
      calorieTarget: targets.calorie_target,
      proteinTargetG: targets.protein_target_g,
      carbsTargetG: targets.carbs_target_g,
      fatTargetG: targets.fat_target_g,
      updatedAt: nowIso,
    })
    .onConflictDoNothing();

  const today = new Date();
  const sampleWeights = [77.6, 77.3, 77.1, 76.9, 76.7, 76.5, 76.4];
  const foodLogRows: Array<typeof foodLogs.$inferInsert> = [];
  const workoutLogRows: Array<typeof workoutLogs.$inferInsert> = [];
  const waterRows: Array<typeof waterLogs.$inferInsert> = [];
  const weightRows: Array<typeof weightLogs.$inferInsert> = [];

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const dateStr = formatDateISO(d);

    weightRows.push({
      userId,
      logDate: dateStr,
      weightKg: sampleWeights[6 - offset],
      notes: offset === 0 ? 'Morning fasted weigh-in' : '',
      createdAt: nowIso,
    });
    waterRows.push({
      userId,
      logDate: dateStr,
      ml: offset === 0 ? 1750 : 2500 + (offset % 3) * 250,
    });

    if (offset > 0) {
      const dayVariance = (offset % 3) * 95;
      foodLogRows.push(
        {
          userId,
          logDate: dateStr,
          mealType: 'Breakfast',
          foodId: null,
          foodName: 'Moong Dal Chilla (2 pcs)',
          servings: 1,
          calories: 235,
          proteinG: 14.2,
          carbsG: 29.0,
          fatG: 6.2,
          createdAt: nowIso,
        },
        {
          userId,
          logDate: dateStr,
          mealType: 'Lunch',
          foodId: null,
          foodName: 'Rajma Masala & Brown Rice',
          servings: 1,
          calories: 400 + dayVariance,
          proteinG: 15.7,
          carbsG: 70.5,
          fatG: 6.2,
          createdAt: nowIso,
        },
        {
          userId,
          logDate: dateStr,
          mealType: 'Snacks',
          foodId: null,
          foodName: 'Whey Protein Shake (Water)',
          servings: 1.5,
          calories: 188,
          proteinG: 36.0,
          carbsG: 4.5,
          fatG: 2.7,
          createdAt: nowIso,
        },
        {
          userId,
          logDate: dateStr,
          mealType: 'Dinner',
          foodId: null,
          foodName: 'Soya Chunks Curry & 2 Rotis',
          servings: 1,
          calories: 425,
          proteinG: 31.3,
          carbsG: 57.5,
          fatG: 7.6,
          createdAt: nowIso,
        },
        {
          userId,
          logDate: dateStr,
          mealType: 'Dinner',
          foodId: null,
          foodName: 'Mixed Sprouts & Paneer Salad',
          servings: 1,
          calories: 245,
          proteinG: 19.5,
          carbsG: 21.0,
          fatG: 9.2,
          createdAt: nowIso,
        }
      );

      if (offset % 2 === 1) {
        workoutLogRows.push({
          userId,
          logDate: dateStr,
          title: 'Upper Body Strength & Core',
          category: 'Strength',
          durationMin: 45,
          caloriesBurned: 310,
          intensity: 'High',
          notes: 'Progressive overload push-pull',
          createdAt: nowIso,
        });
      } else {
        workoutLogRows.push({
          userId,
          logDate: dateStr,
          title: 'Brisk Incline Walk & Mobility',
          category: 'Cardio',
          durationMin: 35,
          caloriesBurned: 220,
          intensity: 'Moderate',
          notes: 'Zone 2 incline 8%',
          createdAt: nowIso,
        });
      }
    } else {
      foodLogRows.push(
        {
          userId,
          logDate: dateStr,
          mealType: 'Breakfast',
          foodId: null,
          foodName: 'Moong Dal Chilla (2 pcs)',
          servings: 1,
          calories: 235,
          proteinG: 14.2,
          carbsG: 29.0,
          fatG: 6.2,
          createdAt: nowIso,
        },
        {
          userId,
          logDate: dateStr,
          mealType: 'Lunch',
          foodId: null,
          foodName: 'Palak Paneer (Home Style)',
          servings: 1,
          calories: 260,
          proteinG: 15.5,
          carbsG: 9.0,
          fatG: 18.4,
          createdAt: nowIso,
        },
        {
          userId,
          logDate: dateStr,
          mealType: 'Lunch',
          foodId: null,
          foodName: 'Whole Wheat Roti / Chapati',
          servings: 2,
          calories: 210,
          proteinG: 6.8,
          carbsG: 41.0,
          fatG: 2.4,
          createdAt: nowIso,
        },
        {
          userId,
          logDate: dateStr,
          mealType: 'Snacks',
          foodId: null,
          foodName: 'Whey Protein Shake (Water)',
          servings: 1,
          calories: 125,
          proteinG: 24.0,
          carbsG: 3.0,
          fatG: 1.8,
          createdAt: nowIso,
        }
      );
      workoutLogRows.push({
        userId,
        logDate: dateStr,
        title: 'Morning Kettlebell Conditioning',
        category: 'HIIT',
        durationMin: 30,
        caloriesBurned: 265,
        intensity: 'High',
        notes: '4 rounds EMOM',
        createdAt: nowIso,
      });
    }
  }

  await db.insert(weightLogs).values(weightRows);
  await db.insert(waterLogs).values(waterRows).onConflictDoNothing();
  await db.insert(foodLogs).values(foodLogRows);
  await db.insert(workoutLogs).values(workoutLogRows);

  await db.insert(chatMessages).values({
    userId,
    role: 'assistant',
    content:
      'Welcome to Fit Club. I have synced your Cloud SQL profile targets and today\'s food and workout logs. Ask me for dinner macro ideas, healthy Indian food swaps, or workout adjustments anytime.',
    createdAt: nowIso,
  });
}

async function ensureCommunitySeeded(): Promise<void> {
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(communityPosts);
  if ((countRes[0]?.count ?? 0) > 0) return;

  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

  const inserted = await db
    .insert(communityPosts)
    .values([
      {
        userId: null,
        authorName: 'Riya Verma',
        authorHandle: '@riyaverma_lifts',
        authorAvatar: '/src/assets/images/avatar_fitclub_member_1796536595887.jpg',
        postType: 'progress_photo',
        title: '115 kg Conventional Deadlift PR After 14 Weeks',
        caption:
          'Four months ago I struggled to keep my lats tight at 75 kg. Staying consistent with 3x/week progressive overload and hitting 115g protein daily finally paid off.',
        blogBody:
          'Week 1 to Week 14 Breakdown:\n- Locked in 4 compound lifts first before accessories\n- Tracked every gram of protein using Moong Dal Chilla, Paneer Bhurji, and whey\n- Focused on 7.5 hours of sleep and progressive 2.5 kg jumps every two weeks.',
        imageUrl: '/src/assets/images/community_gym_progress_1796537079312.jpg',
        metricHighlight: '115 kg PR · 14 Weeks · 2,150 kcal/day',
        likesCount: 48,
        createdAt: hoursAgo(3),
      },
      {
        userId: null,
        authorName: 'Kabir Nair',
        authorHandle: '@kabir_macros',
        authorAvatar: '',
        postType: 'meal_prep',
        title: 'High-Protein Desi Meal Prep Bowl (52g Protein)',
        caption:
          'Sunday prep sorted for the next 3 lunches: Tandoori Paneer Tikka, brown rice, and spiced sprouted moong salad with mint chutney. Zero takeout temptation all week.',
        blogBody:
          'Ingredients per box:\n- 150g low-fat paneer marinated in hung curd, turmeric, and Kashmiri mirch\n- 120g steamed brown rice\n- 100g sprouted green moong tossed with cucumber, pomegranate, and lemon.\n\nMacros: 545 kcal | 52g P | 54g C | 14g F.',
        imageUrl: '/src/assets/images/community_meal_prep_1796537078598.jpg',
        metricHighlight: '545 kcal · 52g Protein · Veg',
        likesCount: 64,
        createdAt: hoursAgo(8),
      },
      {
        userId: null,
        authorName: 'Meera Patel',
        authorHandle: '@meera_runs',
        authorAvatar: '',
        postType: 'journey',
        title: 'From 82 kg to 69 kg: My 6-Month Dawn Running & Habit Journey',
        caption:
          'I stopped chasing 1,200 kcal crash diets and switched to a steady 400 kcal deficit + 5 AM track intervals. Losing slowly meant keeping my energy for work and runs.',
        blogBody:
          'Three rules that changed everything for me:\n1. Never miss two days of logging in a row, even on wedding weekends.\n2. Walk 8,000 steps minimum on non-running recovery days.\n3. Swap heavy evening snacks for roasted makhana or whey + banana.',
        imageUrl: '/src/assets/images/community_morning_run_1796537079031.jpg',
        metricHighlight: '-13 kg · 6 Months · Half Marathon Ready',
        likesCount: 92,
        createdAt: hoursAgo(19),
      },
      {
        userId: null,
        authorName: 'Vikram Joshi',
        authorHandle: '@vikram_fitblog',
        authorAvatar: '',
        postType: 'blog',
        title: 'How to Hit 130g Vegetarian Protein on Indian Home Food Without Breaking Your Calorie Budget',
        caption:
          'A practical blueprint from my last 90 days of cutting from 22% to 15% body fat while eating family dal-roti-sabzi.',
        blogBody:
          'Most Indian vegetarian plates lean heavily toward carbs (3-4 rotis + rice) and under-deliver on protein (~15g per meal). Here is the exact swap matrix I used:\n\n1. Breakfast Swap: Replace 2 aloo parathas (~520 kcal, 10g P) with 2 Moong Dal Chillas + 150g low-fat paneer bhurji (~420 kcal, 30g P).\n2. Lunch Upgrade: Keep 2 whole wheat rotis instead of 4, and double your dal or add 50g dry-weight soya chunks curry (+24g P).\n3. Evening Anchor: 1 scoop whey in cold water + 10 soaked almonds keeps evening cravings flat.\n\nResult: 132g protein under 1,950 kcal without cooking separate meals from the family.',
        imageUrl: '',
        metricHighlight: '4 min read · Nutrition Blueprint',
        likesCount: 77,
        createdAt: hoursAgo(30),
      },
    ])
    .returning();

  if (inserted[0]) {
    await db.insert(communityComments).values([
      {
        postId: inserted[0].id,
        userId: null,
        authorName: 'Aarav Sharma',
        content: 'Huge milestone! Keeping lats packed off the floor makes all the difference.',
        createdAt: hoursAgo(2),
      },
      {
        postId: inserted[1].id,
        userId: null,
        authorName: 'Meera Patel',
        content: 'Adding pomegranate to sprouted moong is such a good crunch upgrade.',
        createdAt: hoursAgo(6),
      },
      {
        postId: inserted[2].id,
        userId: null,
        authorName: 'Riya Verma',
        content: 'Steady deficit over crash dieting is the best advice on this feed.',
        createdAt: hoursAgo(15),
      },
    ]);
  }
}

export async function getUserProfile(userId: number): Promise<ProfileDTO> {
  try {
    const rows = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
    if (!rows[0]) {
      throw new Error('Member profile not found.');
    }
    return mapProfileRowToDTO(rows[0]);
  } catch (error) {
    console.error('Database query failed in getUserProfile:', error);
    throw new Error('Could not load member profile.', { cause: error });
  }
}

export async function updateUserProfile(userId: number, input: UserProfileInput): Promise<ProfileDTO> {
  try {
    const targets = calculateNutritionTargets(input);
    const nowIso = new Date().toISOString();

    await db
      .update(profiles)
      .set({
        name: input.name,
        age: input.age,
        gender: input.gender,
        heightCm: input.height_cm,
        weightKg: input.weight_kg,
        targetWeightKg: input.target_weight_kg,
        activityLevel: input.activity_level,
        goal: input.goal,
        dietPreference: input.diet_preference,
        medicalNotes: input.medical_notes,
        waterTargetMl: input.water_target_ml,
        bmr: targets.bmr,
        tdee: targets.tdee,
        calorieTarget: targets.calorie_target,
        proteinTargetG: targets.protein_target_g,
        carbsTargetG: targets.carbs_target_g,
        fatTargetG: targets.fat_target_g,
        updatedAt: nowIso,
      })
      .where(eq(profiles.userId, userId));

    const today = formatDateISO();
    const existingWeight = await db
      .select({ id: weightLogs.id })
      .from(weightLogs)
      .where(and(eq(weightLogs.userId, userId), eq(weightLogs.logDate, today)))
      .limit(1);

    if (existingWeight[0]) {
      await db
        .update(weightLogs)
        .set({ weightKg: input.weight_kg })
        .where(eq(weightLogs.id, existingWeight[0].id));
    } else {
      await db.insert(weightLogs).values({
        userId,
        logDate: today,
        weightKg: input.weight_kg,
        notes: 'Updated via profile',
        createdAt: nowIso,
      });
    }

    return await getUserProfile(userId);
  } catch (error) {
    console.error('Database query failed in updateUserProfile:', error);
    throw new Error('Could not save profile updates.', { cause: error });
  }
}

export async function getFoodsForUser(
  userId: number,
  query?: string,
  dietFilter?: string,
  categoryFilter?: string
): Promise<FoodItem[]> {
  try {
    const conditions = [or(isNull(foods.userId), eq(foods.userId, userId))];
    if (query && query.trim()) {
      conditions.push(ilike(foods.name, `%${query.trim()}%`));
    }
    if (dietFilter && dietFilter !== 'all') {
      if (dietFilter === 'veg') {
        conditions.push(inArray(foods.dietType, ['veg', 'vegan']));
      } else if (dietFilter === 'eggetarian') {
        conditions.push(inArray(foods.dietType, ['veg', 'vegan', 'eggetarian']));
      } else {
        conditions.push(eq(foods.dietType, dietFilter));
      }
    }
    if (categoryFilter && categoryFilter !== 'all') {
      conditions.push(eq(foods.category, categoryFilter));
    }

    const rows = await db
      .select()
      .from(foods)
      .where(and(...conditions))
      .orderBy(desc(foods.isCustom), asc(foods.name));

    return rows.map(mapFoodRowToItem);
  } catch (error) {
    console.error('Database query failed in getFoodsForUser:', error);
    throw new Error('Could not load food database.', { cause: error });
  }
}

export async function getFoodById(userId: number, foodId: number): Promise<FoodItem | null> {
  try {
    const rows = await db
      .select()
      .from(foods)
      .where(and(eq(foods.id, foodId), or(isNull(foods.userId), eq(foods.userId, userId))))
      .limit(1);
    return rows[0] ? mapFoodRowToItem(rows[0]) : null;
  } catch (error) {
    console.error('Database query failed in getFoodById:', error);
    throw new Error('Could not load selected food.', { cause: error });
  }
}

export async function createCustomFood(
  userId: number,
  data: {
    name: string;
    servingSize: string;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    dietType: string;
    category: string;
  }
): Promise<FoodItem> {
  try {
    const res = await db
      .insert(foods)
      .values({
        userId,
        name: data.name,
        servingSize: data.servingSize,
        calories: data.calories,
        proteinG: data.proteinG,
        carbsG: data.carbsG,
        fatG: data.fatG,
        fiberG: data.fiberG,
        dietType: data.dietType,
        category: data.category,
        isCustom: 1,
      })
      .returning();
    return mapFoodRowToItem(res[0]);
  } catch (error) {
    console.error('Database query failed in createCustomFood:', error);
    throw new Error('Could not save custom food.', { cause: error });
  }
}

export async function getDailyDashboard(userId: number, dateStr: string) {
  try {
    const profile = await getUserProfile(userId);

    const dayFoodLogs = await db
      .select()
      .from(foodLogs)
      .where(and(eq(foodLogs.userId, userId), eq(foodLogs.logDate, dateStr)))
      .orderBy(desc(foodLogs.id));

    const dayWorkoutLogs = await db
      .select()
      .from(workoutLogs)
      .where(and(eq(workoutLogs.userId, userId), eq(workoutLogs.logDate, dateStr)))
      .orderBy(desc(workoutLogs.id));

    const dayWater = await db
      .select()
      .from(waterLogs)
      .where(and(eq(waterLogs.userId, userId), eq(waterLogs.logDate, dateStr)))
      .limit(1);
    const waterMl = dayWater[0]?.ml ?? 0;

    const consumedCalories = Math.round(dayFoodLogs.reduce((s, item) => s + item.calories, 0));
    const consumedProtein = Number(dayFoodLogs.reduce((s, item) => s + item.proteinG, 0).toFixed(1));
    const consumedCarbs = Number(dayFoodLogs.reduce((s, item) => s + item.carbsG, 0).toFixed(1));
    const consumedFat = Number(dayFoodLogs.reduce((s, item) => s + item.fatG, 0).toFixed(1));
    const burnedCalories = Math.round(dayWorkoutLogs.reduce((s, w) => s + w.caloriesBurned, 0));

    const loggedDatesRows = await db
      .selectDistinct({ logDate: foodLogs.logDate })
      .from(foodLogs)
      .where(eq(foodLogs.userId, userId))
      .orderBy(desc(foodLogs.logDate))
      .limit(30);
    const dateSet = new Set(loggedDatesRows.map((r) => r.logDate));
    let streakDays = 0;
    const cursor = new Date(`${dateStr}T12:00:00`);
    for (let i = 0; i < 30; i++) {
      const checkStr = formatDateISO(cursor);
      if (dateSet.has(checkStr)) {
        streakDays++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    const habitScore = computeHabitScore({
      consumedCalories,
      burnedCalories,
      calorieTarget: profile.calorie_target,
      consumedProtein,
      proteinTarget: profile.protein_target_g,
      waterMl,
      waterTargetMl: profile.water_target_ml,
      workoutsToday: dayWorkoutLogs.length,
      mealsLoggedToday: dayFoodLogs.length,
      streakDays,
    });

    // Build 7-day trend
    const baseDate = new Date(`${dateStr}T12:00:00`);
    const weekDates: Array<{ date: string; label: string }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() - i);
      weekDates.push({
        date: formatDateISO(d),
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
      });
    }
    const dateKeys = weekDates.map((w) => w.date);

    const weekFoods = await db
      .select()
      .from(foodLogs)
      .where(and(eq(foodLogs.userId, userId), inArray(foodLogs.logDate, dateKeys)));
    const weekWorkouts = await db
      .select()
      .from(workoutLogs)
      .where(and(eq(workoutLogs.userId, userId), inArray(workoutLogs.logDate, dateKeys)));
    const weekWaters = await db
      .select()
      .from(waterLogs)
      .where(and(eq(waterLogs.userId, userId), inArray(waterLogs.logDate, dateKeys)));

    const trend = weekDates.map((wd) => {
      const cals = weekFoods
        .filter((f) => f.logDate === wd.date)
        .reduce((s, f) => s + f.calories, 0);
      const prot = weekFoods
        .filter((f) => f.logDate === wd.date)
        .reduce((s, f) => s + f.proteinG, 0);
      const burned = weekWorkouts
        .filter((w) => w.logDate === wd.date)
        .reduce((s, w) => s + w.caloriesBurned, 0);
      const water = weekWaters.find((wt) => wt.logDate === wd.date)?.ml ?? 0;

      return {
        date: wd.date,
        label: wd.label,
        calories_in: Math.round(cals),
        calories_burned: Math.round(burned),
        protein_g: Math.round(prot),
        water_ml: water,
      };
    });

    const weightRows = await db
      .select()
      .from(weightLogs)
      .where(eq(weightLogs.userId, userId))
      .orderBy(asc(weightLogs.logDate))
      .limit(30);

    return {
      date: dateStr,
      profile,
      summary: {
        calorie_goal: profile.calorie_target,
        calories_consumed: consumedCalories,
        calories_burned: burnedCalories,
        calories_remaining: profile.calorie_target - consumedCalories + burnedCalories,
        protein_g: consumedProtein,
        carbs_g: consumedCarbs,
        fat_g: consumedFat,
        water_ml: waterMl,
      },
      habit_score: habitScore,
      food_logs: dayFoodLogs.map((f) => ({
        id: f.id,
        log_date: f.logDate,
        meal_type: f.mealType,
        food_id: f.foodId,
        food_name: f.foodName,
        servings: f.servings,
        calories: f.calories,
        protein_g: f.proteinG,
        carbs_g: f.carbsG,
        fat_g: f.fatG,
        created_at: f.createdAt,
      })),
      workout_logs: dayWorkoutLogs.map((w) => ({
        id: w.id,
        log_date: w.logDate,
        title: w.title,
        category: w.category,
        duration_min: w.durationMin,
        calories_burned: w.caloriesBurned,
        intensity: w.intensity,
        notes: w.notes,
        created_at: w.createdAt,
      })),
      trend,
      weight_history: weightRows.map((wt) => ({
        id: wt.id,
        log_date: wt.logDate,
        weight_kg: wt.weightKg,
        notes: wt.notes,
      })),
    };
  } catch (error) {
    console.error('Database query failed in getDailyDashboard:', error);
    throw new Error('Could not load dashboard metrics.', { cause: error });
  }
}

export async function addFoodLogEntry(
  userId: number,
  entry: {
    logDate: string;
    mealType: string;
    foodId: number | null;
    foodName: string;
    servings: number;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  }
) {
  try {
    const res = await db
      .insert(foodLogs)
      .values({
        userId,
        logDate: entry.logDate,
        mealType: entry.mealType,
        foodId: entry.foodId,
        foodName: entry.foodName,
        servings: entry.servings,
        calories: entry.calories,
        proteinG: entry.proteinG,
        carbsG: entry.carbsG,
        fatG: entry.fatG,
        createdAt: new Date().toISOString(),
      })
      .returning();
    const f = res[0];
    return {
      id: f.id,
      log_date: f.logDate,
      meal_type: f.mealType,
      food_id: f.foodId,
      food_name: f.foodName,
      servings: f.servings,
      calories: f.calories,
      protein_g: f.proteinG,
      carbs_g: f.carbsG,
      fat_g: f.fatG,
      created_at: f.createdAt,
    };
  } catch (error) {
    console.error('Database query failed in addFoodLogEntry:', error);
    throw new Error('Could not log food entry.', { cause: error });
  }
}

export async function swapFoodLogEntry(userId: number, logId: number, replacementFood: FoodItem) {
  try {
    const existing = await db
      .select()
      .from(foodLogs)
      .where(and(eq(foodLogs.id, logId), eq(foodLogs.userId, userId)))
      .limit(1);
    if (!existing[0]) return null;

    const servings = existing[0].servings || 1;
    const updated = await db
      .update(foodLogs)
      .set({
        foodId: replacementFood.id,
        foodName: replacementFood.name,
        calories: Math.round(replacementFood.calories * servings),
        proteinG: Number((replacementFood.protein_g * servings).toFixed(1)),
        carbsG: Number((replacementFood.carbs_g * servings).toFixed(1)),
        fatG: Number((replacementFood.fat_g * servings).toFixed(1)),
      })
      .where(and(eq(foodLogs.id, logId), eq(foodLogs.userId, userId)))
      .returning();

    const f = updated[0];
    return {
      id: f.id,
      log_date: f.logDate,
      meal_type: f.mealType,
      food_id: f.foodId,
      food_name: f.foodName,
      servings: f.servings,
      calories: f.calories,
      protein_g: f.proteinG,
      carbs_g: f.carbsG,
      fat_g: f.fatG,
      created_at: f.createdAt,
    };
  } catch (error) {
    console.error('Database query failed in swapFoodLogEntry:', error);
    throw new Error('Could not swap food entry.', { cause: error });
  }
}

export async function deleteFoodLogEntry(userId: number, logId: number): Promise<void> {
  try {
    await db
      .delete(foodLogs)
      .where(and(eq(foodLogs.id, logId), eq(foodLogs.userId, userId)));
  } catch (error) {
    console.error('Database query failed in deleteFoodLogEntry:', error);
    throw new Error('Could not delete food entry.', { cause: error });
  }
}

export async function adjustWaterLog(userId: number, logDate: string, deltaMl: number) {
  try {
    const existing = await db
      .select()
      .from(waterLogs)
      .where(and(eq(waterLogs.userId, userId), eq(waterLogs.logDate, logDate)))
      .limit(1);
    const nextMl = Math.max(0, Math.min(10000, (existing[0]?.ml ?? 0) + Math.round(deltaMl)));

    await db
      .insert(waterLogs)
      .values({ userId, logDate, ml: nextMl })
      .onConflictDoUpdate({
        target: [waterLogs.userId, waterLogs.logDate],
        set: { ml: nextMl },
      });

    return { log_date: logDate, ml: nextMl };
  } catch (error) {
    console.error('Database query failed in adjustWaterLog:', error);
    throw new Error('Could not update water intake.', { cause: error });
  }
}

export async function recordWeightCheckIn(
  userId: number,
  logDate: string,
  weightKg: number,
  notes: string
) {
  try {
    const rounded = Number(weightKg.toFixed(1));
    const existing = await db
      .select()
      .from(weightLogs)
      .where(and(eq(weightLogs.userId, userId), eq(weightLogs.logDate, logDate)))
      .limit(1);

    if (existing[0]) {
      await db
        .update(weightLogs)
        .set({ weightKg: rounded, notes })
        .where(eq(weightLogs.id, existing[0].id));
    } else {
      await db.insert(weightLogs).values({
        userId,
        logDate,
        weightKg: rounded,
        notes,
        createdAt: new Date().toISOString(),
      });
    }

    if (logDate === formatDateISO()) {
      const currentProfile = await getUserProfile(userId);
      await updateUserProfile(userId, { ...currentProfile, weight_kg: rounded });
    }

    return { log_date: logDate, weight_kg: rounded, notes };
  } catch (error) {
    console.error('Database query failed in recordWeightCheckIn:', error);
    throw new Error('Could not save weight check-in.', { cause: error });
  }
}

export async function addWorkoutLogEntry(
  userId: number,
  data: {
    logDate: string;
    title: string;
    category: string;
    durationMin: number;
    caloriesBurned: number;
    intensity: string;
    notes: string;
  }
) {
  try {
    const res = await db
      .insert(workoutLogs)
      .values({
        userId,
        logDate: data.logDate,
        title: data.title,
        category: data.category,
        durationMin: data.durationMin,
        caloriesBurned: data.caloriesBurned,
        intensity: data.intensity,
        notes: data.notes,
        createdAt: new Date().toISOString(),
      })
      .returning();
    const w = res[0];
    return {
      id: w.id,
      log_date: w.logDate,
      title: w.title,
      category: w.category,
      duration_min: w.durationMin,
      calories_burned: w.caloriesBurned,
      intensity: w.intensity,
      notes: w.notes,
      created_at: w.createdAt,
    };
  } catch (error) {
    console.error('Database query failed in addWorkoutLogEntry:', error);
    throw new Error('Could not log workout.', { cause: error });
  }
}

export async function deleteWorkoutLogEntry(userId: number, workoutId: number): Promise<void> {
  try {
    await db
      .delete(workoutLogs)
      .where(and(eq(workoutLogs.id, workoutId), eq(workoutLogs.userId, userId)));
  } catch (error) {
    console.error('Database query failed in deleteWorkoutLogEntry:', error);
    throw new Error('Could not delete workout.', { cause: error });
  }
}

export async function getSavedDietPlans(userId: number) {
  try {
    const rows = await db
      .select()
      .from(savedDietPlans)
      .where(eq(savedDietPlans.userId, userId))
      .orderBy(desc(savedDietPlans.id))
      .limit(10);
    return rows.map((r) => ({
      id: r.id,
      plan_date: r.planDate,
      title: r.title,
      plan: JSON.parse(r.planJson),
      created_at: r.createdAt,
    }));
  } catch (error) {
    console.error('Database query failed in getSavedDietPlans:', error);
    throw new Error('Could not load saved diet plans.', { cause: error });
  }
}

export async function saveDietPlan(userId: number, planDate: string, plan: Record<string, unknown>) {
  try {
    const res = await db
      .insert(savedDietPlans)
      .values({
        userId,
        planDate,
        title: String(plan.title ?? 'AI Diet Plan'),
        totalCalories: Math.round(Number(plan.total_calories ?? 0)),
        totalProtein: Math.round(Number(plan.total_protein_g ?? 0)),
        totalCarbs: Math.round(Number(plan.total_carbs_g ?? 0)),
        totalFat: Math.round(Number(plan.total_fat_g ?? 0)),
        planJson: JSON.stringify(plan),
        createdAt: new Date().toISOString(),
      })
      .returning();
    return res[0];
  } catch (error) {
    console.error('Database query failed in saveDietPlan:', error);
    throw new Error('Could not save generated diet plan.', { cause: error });
  }
}

export async function getSavedWorkoutPlans(userId: number) {
  try {
    const rows = await db
      .select()
      .from(savedWorkoutPlans)
      .where(eq(savedWorkoutPlans.userId, userId))
      .orderBy(desc(savedWorkoutPlans.id))
      .limit(10);
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      goal: r.goal,
      split_type: r.splitType,
      plan: JSON.parse(r.planJson),
      created_at: r.createdAt,
    }));
  } catch (error) {
    console.error('Database query failed in getSavedWorkoutPlans:', error);
    throw new Error('Could not load saved workout plans.', { cause: error });
  }
}

export async function saveWorkoutPlan(
  userId: number,
  goal: string,
  plan: Record<string, unknown>
) {
  try {
    const res = await db
      .insert(savedWorkoutPlans)
      .values({
        userId,
        title: String(plan.title ?? 'AI Workout Plan'),
        goal,
        splitType: String(plan.split_type ?? 'Strength'),
        planJson: JSON.stringify(plan),
        createdAt: new Date().toISOString(),
      })
      .returning();
    return res[0];
  } catch (error) {
    console.error('Database query failed in saveWorkoutPlan:', error);
    throw new Error('Could not save generated workout plan.', { cause: error });
  }
}

export async function getUserChatMessages(userId: number, limitCount = 50) {
  try {
    const rows = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.userId, userId))
      .orderBy(asc(chatMessages.id))
      .limit(limitCount);
    return rows.map((r) => ({
      id: r.id,
      role: r.role,
      content: r.content,
      created_at: r.createdAt,
    }));
  } catch (error) {
    console.error('Database query failed in getUserChatMessages:', error);
    throw new Error('Could not load chat messages.', { cause: error });
  }
}

export async function clearAndResetUserChat(userId: number) {
  try {
    await db.delete(chatMessages).where(eq(chatMessages.userId, userId));
    await db.insert(chatMessages).values({
      userId,
      role: 'assistant',
      content:
        'Chat history cleared. Ask me anything about your nutrition targets, Indian meal swaps, or today\'s training.',
      createdAt: new Date().toISOString(),
    });
    return await getUserChatMessages(userId);
  } catch (error) {
    console.error('Database query failed in clearAndResetUserChat:', error);
    throw new Error('Could not reset chat history.', { cause: error });
  }
}

export async function appendChatPair(userId: number, userMsg: string, assistantReply: string) {
  try {
    const nowIso = new Date().toISOString();
    await db.insert(chatMessages).values({
      userId,
      role: 'user',
      content: userMsg,
      createdAt: nowIso,
    });
    const inserted = await db
      .insert(chatMessages)
      .values({
        userId,
        role: 'assistant',
        content: assistantReply,
        createdAt: nowIso,
      })
      .returning();
    return {
      id: inserted[0].id,
      role: 'assistant' as const,
      content: inserted[0].content,
      created_at: inserted[0].createdAt,
    };
  } catch (error) {
    console.error('Database query failed in appendChatPair:', error);
    throw new Error('Could not save chat response.', { cause: error });
  }
}

export async function getCommunityFeedForUser(userId: number, category?: string) {
  try {
    const posts =
      category && category !== 'all'
        ? await db
            .select()
            .from(communityPosts)
            .where(eq(communityPosts.postType, category))
            .orderBy(desc(communityPosts.id))
            .limit(50)
        : await db.select().from(communityPosts).orderBy(desc(communityPosts.id)).limit(50);

    if (posts.length === 0) return [];
    const postIds = posts.map((p) => p.id);

    const [commentsRows, userLikes, userBookmarks] = await Promise.all([
      db
        .select()
        .from(communityComments)
        .where(inArray(communityComments.postId, postIds))
        .orderBy(asc(communityComments.id)),
      db
        .select()
        .from(communityLikes)
        .where(and(eq(communityLikes.userId, userId), inArray(communityLikes.postId, postIds))),
      db
        .select()
        .from(communityBookmarks)
        .where(and(eq(communityBookmarks.userId, userId), inArray(communityBookmarks.postId, postIds))),
    ]);

    const likedSet = new Set(userLikes.map((l) => l.postId));
    const bookmarkedSet = new Set(userBookmarks.map((b) => b.postId));

    return posts.map((p) => ({
      id: p.id,
      author_name: p.authorName,
      author_handle: p.authorHandle,
      author_avatar: p.authorAvatar,
      post_type: p.postType,
      title: p.title,
      caption: p.caption,
      blog_body: p.blogBody,
      image_url: p.imageUrl,
      metric_highlight: p.metricHighlight,
      likes_count: p.likesCount,
      liked_by_me: likedSet.has(p.id) ? 1 : 0,
      bookmarked: bookmarkedSet.has(p.id) ? 1 : 0,
      is_own: p.userId === userId ? 1 : 0,
      created_at: p.createdAt,
      comments: commentsRows
        .filter((c) => c.postId === p.id)
        .map((c) => ({
          id: c.id,
          post_id: c.postId,
          author_name: c.authorName,
          content: c.content,
          created_at: c.createdAt,
        })),
    }));
  } catch (error) {
    console.error('Database query failed in getCommunityFeedForUser:', error);
    throw new Error('Could not load Fit Club feed.', { cause: error });
  }
}

async function getSingleCommunityPostDTO(postId: number, userId: number) {
  const rows = await db
    .select()
    .from(communityPosts)
    .where(eq(communityPosts.id, postId))
    .limit(1);
  if (!rows[0]) return null;
  const p = rows[0];

  const [commentsRows, likedRows, bookmarkRows] = await Promise.all([
    db
      .select()
      .from(communityComments)
      .where(eq(communityComments.postId, postId))
      .orderBy(asc(communityComments.id)),
    db
      .select()
      .from(communityLikes)
      .where(and(eq(communityLikes.postId, postId), eq(communityLikes.userId, userId)))
      .limit(1),
    db
      .select()
      .from(communityBookmarks)
      .where(and(eq(communityBookmarks.postId, postId), eq(communityBookmarks.userId, userId)))
      .limit(1),
  ]);

  return {
    id: p.id,
    author_name: p.authorName,
    author_handle: p.authorHandle,
    author_avatar: p.authorAvatar,
    post_type: p.postType,
    title: p.title,
    caption: p.caption,
    blog_body: p.blogBody,
    image_url: p.imageUrl,
    metric_highlight: p.metricHighlight,
    likes_count: p.likesCount,
    liked_by_me: likedRows.length > 0 ? 1 : 0,
    bookmarked: bookmarkRows.length > 0 ? 1 : 0,
    is_own: p.userId === userId ? 1 : 0,
    created_at: p.createdAt,
    comments: commentsRows.map((c) => ({
      id: c.id,
      post_id: c.postId,
      author_name: c.authorName,
      content: c.content,
      created_at: c.createdAt,
    })),
  };
}

export async function createUserCommunityPost(
  userId: number,
  input: {
    authorName: string;
    authorHandle: string;
    authorAvatar: string;
    postType: string;
    title: string;
    caption: string;
    blogBody: string;
    imageUrl: string;
    metricHighlight: string;
  }
) {
  try {
    const res = await db
      .insert(communityPosts)
      .values({
        userId,
        authorName: input.authorName,
        authorHandle: input.authorHandle,
        authorAvatar: input.authorAvatar,
        postType: input.postType,
        title: input.title,
        caption: input.caption,
        blogBody: input.blogBody,
        imageUrl: input.imageUrl,
        metricHighlight: input.metricHighlight,
        likesCount: 0,
        createdAt: new Date().toISOString(),
      })
      .returning();
    return await getSingleCommunityPostDTO(res[0].id, userId);
  } catch (error) {
    console.error('Database query failed in createUserCommunityPost:', error);
    throw new Error('Could not publish post.', { cause: error });
  }
}

export async function togglePostLikeForUser(postId: number, userId: number) {
  try {
    const postRows = await db
      .select()
      .from(communityPosts)
      .where(eq(communityPosts.id, postId))
      .limit(1);
    if (!postRows[0]) return null;

    const existing = await db
      .select()
      .from(communityLikes)
      .where(and(eq(communityLikes.postId, postId), eq(communityLikes.userId, userId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(communityLikes).where(eq(communityLikes.id, existing[0].id));
      await db
        .update(communityPosts)
        .set({ likesCount: Math.max(0, postRows[0].likesCount - 1) })
        .where(eq(communityPosts.id, postId));
    } else {
      await db.insert(communityLikes).values({ postId, userId }).onConflictDoNothing();
      await db
        .update(communityPosts)
        .set({ likesCount: postRows[0].likesCount + 1 })
        .where(eq(communityPosts.id, postId));
    }

    return await getSingleCommunityPostDTO(postId, userId);
  } catch (error) {
    console.error('Database query failed in togglePostLikeForUser:', error);
    throw new Error('Could not update like status.', { cause: error });
  }
}

export async function togglePostBookmarkForUser(postId: number, userId: number) {
  try {
    const postRows = await db
      .select({ id: communityPosts.id })
      .from(communityPosts)
      .where(eq(communityPosts.id, postId))
      .limit(1);
    if (!postRows[0]) return null;

    const existing = await db
      .select()
      .from(communityBookmarks)
      .where(and(eq(communityBookmarks.postId, postId), eq(communityBookmarks.userId, userId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(communityBookmarks).where(eq(communityBookmarks.id, existing[0].id));
    } else {
      await db.insert(communityBookmarks).values({ postId, userId }).onConflictDoNothing();
    }

    return await getSingleCommunityPostDTO(postId, userId);
  } catch (error) {
    console.error('Database query failed in togglePostBookmarkForUser:', error);
    throw new Error('Could not update bookmark.', { cause: error });
  }
}

export async function addPostCommentForUser(
  postId: number,
  userId: number,
  authorName: string,
  content: string
) {
  try {
    const postRows = await db
      .select({ id: communityPosts.id })
      .from(communityPosts)
      .where(eq(communityPosts.id, postId))
      .limit(1);
    if (!postRows[0]) return null;

    const inserted = await db
      .insert(communityComments)
      .values({
        postId,
        userId,
        authorName,
        content,
        createdAt: new Date().toISOString(),
      })
      .returning();

    const c = inserted[0];
    return {
      id: c.id,
      post_id: c.postId,
      author_name: c.authorName,
      content: c.content,
      created_at: c.createdAt,
    };
  } catch (error) {
    console.error('Database query failed in addPostCommentForUser:', error);
    throw new Error('Could not post comment.', { cause: error });
  }
}

export async function deleteUserCommunityPost(postId: number, userId: number): Promise<boolean> {
  try {
    const res = await db
      .delete(communityPosts)
      .where(and(eq(communityPosts.id, postId), eq(communityPosts.userId, userId)))
      .returning({ id: communityPosts.id });
    return res.length > 0;
  } catch (error) {
    console.error('Database query failed in deleteUserCommunityPost:', error);
    throw new Error('Could not delete post.', { cause: error });
  }
}
