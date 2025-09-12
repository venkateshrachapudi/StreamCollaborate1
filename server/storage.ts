// Storage implementation for video conferencing platform
import {
  users,
  meetings,
  participants,
  chatMessages,
  recordings,
  invitations,
  type User,
  type UpsertUser,
  type Meeting,
  type InsertMeeting,
  type Participant,
  type InsertParticipant,
  type ChatMessage,
  type InsertChatMessage,
  type Recording,
  type InsertRecording,
  type Invitation,
  type InsertInvitation,
  insertInvitationSchema,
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
  updateMeeting(id: string, updates: Partial<Meeting>): Promise<void>;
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

  // Recording operations
  createRecording(meetingId: string, createdBy: string, recording: InsertRecording): Promise<Recording>;
  getRecording(id: string): Promise<Recording | undefined>;
  getRecordings(meetingId: string): Promise<Recording[]>;
  updateRecording(id: string, updates: Partial<Recording>): Promise<void>;
  deleteRecording(id: string): Promise<void>;

  // Invitation operations
  createInvitation(meetingId: string, invitedBy: string, invitation: InsertInvitation): Promise<Invitation>;
  getInvitation(id: string): Promise<Invitation | undefined>;
  getInvitationByToken(token: string): Promise<Invitation | undefined>;
  getInvitations(meetingId: string): Promise<Invitation[]>;
  updateInvitationStatus(id: string, status: 'accepted' | 'declined' | 'expired'): Promise<void>;
  deleteInvitation(id: string): Promise<void>;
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

  async updateMeeting(id: string, updates: Partial<Meeting>): Promise<void> {
    await db
      .update(meetings)
      .set({ 
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(meetings.id, id));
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

  // Participant operations with atomic deduplication
  async addParticipant(meetingId: string, participant: InsertParticipant): Promise<Participant> {
    try {
      // Attempt to create participant first (optimistic approach)
      const [newParticipant] = await db
        .insert(participants)
        .values({
          ...participant,
          meetingId,
        })
        .returning();
      console.log(`Created new participant ${newParticipant.id} in meeting ${meetingId}`);
      return newParticipant;
    } catch (error) {
      // If creation fails (likely due to race condition), find existing participant
      console.log(`Participant creation failed, checking for existing participant: ${error instanceof Error ? error.message : 'Unknown error'}`);
      
      if (participant.userId) {
        // For authenticated users, find by userId and meetingId
        const existingParticipant = await db
          .select()
          .from(participants)
          .where(
            and(
              eq(participants.meetingId, meetingId),
              eq(participants.userId, participant.userId),
              isNull(participants.leftAt) // Still active in meeting
            )
          )
          .limit(1);
        
        if (existingParticipant.length > 0) {
          console.log(`Returning existing participant for user ${participant.userId} in meeting ${meetingId}`);
          return existingParticipant[0];
        }
      } else {
        // For guest users, find by displayName and meetingId
        const existingParticipant = await db
          .select()
          .from(participants)
          .where(
            and(
              eq(participants.meetingId, meetingId),
              eq(participants.displayName, participant.displayName),
              isNull(participants.leftAt) // Still active in meeting
            )
          )
          .limit(1);
        
        if (existingParticipant.length > 0) {
          console.log(`Returning existing guest participant ${participant.displayName} in meeting ${meetingId}`);
          return existingParticipant[0];
        }
      }
      
      // If we still can't find existing participant, rethrow original error
      throw error;
    }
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

  // Recording operations
  async createRecording(meetingId: string, createdBy: string, recording: InsertRecording): Promise<Recording> {
    const [newRecording] = await db
      .insert(recordings)
      .values({
        ...recording,
        meetingId,
        createdBy,
      })
      .returning();
    return newRecording;
  }

  async getRecording(id: string): Promise<Recording | undefined> {
    const [recording] = await db.select().from(recordings).where(eq(recordings.id, id));
    return recording;
  }

  async getRecordings(meetingId: string): Promise<Recording[]> {
    return await db
      .select()
      .from(recordings)
      .where(eq(recordings.meetingId, meetingId))
      .orderBy(desc(recordings.createdAt));
  }

  async updateRecording(id: string, updates: Partial<Recording>): Promise<void> {
    await db
      .update(recordings)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(recordings.id, id));
  }

  async deleteRecording(id: string): Promise<void> {
    await db.delete(recordings).where(eq(recordings.id, id));
  }

  // Invitation operations
  async createInvitation(meetingId: string, invitedBy: string, invitation: InsertInvitation): Promise<Invitation> {
    const [newInvitation] = await db
      .insert(invitations)
      .values({
        ...invitation,
        meetingId,
        invitedBy,
      })
      .returning();
    return newInvitation;
  }

  async getInvitation(id: string): Promise<Invitation | undefined> {
    const [invitation] = await db.select().from(invitations).where(eq(invitations.id, id));
    return invitation;
  }

  async getInvitationByToken(token: string): Promise<Invitation | undefined> {
    const [invitation] = await db.select().from(invitations).where(eq(invitations.inviteToken, token));
    return invitation;
  }

  async getInvitations(meetingId: string): Promise<Invitation[]> {
    return await db
      .select()
      .from(invitations)
      .where(eq(invitations.meetingId, meetingId))
      .orderBy(desc(invitations.createdAt));
  }

  async updateInvitationStatus(id: string, status: 'accepted' | 'declined' | 'expired'): Promise<void> {
    await db
      .update(invitations)
      .set({ 
        status,
        respondedAt: new Date(),
        updatedAt: new Date() 
      })
      .where(eq(invitations.id, id));
  }

  async deleteInvitation(id: string): Promise<void> {
    await db.delete(invitations).where(eq(invitations.id, id));
  }
}

export const storage = new DatabaseStorage();
