import { GoogleGenAI, Type } from '@google/genai';
import type { FoodItem } from './fitnessEngine.ts';
import type { ProfileDTO as ProfileRow } from '../src/db/repository.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add a valid Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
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
  items: GeneratedMealItem[];
  slot_calories: number;
  slot_protein_g: number;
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

export async function generateSmartDietPlan(params: {
  profile: ProfileRow;
  availableFoods: FoodItem[];
  cuisineFocus: string;
  mealCount: number;
  specialRequest: string;
}): Promise<GeneratedDietPlan> {
  const ai = getGeminiClient();
  const foodCatalogSnippet = params.availableFoods
    .slice(0, 45)
    .map(
      (f) =>
        `${f.name} (${f.serving_size}: ${f.calories} kcal, P ${f.protein_g}g, C ${f.carbs_g}g, F ${f.fat_g}g, ${f.diet_type})`
    )
    .join('\n');

  const prompt = `Create a personalized 1-day meal plan for a Fit Club member.
Member Profile:
- Name: ${params.profile.name}
- Age: ${params.profile.age}, Gender: ${params.profile.gender}
- Height: ${params.profile.height_cm} cm, Current Weight: ${params.profile.weight_kg} kg, Target Weight: ${params.profile.target_weight_kg} kg
- Activity Level: ${params.profile.activity_level}
- Goal: ${params.profile.goal}
- Dietary Preference: ${params.profile.diet_preference} (STRICTLY follow this; never include meat/fish for veg/eggetarian/vegan, no eggs/dairy for vegan)
- Medical / Allergy Notes: ${params.profile.medical_notes || 'None'}
- Daily Targets: ${params.profile.calorie_target} kcal, Protein ${params.profile.protein_target_g}g, Carbs ${params.profile.carbs_target_g}g, Fat ${params.profile.fat_target_g}g

Preferences for this plan:
- Cuisine / Style Focus: ${params.cuisineFocus || 'Balanced Indian home-cooked & high-protein'}
- Number of meal slots: ${params.mealCount} (e.g., Breakfast, Lunch, Snacks, Dinner)
- Additional Request: ${params.specialRequest || 'Hit protein goal closely while keeping meals practical.'}

Prefer items from this verified Indian & everyday food database when applicable, using accurate realistic macros:
${foodCatalogSnippet}

Ensure total_calories is within +/- 7% of ${params.profile.calorie_target} kcal and total_protein_g is close to ${params.profile.protein_target_g}g.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are an evidence-based sports nutritionist and Indian meal planning specialist. Output clean structured JSON matching the schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          strategy_summary: { type: Type.STRING },
          total_calories: { type: Type.NUMBER },
          total_protein_g: { type: Type.NUMBER },
          total_carbs_g: { type: Type.NUMBER },
          total_fat_g: { type: Type.NUMBER },
          hydration_tip: { type: Type.STRING },
          meals: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                meal_type: { type: Type.STRING },
                time_suggestion: { type: Type.STRING },
                slot_calories: { type: Type.NUMBER },
                slot_protein_g: { type: Type.NUMBER },
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      food_name: { type: Type.STRING },
                      serving_size: { type: Type.STRING },
                      calories: { type: Type.NUMBER },
                      protein_g: { type: Type.NUMBER },
                      carbs_g: { type: Type.NUMBER },
                      fat_g: { type: Type.NUMBER },
                      prep_note: { type: Type.STRING },
                    },
                    required: [
                      'food_name',
                      'serving_size',
                      'calories',
                      'protein_g',
                      'carbs_g',
                      'fat_g',
                      'prep_note',
                    ],
                  },
                },
              },
              required: ['meal_type', 'time_suggestion', 'slot_calories', 'slot_protein_g', 'items'],
            },
          },
        },
        required: [
          'title',
          'strategy_summary',
          'total_calories',
          'total_protein_g',
          'total_carbs_g',
          'total_fat_g',
          'hydration_tip',
          'meals',
        ],
      },
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty diet plan response.');
  }
  return JSON.parse(text) as GeneratedDietPlan;
}

export async function generateSmartWorkoutPlan(params: {
  profile: ProfileRow;
  focusArea: string;
  equipment: string;
  durationMin: number;
  experienceLevel: string;
}): Promise<GeneratedWorkoutPlan> {
  const ai = getGeminiClient();

  const prompt = `Design a tailored single-session workout plan for this Fit Club member:
- Age: ${params.profile.age}, Gender: ${params.profile.gender}
- Weight: ${params.profile.weight_kg} kg, Goal: ${params.profile.goal}
- Activity Level: ${params.profile.activity_level}
- Medical / Injury Notes: ${params.profile.medical_notes || 'None'}
- Focus Area / Split: ${params.focusArea}
- Available Equipment: ${params.equipment}
- Target Duration: ${params.durationMin} minutes
- Experience Level: ${params.experienceLevel}

Provide realistic calorie burn estimates based on body weight and duration, crisp form cues, and safe exercise progression.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are a certified strength & conditioning coach. Output safe, actionable, structured workout JSON.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          split_type: { type: Type.STRING },
          duration_min: { type: Type.NUMBER },
          estimated_calories_burned: { type: Type.NUMBER },
          intensity: { type: Type.STRING },
          warmup: { type: Type.ARRAY, items: { type: Type.STRING } },
          exercises: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                muscle_group: { type: Type.STRING },
                sets: { type: Type.NUMBER },
                reps_or_duration: { type: Type.STRING },
                rest_seconds: { type: Type.NUMBER },
                form_cue: { type: Type.STRING },
              },
              required: ['name', 'muscle_group', 'sets', 'reps_or_duration', 'rest_seconds', 'form_cue'],
            },
          },
          cooldown: { type: Type.ARRAY, items: { type: Type.STRING } },
          coach_notes: { type: Type.STRING },
        },
        required: [
          'title',
          'split_type',
          'duration_min',
          'estimated_calories_burned',
          'intensity',
          'warmup',
          'exercises',
          'cooldown',
          'coach_notes',
        ],
      },
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty workout plan response.');
  }
  return JSON.parse(text) as GeneratedWorkoutPlan;
}

export async function runFitnessCoachChat(params: {
  message: string;
  history: Array<{ role: string; content: string }>;
  contextSummary: string;
}): Promise<string> {
  const ai = getGeminiClient();

  const formattedHistory = params.history
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-12)
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

  const chat = ai.chats.create({
    model: 'gemini-4-hydrogen',
    history: formattedHistory,
    config: {
      systemInstruction: `You are the Fit Club AI Coach — a knowledgeable, practical nutrition and fitness specialist.
Always ground your recommendations in the member's live Fit Club telemetry below. Be concise, specific with gram/calorie numbers when suggesting Indian or everyday foods, and respectful of dietary preferences and medical notes. Do not diagnose medical conditions; suggest consulting a doctor for clinical symptoms.

LIVE MEMBER CONTEXT:
${params.contextSummary}`,
    },
  });

  const response = await chat.sendMessage({ message: params.message });
  const reply = response.text?.trim();
  if (!reply) {
    throw new Error('Fit Club AI Coach did not return a response.');
  }
  return reply;
}
