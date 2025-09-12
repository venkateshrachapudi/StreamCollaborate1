// Storage implementation for video conferencing platform
import {
  users,
  meetings,
  participants,
  chatMessages,
  type User,
  type UpsertUser,
  type Meeting,
  type InsertMeeting,
  type Participant,
  type InsertParticipant,
  type ChatMessage,
  type InsertChatMessage,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, isNull } from "drizzle-orm";
import { randomUUID } from "crypto";

export interface IStorage {
  // User operations (required for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;

  // Meeting operations
  createMeeting(hostId: string, meeting: InsertMeeting): Promise<Meeting>;
  getMeeting(id: string): Promise<Meeting | undefined>;
  getMeetings(hostId: string): Promise<Meeting[]>;
  updateMeetingStatus(id: string, status: 'scheduled' | 'live' | 'ended'): Promise<void>;
  deleteMeeting(id: string): Promise<void>;

  // Participant operations
  addParticipant(meetingId: string, participant: InsertParticipant): Promise<Participant>;
  getParticipants(meetingId: string): Promise<Participant[]>;
  updateParticipant(id: string, updates: Partial<Participant>): Promise<void>;
  removeParticipant(id: string): Promise<void>;

  // Chat operations
  addChatMessage(meetingId: string, participantId: string, message: InsertChatMessage): Promise<ChatMessage>;
  getChatMessages(meetingId: string): Promise<ChatMessage[]>;
}

export class DatabaseStorage implements IStorage {
  // User operations
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  // Meeting operations
  async createMeeting(hostId: string, meeting: InsertMeeting): Promise<Meeting> {
    const [newMeeting] = await db
      .insert(meetings)
      .values({
        ...meeting,
        hostId,
      })
      .returning();
    return newMeeting;
  }

  async getMeeting(id: string): Promise<Meeting | undefined> {
    const [meeting] = await db.select().from(meetings).where(eq(meetings.id, id));
    return meeting;
  }

  async getMeetings(hostId: string): Promise<Meeting[]> {
    return await db
      .select()
      .from(meetings)
      .where(eq(meetings.hostId, hostId))
      .orderBy(desc(meetings.createdAt));
  }

  async updateMeetingStatus(id: string, status: 'scheduled' | 'live' | 'ended'): Promise<void> {
    await db
      .update(meetings)
      .set({ 
        status,
        ...(status === 'live' && { startedAt: new Date() }),
        ...(status === 'ended' && { endedAt: new Date() }),
        updatedAt: new Date()
      })
      .where(eq(meetings.id, id));
  }

  async deleteMeeting(id: string): Promise<void> {
    await db.delete(meetings).where(eq(meetings.id, id));
  }

  // Participant operations
  async addParticipant(meetingId: string, participant: InsertParticipant): Promise<Participant> {
    const [newParticipant] = await db
      .insert(participants)
      .values({
        ...participant,
        meetingId,
      })
      .returning();
    return newParticipant;
  }

  async getParticipants(meetingId: string): Promise<Participant[]> {
    return await db
      .select()
      .from(participants)
      .where(and(eq(participants.meetingId, meetingId), isNull(participants.leftAt)));
  }

  async updateParticipant(id: string, updates: Partial<Participant>): Promise<void> {
    await db
      .update(participants)
      .set(updates)
      .where(eq(participants.id, id));
  }

  async removeParticipant(id: string): Promise<void> {
    await db
      .update(participants)
      .set({ leftAt: new Date() })
      .where(eq(participants.id, id));
  }

  // Chat operations
  async addChatMessage(meetingId: string, participantId: string, message: InsertChatMessage): Promise<ChatMessage> {
    const [newMessage] = await db
      .insert(chatMessages)
      .values({
        ...message,
        meetingId,
        participantId,
      })
      .returning();
    return newMessage;
  }

  async getChatMessages(meetingId: string): Promise<ChatMessage[]> {
    return await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.meetingId, meetingId))
      .orderBy(chatMessages.createdAt);
  }
}

export const storage = new DatabaseStorage();
