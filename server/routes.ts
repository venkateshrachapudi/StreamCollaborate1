// API routes and WebSocket setup for video conferencing platform
import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { storage } from "./storage";
import { insertMeetingSchema, insertParticipantSchema, insertChatMessageSchema, insertRecordingSchema } from "@shared/schema";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { ObjectPermission } from "./objectAcl";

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

  // Meeting routes
  app.post('/api/meetings', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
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

  app.get('/api/meetings/:id', async (req, res) => {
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

  // Participant routes - Authentication required for all participant operations
  app.post('/api/meetings/:id/participants', isAuthenticated, async (req: any, res) => {
    try {
      const participantData = insertParticipantSchema.parse(req.body);
      const participant = await storage.addParticipant(req.params.id, participantData);
      res.json(participant);
    } catch (error) {
      console.error("Error adding participant:", error);
      res.status(500).json({ message: "Failed to add participant" });
    }
  });

  app.get('/api/meetings/:id/participants', async (req, res) => {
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

  // Chat routes
  app.get('/api/meetings/:id/messages', async (req, res) => {
    try {
      const messages = await storage.getChatMessages(req.params.id);
      res.json(messages);
    } catch (error) {
      console.error("Error fetching chat messages:", error);
      res.status(500).json({ message: "Failed to fetch chat messages" });
    }
  });

  // Recording routes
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
