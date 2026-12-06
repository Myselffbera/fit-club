import { relations } from 'drizzle-orm';
import {
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Fit Club Member'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  name: text('name').notNull(),
  age: integer('age').notNull(),
  gender: text('gender').notNull(),
  heightCm: real('height_cm').notNull(),
  weightKg: real('weight_kg').notNull(),
  targetWeightKg: real('target_weight_kg').notNull(),
  activityLevel: text('activity_level').notNull(),
  goal: text('goal').notNull(),
  dietPreference: text('diet_preference').notNull(),
  medicalNotes: text('medical_notes').notNull().default(''),
  waterTargetMl: integer('water_target_ml').notNull().default(2800),
  bmr: integer('bmr').notNull(),
  tdee: integer('tdee').notNull(),
  calorieTarget: integer('calorie_target').notNull(),
  proteinTargetG: integer('protein_target_g').notNull(),
  carbsTargetG: integer('carbs_target_g').notNull(),
  fatTargetG: integer('fat_target_g').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const foods = pgTable('foods', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  servingSize: text('serving_size').notNull(),
  calories: real('calories').notNull(),
  proteinG: real('protein_g').notNull(),
  carbsG: real('carbs_g').notNull(),
  fatG: real('fat_g').notNull(),
  fiberG: real('fiber_g').notNull().default(0),
  dietType: text('diet_type').notNull().default('veg'),
  category: text('category').notNull().default('main'),
  isCustom: integer('is_custom').notNull().default(0),
});

export const foodLogs = pgTable('food_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  logDate: text('log_date').notNull(),
  mealType: text('meal_type').notNull(),
  foodId: integer('food_id'),
  foodName: text('food_name').notNull(),
  servings: real('servings').notNull().default(1),
  calories: real('calories').notNull(),
  proteinG: real('protein_g').notNull(),
  carbsG: real('carbs_g').notNull(),
  fatG: real('fat_g').notNull(),
  createdAt: text('created_at').notNull(),
});

export const workoutLogs = pgTable('workout_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  logDate: text('log_date').notNull(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  durationMin: integer('duration_min').notNull(),
  caloriesBurned: real('calories_burned').notNull(),
  intensity: text('intensity').notNull().default('Moderate'),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull(),
});

export const waterLogs = pgTable(
  'water_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    logDate: text('log_date').notNull(),
    ml: integer('ml').notNull().default(0),
  },
  (table) => [uniqueIndex('water_logs_user_date_idx').on(table.userId, table.logDate)]
);

export const weightLogs = pgTable('weight_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  logDate: text('log_date').notNull(),
  weightKg: real('weight_kg').notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull(),
});

export const savedDietPlans = pgTable('saved_diet_plans', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  planDate: text('plan_date').notNull(),
  title: text('title').notNull(),
  totalCalories: integer('total_calories').notNull(),
  totalProtein: integer('total_protein').notNull(),
  totalCarbs: integer('total_carbs').notNull(),
  totalFat: integer('total_fat').notNull(),
  planJson: text('plan_json').notNull(),
  createdAt: text('created_at').notNull(),
});

export const savedWorkoutPlans = pgTable('saved_workout_plans', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  goal: text('goal').notNull(),
  splitType: text('split_type').notNull(),
  planJson: text('plan_json').notNull(),
  createdAt: text('created_at').notNull(),
});

export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  createdAt: text('created_at').notNull(),
});

export const communityPosts = pgTable('community_posts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' }),
  authorName: text('author_name').notNull(),
  authorHandle: text('author_handle').notNull(),
  authorAvatar: text('author_avatar').notNull().default(''),
  postType: text('post_type').notNull().default('progress_photo'),
  title: text('title').notNull(),
  caption: text('caption').notNull(),
  blogBody: text('blog_body').notNull().default(''),
  imageUrl: text('image_url').notNull().default(''),
  metricHighlight: text('metric_highlight').notNull().default(''),
  likesCount: integer('likes_count').notNull().default(0),
  createdAt: text('created_at').notNull(),
});

export const communityLikes = pgTable(
  'community_likes',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => communityPosts.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [uniqueIndex('community_likes_post_user_idx').on(table.postId, table.userId)]
);

export const communityBookmarks = pgTable(
  'community_bookmarks',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => communityPosts.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [uniqueIndex('community_bookmarks_post_user_idx').on(table.postId, table.userId)]
);

export const communityComments = pgTable('community_comments', {
  id: serial('id').primaryKey(),
  postId: integer('post_id')
    .references(() => communityPosts.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' }),
  authorName: text('author_name').notNull(),
  content: text('content').notNull(),
  createdAt: text('created_at').notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(profiles, { fields: [users.id], references: [profiles.userId] }),
  foodLogs: many(foodLogs),
  workoutLogs: many(workoutLogs),
  waterLogs: many(waterLogs),
  weightLogs: many(weightLogs),
  communityPosts: many(communityPosts),
}));

export const communityPostsRelations = relations(communityPosts, ({ many }) => ({
  comments: many(communityComments),
  likes: many(communityLikes),
  bookmarks: many(communityBookmarks),
}));

export const communityCommentsRelations = relations(communityComments, ({ one }) => ({
  post: one(communityPosts, {
    fields: [communityComments.postId],
    references: [communityPosts.id],
  }),
}));
