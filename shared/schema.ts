import { sql } from "drizzle-orm";
import { relations } from "drizzle-orm";
import {
  index,
  uniqueIndex,
  jsonb,
  pgTable,
  text,
  varchar,
  timestamp,
  integer,
  boolean,
  pgEnum,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table for Replit Auth
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Meeting status enum
export const meetingStatusEnum = pgEnum('meeting_status', ['scheduled', 'live', 'ended']);

// Meetings table
export const meetings = pgTable("meetings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  hostId: varchar("host_id").notNull().references(() => users.id),
  status: meetingStatusEnum("status").notNull().default('scheduled'),
  scheduledAt: timestamp("scheduled_at"),
  startedAt: timestamp("started_at"),
  endedAt: timestamp("ended_at"),
  isRecording: boolean("is_recording").default(false),
  maxParticipants: integer("max_participants").default(100),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Meeting participants table with unique constraints for atomic deduplication
export const participants = pgTable("participants", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  meetingId: varchar("meeting_id").notNull().references(() => meetings.id),
  userId: varchar("user_id").references(() => users.id), // Can be null for guest participants
  displayName: text("display_name").notNull(),
  joinedAt: timestamp("joined_at").defaultNow(),
  leftAt: timestamp("left_at"),
  isHost: boolean("is_host").default(false),
  isMuted: boolean("is_muted").default(false),
  isVideoOff: boolean("is_video_off").default(false),
}, (table) => [
  // Atomic unique constraints exactly per architect specification
  uniqueIndex("unique_active_user_participant")
    .on(table.meetingId, table.userId)
    .where(sql`${table.userId} IS NOT NULL AND ${table.leftAt} IS NULL`),
  uniqueIndex("unique_active_guest_participant")
    .on(table.meetingId, table.displayName)
    .where(sql`${table.userId} IS NULL AND ${table.leftAt} IS NULL`),
]);

// Chat messages table
export const chatMessages = pgTable("chat_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  meetingId: varchar("meeting_id").notNull().references(() => meetings.id),
  participantId: varchar("participant_id").notNull().references(() => participants.id),
  message: text("message").notNull(),
  isSystem: boolean("is_system").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Recording status enum
export const recordingStatusEnum = pgEnum('recording_status', ['starting', 'recording', 'stopping', 'completed', 'failed']);

// Meeting recordings table
export const recordings = pgTable("recordings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  meetingId: varchar("meeting_id").notNull().references(() => meetings.id),
  fileName: text("file_name").notNull(),
  fileUrl: text("file_url"),
  filePath: text("file_path"),
  fileSize: integer("file_size"),
  duration: integer("duration"), // in seconds
  status: recordingStatusEnum("status").notNull().default('starting'),
  startedAt: timestamp("started_at").defaultNow(),
  completedAt: timestamp("completed_at"),
  createdBy: varchar("created_by").notNull().references(() => users.id),
  isPublic: boolean("is_public").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Define relations
export const usersRelations = relations(users, ({ many }) => ({
  hostedMeetings: many(meetings),
  participants: many(participants),
}));

export const meetingsRelations = relations(meetings, ({ one, many }) => ({
  host: one(users, {
    fields: [meetings.hostId],
    references: [users.id],
  }),
  participants: many(participants),
  chatMessages: many(chatMessages),
  recordings: many(recordings),
}));

export const participantsRelations = relations(participants, ({ one, many }) => ({
  meeting: one(meetings, {
    fields: [participants.meetingId],
    references: [meetings.id],
  }),
  user: one(users, {
    fields: [participants.userId],
    references: [users.id],
  }),
  chatMessages: many(chatMessages),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  meeting: one(meetings, {
    fields: [chatMessages.meetingId],
    references: [meetings.id],
  }),
  participant: one(participants, {
    fields: [chatMessages.participantId],
    references: [participants.id],
  }),
}));

export const recordingsRelations = relations(recordings, ({ one }) => ({
  meeting: one(meetings, {
    fields: [recordings.meetingId],
    references: [meetings.id],
  }),
  creator: one(users, {
    fields: [recordings.createdBy],
    references: [users.id],
  }),
}));

// Zod schemas for validation
export const upsertUserSchema = createInsertSchema(users).pick({
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  profileImageUrl: true,
});

export const insertMeetingSchema = createInsertSchema(meetings).pick({
  title: true,
  scheduledAt: true,
  maxParticipants: true,
});

export const insertParticipantSchema = createInsertSchema(participants).pick({
  displayName: true,
  userId: true,
});

export const insertChatMessageSchema = createInsertSchema(chatMessages).pick({
  message: true,
  isSystem: true,
});

export const insertRecordingSchema = createInsertSchema(recordings).pick({
  fileName: true,
  isPublic: true,
});

// Type exports
export type UpsertUser = z.infer<typeof upsertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertMeeting = z.infer<typeof insertMeetingSchema>;
export type Meeting = typeof meetings.$inferSelect;
export type InsertParticipant = z.infer<typeof insertParticipantSchema>;
export type Participant = typeof participants.$inferSelect;
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type InsertRecording = z.infer<typeof insertRecordingSchema>;
export type Recording = typeof recordings.$inferSelect;
