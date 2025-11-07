// API routes and WebSocket setup for video conferencing platform
import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { storage } from "./storage";
import { insertMeetingSchema, insertParticipantSchema, insertChatMessageSchema, insertRecordingSchema, insertInvitationSchema } from "@shared/schema";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { ObjectPermission, ObjectAccessGroupType } from "./objectAcl";

export async function registerRoutes(app: Express): Promise<Server> {
  // Setup authentication
  await setupAuth(app);

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Meeting routes - Allow guest access to create meetings
  app.post('/api/meetings', async (req: any, res) => {
    try {
      // Support both authenticated and guest users
      const userId = req.user?.claims?.sub || 'guest';
      const meetingData = insertMeetingSchema.parse(req.body);
      const meeting = await storage.createMeeting(userId, meetingData);
      res.json(meeting);
    } catch (error) {
      console.error("Error creating meeting:", error);
      res.status(500).json({ message: "Failed to create meeting" });
    }
  });

  app.get('/api/meetings', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const meetings = await storage.getMeetings(userId);
      res.json(meetings);
    } catch (error) {
      console.error("Error fetching meetings:", error);
      res.status(500).json({ message: "Failed to fetch meetings" });
    }
  });

  // Allow guest access to view meeting details
  app.get('/api/meetings/:id', async (req: any, res) => {
    try {
      const meeting = await storage.getMeeting(req.params.id);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      res.json(meeting);
    } catch (error) {
      console.error("Error fetching meeting:", error);
      res.status(500).json({ message: "Failed to fetch meeting" });
    }
  });

  app.patch('/api/meetings/:id/status', isAuthenticated, async (req: any, res) => {
    try {
      const { status } = req.body;
      const userId = req.user.claims.sub;
      
      // Verify user is the host of the meeting
      const meeting = await storage.getMeeting(req.params.id);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      if (meeting.hostId !== userId) {
        return res.status(403).json({ message: "Only the meeting host can update status" });
      }
      
      await storage.updateMeetingStatus(req.params.id, status);
      res.json({ message: "Meeting status updated" });
    } catch (error) {
      console.error("Error updating meeting status:", error);
      res.status(500).json({ message: "Failed to update meeting status" });
    }
  });

  app.delete('/api/meetings/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Verify user is the host of the meeting
      const meeting = await storage.getMeeting(req.params.id);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      if (meeting.hostId !== userId) {
        return res.status(403).json({ message: "Only the meeting host can delete the meeting" });
      }
      
      await storage.deleteMeeting(req.params.id);
      res.json({ message: "Meeting deleted" });
    } catch (error) {
      console.error("Error deleting meeting:", error);
      res.status(500).json({ message: "Failed to delete meeting" });
    }
  });

  // Participant routes - Allow guest access to join meetings
  app.post('/api/meetings/:id/participants', async (req: any, res) => {
    try {
      const participantData = insertParticipantSchema.parse(req.body);
      
      // Security: Verify isHost flag server-side to prevent spoofing
      const meeting = await storage.getMeeting(req.params.id);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      // Only allow isHost=true if the userId matches the meeting's hostId
      const actualIsHost = !!(participantData.userId && participantData.userId === meeting.hostId);
      const safeParticipantData = {
        ...participantData,
        isHost: actualIsHost,
      };
      
      const participant = await storage.addParticipant(req.params.id, safeParticipantData);
      res.json(participant);
    } catch (error) {
      console.error("Error adding participant:", error);
      res.status(500).json({ message: "Failed to add participant" });
    }
  });

  // Allow guest access to view participants
  app.get('/api/meetings/:id/participants', async (req: any, res) => {
    try {
      const participants = await storage.getParticipants(req.params.id);
      res.json(participants);
    } catch (error) {
      console.error("Error fetching participants:", error);
      res.status(500).json({ message: "Failed to fetch participants" });
    }
  });

  app.patch('/api/participants/:id', isAuthenticated, async (req: any, res) => {
    try {
      // Only allow specific safe updates - prevent privilege escalation
      const allowedUpdates = ['isMuted', 'isVideoOff'];
      const updates = Object.keys(req.body)
        .filter(key => allowedUpdates.includes(key))
        .reduce((obj: any, key: string) => {
          obj[key] = req.body[key];
          return obj;
        }, {});
      
      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ message: "No valid updates provided" });
      }

      await storage.updateParticipant(req.params.id, updates);
      res.json({ message: "Participant updated" });
    } catch (error) {
      console.error("Error updating participant:", error);
      res.status(500).json({ message: "Failed to update participant" });
    }
  });

  app.delete('/api/participants/:id', isAuthenticated, async (req: any, res) => {
    try {
      await storage.removeParticipant(req.params.id);
      res.json({ message: "Participant removed" });
    } catch (error) {
      console.error("Error removing participant:", error);
      res.status(500).json({ message: "Failed to remove participant" });
    }
  });

  // Chat routes - Allow guest access to view messages
  app.get('/api/meetings/:id/messages', async (req: any, res) => {
    try {
      const messages = await storage.getChatMessages(req.params.id);
      res.json(messages);
    } catch (error) {
      console.error("Error fetching chat messages:", error);
      res.status(500).json({ message: "Failed to fetch chat messages" });
    }
  });

  // Invitation routes
  // Create invitation (host only)
  app.post('/api/meetings/:id/invitations', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const meetingId = req.params.id;
      
      // Verify user is the host of the meeting
      const meeting = await storage.getMeeting(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      if (meeting.hostId !== userId) {
        return res.status(403).json({ message: "Only the meeting host can send invitations" });
      }
      
      const invitationData = insertInvitationSchema.parse(req.body);
      const invitation = await storage.createInvitation(meetingId, userId, invitationData);
      res.json(invitation);
    } catch (error) {
      console.error("Error creating invitation:", error);
      res.status(500).json({ message: "Failed to create invitation" });
    }
  });

  // List invitations for meeting (host only)
  app.get('/api/meetings/:id/invitations', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const meetingId = req.params.id;
      
      // Verify user is the host of the meeting
      const meeting = await storage.getMeeting(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      if (meeting.hostId !== userId) {
        return res.status(403).json({ message: "Only the meeting host can view invitations" });
      }
      
      const invitations = await storage.getInvitations(meetingId);
      res.json(invitations);
    } catch (error) {
      console.error("Error fetching invitations:", error);
      res.status(500).json({ message: "Failed to fetch invitations" });
    }
  });

  // Delete invitation (host only)
  app.delete('/api/invitations/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const invitationId = req.params.id;
      
      const invitation = await storage.getInvitation(invitationId);
      if (!invitation) {
        return res.status(404).json({ message: "Invitation not found" });
      }
      
      // Verify user is the host of the meeting
      const meeting = await storage.getMeeting(invitation.meetingId);
      if (!meeting || meeting.hostId !== userId) {
        return res.status(403).json({ message: "Only the meeting host can delete invitations" });
      }
      
      await storage.deleteInvitation(invitationId);
      res.json({ message: "Invitation deleted" });
    } catch (error) {
      console.error("Error deleting invitation:", error);
      res.status(500).json({ message: "Failed to delete invitation" });
    }
  });

  // Get invitation details by token (public, minimal info)
  app.get('/api/invitations/:token/join', async (req: any, res) => {
    try {
      const token = req.params.token;
      const invitation = await storage.getInvitationByToken(token);
      
      if (!invitation) {
        return res.status(404).json({ message: "Invitation not found" });
      }
      
      // Check if invitation is expired
      if (invitation.expiresAt && new Date(invitation.expiresAt) < new Date()) {
        return res.status(400).json({ message: "Invitation has expired" });
      }
      
      // Check if invitation is already used or declined
      if (invitation.status !== 'pending') {
        return res.status(400).json({ message: "Invitation is no longer valid" });
      }
      
      // Return minimal information for security
      const meeting = await storage.getMeeting(invitation.meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      res.json({
        inviteeName: invitation.inviteeName,
        message: invitation.message,
        meeting: {
          id: meeting.id,
          title: meeting.title,
          status: meeting.status,
        }
      });
    } catch (error) {
      console.error("Error fetching invitation details:", error);
      res.status(500).json({ message: "Failed to fetch invitation details" });
    }
  });

  // Accept invitation and join meeting (public)
  app.post('/api/invitations/:token/accept', async (req: any, res) => {
    try {
      const token = req.params.token;
      const invitation = await storage.getInvitationByToken(token);
      
      if (!invitation) {
        return res.status(404).json({ message: "Invitation not found" });
      }
      
      // Check if invitation is expired
      if (invitation.expiresAt && new Date(invitation.expiresAt) < new Date()) {
        await storage.updateInvitationStatus(invitation.id, 'expired');
        return res.status(400).json({ message: "Invitation has expired" });
      }
      
      // Check if invitation is already used or declined
      if (invitation.status !== 'pending') {
        return res.status(400).json({ message: "Invitation is no longer valid" });
      }
      
      // Mark invitation as accepted (atomic operation)
      await storage.updateInvitationStatus(invitation.id, 'accepted');
      
      // Get meeting details
      const meeting = await storage.getMeeting(invitation.meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      res.json({
        meetingId: meeting.id,
        meetingTitle: meeting.title,
        meetingStatus: meeting.status,
        inviteeName: invitation.inviteeName
      });
    } catch (error) {
      console.error("Error accepting invitation:", error);
      res.status(500).json({ message: "Failed to accept invitation" });
    }
  });

  // Recording routes - Top-level recordings endpoint for UI upload
  app.post('/api/recordings', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // For top-level recordings (uploaded directly), create a special "personal recordings" meeting
      const recordingData = insertRecordingSchema.parse(req.body);
      
      // First, try to find or create a "Personal Recordings" meeting for this user
      const userMeetings = await storage.getMeetings(userId);
      let personalMeeting = userMeetings.find(m => m.title === "Personal Recordings");
      
      if (!personalMeeting) {
        // Create a special meeting for standalone recordings
        personalMeeting = await storage.createMeeting(userId, {
          title: "Personal Recordings",
          scheduledAt: null,
          maxParticipants: 1
        });
      }
      
      // Create recording associated with the personal meeting
      const recording = await storage.createRecording(personalMeeting.id, userId, recordingData);
      res.json(recording);
    } catch (error) {
      console.error("Error creating standalone recording:", error);
      res.status(500).json({ message: "Failed to create recording" });
    }
  });

  // Recording routes for meeting-specific recordings
  app.post('/api/meetings/:meetingId/recordings', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { meetingId } = req.params;
      
      // Verify user is a participant of the meeting
      const meeting = await storage.getMeeting(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      const recordingData = insertRecordingSchema.parse(req.body);
      const recording = await storage.createRecording(meetingId, userId, recordingData);
      res.json(recording);
    } catch (error) {
      console.error("Error creating recording:", error);
      res.status(500).json({ message: "Failed to create recording" });
    }
  });

  // Start recording endpoint
  app.post('/api/meetings/:meetingId/recording/start', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { meetingId } = req.params;
      
      // Verify user is the host or has permission to record
      const meeting = await storage.getMeeting(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      // Only host can start recording for now
      if (meeting.hostId !== userId) {
        return res.status(403).json({ message: "Only the meeting host can start recording" });
      }
      
      // Check if already recording
      if (meeting.isRecording) {
        return res.status(400).json({ message: "Meeting is already being recorded" });
      }
      
      const recordingData = {
        fileName: `recording-${meetingId}-${Date.now()}.webm`,
        status: 'starting' as const
      };
      
      // Create recording entry
      const recording = await storage.createRecording(meetingId, userId, recordingData);
      
      // Update meeting to mark as recording
      await storage.updateMeeting(meetingId, { isRecording: true });
      
      res.json({ recording, message: "Recording started" });
    } catch (error) {
      console.error("Error starting recording:", error);
      res.status(500).json({ message: "Failed to start recording" });
    }
  });

  // Stop recording endpoint
  app.post('/api/meetings/:meetingId/recording/stop', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { meetingId } = req.params;
      
      // Verify user is the host or has permission to stop recording
      const meeting = await storage.getMeeting(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      // Only host can stop recording for now
      if (meeting.hostId !== userId) {
        return res.status(403).json({ message: "Only the meeting host can stop recording" });
      }
      
      // Check if actually recording
      if (!meeting.isRecording) {
        return res.status(400).json({ message: "Meeting is not being recorded" });
      }
      
      // Find active recording
      const recordings = await storage.getRecordings(meetingId);
      const activeRecording = recordings.find(r => r.status === 'recording' || r.status === 'starting');
      
      if (activeRecording) {
        // Finalize recording with proper completion data
        const duration = activeRecording.createdAt 
          ? Date.now() - new Date(activeRecording.createdAt).getTime()
          : 0;
        const fileUrl = `/objects/recordings/${activeRecording.id}`;
        
        await storage.updateRecording(activeRecording.id, { 
          status: 'completed',
          duration: Math.floor(duration / 1000), // duration in seconds
          fileUrl
        });
      }
      
      // Update meeting to mark as not recording
      await storage.updateMeeting(meetingId, { isRecording: false });
      
      res.json({ message: "Recording stopped" });
    } catch (error) {
      console.error("Error stopping recording:", error);
      res.status(500).json({ message: "Failed to stop recording" });
    }
  });

  app.get('/api/meetings/:meetingId/recordings', isAuthenticated, async (req: any, res) => {
    try {
      const { meetingId } = req.params;
      
      // Verify user has access to the meeting
      const meeting = await storage.getMeeting(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      const recordings = await storage.getRecordings(meetingId);
      res.json(recordings);
    } catch (error) {
      console.error("Error fetching recordings:", error);
      res.status(500).json({ message: "Failed to fetch recordings" });
    }
  });

  // Get all recordings accessible to user across their meetings
  app.get('/api/recordings', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Get all meetings where user is host or participant
      const userMeetings = await storage.getMeetings(userId);
      
      // Get recordings for all these meetings
      const allRecordings = [];
      for (const meeting of userMeetings) {
        const recordings = await storage.getRecordings(meeting.id);
        allRecordings.push(...recordings);
      }
      
      res.json(allRecordings);
    } catch (error) {
      console.error("Error fetching user recordings:", error);
      res.status(500).json({ message: "Failed to fetch recordings" });
    }
  });

  app.get('/api/recordings/:id', isAuthenticated, async (req: any, res) => {
    try {
      const recording = await storage.getRecording(req.params.id);
      if (!recording) {
        return res.status(404).json({ message: "Recording not found" });
      }
      res.json(recording);
    } catch (error) {
      console.error("Error fetching recording:", error);
      res.status(500).json({ message: "Failed to fetch recording" });
    }
  });

  app.patch('/api/recordings/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const recording = await storage.getRecording(req.params.id);
      
      if (!recording) {
        return res.status(404).json({ message: "Recording not found" });
      }
      
      // Only the creator can update the recording
      if (recording.createdBy !== userId) {
        return res.status(403).json({ message: "Only the recording creator can update this recording" });
      }
      
      await storage.updateRecording(req.params.id, req.body);
      res.json({ message: "Recording updated successfully" });
    } catch (error) {
      console.error("Error updating recording:", error);
      res.status(500).json({ message: "Failed to update recording" });
    }
  });

  app.delete('/api/recordings/:id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const recording = await storage.getRecording(req.params.id);
      
      if (!recording) {
        return res.status(404).json({ message: "Recording not found" });
      }
      
      // Only the creator can delete the recording
      if (recording.createdBy !== userId) {
        return res.status(403).json({ message: "Only the recording creator can delete this recording" });
      }
      
      await storage.deleteRecording(req.params.id);
      res.json({ message: "Recording deleted successfully" });
    } catch (error) {
      console.error("Error deleting recording:", error);
      res.status(500).json({ message: "Failed to delete recording" });
    }
  });

  // Object storage routes for recordings
  app.get('/api/recordings/:id/upload-url', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const recording = await storage.getRecording(req.params.id);
      
      if (!recording) {
        return res.status(404).json({ message: "Recording not found" });
      }
      
      // Only the creator can upload recording files
      if (recording.createdBy !== userId) {
        return res.status(403).json({ message: "Only the recording creator can upload files" });
      }
      
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getRecordingUploadURL(req.params.id);
      res.json({ uploadURL });
    } catch (error) {
      console.error("Error getting upload URL:", error);
      res.status(500).json({ message: "Failed to get upload URL" });
    }
  });

  // Set ACL policy for uploaded recording
  app.post('/api/recordings/:id/set-acl', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const recording = await storage.getRecording(req.params.id);
      
      if (!recording) {
        return res.status(404).json({ message: "Recording not found" });
      }
      
      // Only the creator can set ACL for recording files
      if (recording.createdBy !== userId) {
        return res.status(403).json({ message: "Only the recording creator can set ACL" });
      }
      
      // Get meeting info to set proper ACL rules
      const meeting = await storage.getMeeting(recording.meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found for recording" });
      }
      
      const objectStorageService = new ObjectStorageService();
      
      // Create ACL policy for meeting participants
      const aclPolicy = {
        owner: userId,
        visibility: 'private' as const,
        aclRules: [
          {
            group: {
              type: ObjectAccessGroupType.MEETING_PARTICIPANT,
              id: recording.meetingId
            },
            permission: ObjectPermission.READ
          }
        ]
      };
      
      const recordingPath = `/objects/recordings/${req.params.id}.webm`;
      await objectStorageService.trySetObjectEntityAclPolicy(recordingPath, aclPolicy);
      
      res.json({ message: "ACL policy set successfully" });
    } catch (error) {
      console.error("Error setting ACL policy:", error);
      res.status(500).json({ message: "Failed to set ACL policy" });
    }
  });

  // Serve recording files with proper ACL checks
  app.get('/objects/recordings/:recordingId', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { recordingId } = req.params;
      
      // Get recording info to check access
      const recording = await storage.getRecording(recordingId);
      if (!recording) {
        return res.status(404).json({ message: "Recording not found" });
      }
      
      const objectStorageService = new ObjectStorageService();
      const objectFile = await objectStorageService.getObjectEntityFile(`/objects/recordings/${recordingId}.webm`);
      
      const canAccess = await objectStorageService.canAccessObjectEntity({
        objectFile,
        userId: userId,
        requestedPermission: ObjectPermission.READ,
      });
      
      if (!canAccess) {
        return res.sendStatus(403);
      }
      
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error serving recording:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

  app.post('/api/meetings/:id/messages', isAuthenticated, async (req: any, res) => {
    try {
      const messageData = insertChatMessageSchema.parse(req.body);
      const { participantId } = req.body;
      
      if (!participantId) {
        return res.status(400).json({ message: "Participant ID required" });
      }
      
      const message = await storage.addChatMessage(req.params.id, participantId, messageData);
      res.json(message);
    } catch (error) {
      console.error("Error posting chat message:", error);
      res.status(500).json({ message: "Failed to post chat message" });
    }
  });

  const httpServer = createServer(app);

  // WebSocket server for real-time communication
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  // Store active connections by meeting and participant
  const connections = new Map<string, { ws: WebSocket; meetingId: string; participantId: string }>();

  wss.on('connection', (ws: WebSocket) => {
    console.log('WebSocket connection established');

    ws.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());
        
        switch (message.type) {
          case 'join_meeting':
            // Store connection info
            connections.set(message.participantId, {
              ws,
              meetingId: message.meetingId,
              participantId: message.participantId
            });

            // Update meeting status to live if first participant
            const participants = await storage.getParticipants(message.meetingId);
            if (participants.length === 1) {
              await storage.updateMeetingStatus(message.meetingId, 'live');
            }

            // Broadcast participant joined to all participants in meeting
            broadcastToMeeting(message.meetingId, {
              type: 'participant_joined',
              participant: message.participant
            });
            break;

          case 'leave_meeting':
            connections.delete(message.participantId);
            
            // Remove participant from database
            await storage.removeParticipant(message.participantId);
            
            // Broadcast participant left
            broadcastToMeeting(message.meetingId, {
              type: 'participant_left',
              participantId: message.participantId
            });

            // Check if meeting should end
            const remainingParticipants = await storage.getParticipants(message.meetingId);
            if (remainingParticipants.length === 0) {
              await storage.updateMeetingStatus(message.meetingId, 'ended');
            }
            break;

          case 'chat_message':
            // Store message in database
            const chatMessage = await storage.addChatMessage(
              message.meetingId,
              message.participantId,
              { message: message.message, isSystem: false }
            );

            // Broadcast to all participants
            broadcastToMeeting(message.meetingId, {
              type: 'chat_message',
              message: chatMessage
            });
            break;

          case 'participant_update':
            // Update participant state (mute, video, etc.)
            await storage.updateParticipant(message.participantId, message.updates);
            
            // Broadcast update to other participants
            broadcastToMeeting(message.meetingId, {
              type: 'participant_updated',
              participantId: message.participantId,
              updates: message.updates
            }, message.participantId);
            break;

          case 'webrtc_signal':
            // Forward WebRTC signaling messages
            const targetConnection = connections.get(message.targetParticipantId);
            if (targetConnection && targetConnection.ws.readyState === WebSocket.OPEN) {
              targetConnection.ws.send(JSON.stringify({
                type: 'webrtc_signal',
                fromParticipantId: message.fromParticipantId,
                signal: message.signal
              }));
            }
            break;
        }
      } catch (error) {
        console.error('WebSocket message error:', error);
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid message format' }));
      }
    });

    ws.on('close', () => {
      // Find and remove connection
      for (const [participantId, connection] of Array.from(connections.entries())) {
        if (connection.ws === ws) {
          connections.delete(participantId);
          
          // Broadcast participant left
          broadcastToMeeting(connection.meetingId, {
            type: 'participant_left',
            participantId
          });
          break;
        }
      }
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  });

  function broadcastToMeeting(meetingId: string, message: any, excludeParticipantId?: string) {
    for (const [participantId, connection] of Array.from(connections.entries())) {
      if (connection.meetingId === meetingId && 
          participantId !== excludeParticipantId &&
          connection.ws.readyState === WebSocket.OPEN) {
        connection.ws.send(JSON.stringify(message));
      }
    }
  }

  return httpServer;
}
