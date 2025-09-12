// Meeting page for video conferencing
import { useParams, useLocation } from 'wouter';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useWebSocketContext } from '@/contexts/WebSocketContext';
import { useWebRTC } from '@/hooks/useWebRTC';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { isUnauthorizedError } from '@/lib/authUtils';
import { useEffect, useState, useRef } from 'react';
import MeetingRoom from '@/components/MeetingRoom';
import type { Meeting, Participant as DbParticipant } from '@shared/schema';

export default function Meeting() {
  const { id: meetingId } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [participants, setParticipants] = useState<DbParticipant[]>([]);
  const [currentParticipant, setCurrentParticipant] = useState<DbParticipant | null>(null);

  // UI Participant type for MeetingRoom component
  type UiParticipant = {
    id: string;
    name: string;
    avatar?: string;
    isHost?: boolean;
    isMuted?: boolean;
    isVideoOff?: boolean;
    isSpeaking?: boolean;
    stream?: MediaStream;
    isConnected?: boolean;
  };
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [connectedPeers, setConnectedPeers] = useState<Map<string, any>>(new Map());
  
  // Guard to prevent multiple join attempts
  const hasJoinedRef = useRef(false);

  // Fetch meeting details
  const { data: meeting, isLoading: isLoadingMeeting, error: meetingError } = useQuery({
    queryKey: ['/api/meetings', meetingId],
    enabled: !!meetingId,
    retry: false,
  });

  // Handle meeting fetch error
  useEffect(() => {
    if (meetingError) {
      if (isUnauthorizedError(meetingError as Error)) {
        toast({
          title: "Unauthorized",
          description: "Please sign in to join the meeting",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to load meeting details",
        variant: "destructive",
      });
      setLocation('/');
    }
  }, [meetingError, toast, setLocation]);

  // Fetch participants
  const { data: participantsData = [] } = useQuery({
    queryKey: ['/api/meetings', meetingId, 'participants'],
    enabled: !!meetingId,
  });

  // Update participants when data changes
  useEffect(() => {
    if (participantsData && Array.isArray(participantsData)) {
      setParticipants(participantsData);
    }
  }, [participantsData]);

  // Fetch chat messages
  const { data: messagesData = [] } = useQuery({
    queryKey: ['/api/meetings', meetingId, 'messages'],
    enabled: !!meetingId,
  });

  // Update chat messages when data changes
  useEffect(() => {
    if (messagesData && Array.isArray(messagesData)) {
      setChatMessages(messagesData);
    }
  }, [messagesData]);

  // Join meeting mutation
  const joinMeetingMutation = useMutation({
    mutationFn: async (participantData: { displayName: string; userId?: string }) => {
      // Guard against multiple join attempts (set immediately to prevent races)
      if (hasJoinedRef.current) {
        throw new Error('Already joined meeting');
      }
      hasJoinedRef.current = true; // Set BEFORE request to prevent concurrent calls
      
      const response = await fetch(`/api/meetings/${meetingId}/participants`, {
        method: 'POST',
        body: JSON.stringify(participantData),
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      return response.json();
    },
    onSuccess: (participant) => {
      // Already marked as joined before request
      setCurrentParticipant(participant);
      queryClient.invalidateQueries({ queryKey: ['/api/meetings', meetingId, 'participants'] });
      
      // Send WebSocket join message
      sendMessage({
        type: 'join_meeting',
        meetingId,
        participantId: participant.id,
        participant,
      });
    },
    onError: (error: Error) => {
      hasJoinedRef.current = false; // Reset on error
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "Please sign in to join the meeting",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Error",
        description: "Failed to join meeting",
        variant: "destructive",
      });
    },
  });

  // WebSocket for real-time communication
  const { isConnected, sendMessage, subscribe } = useWebSocketContext();
  
  // Subscribe to WebSocket messages for meeting management
  useEffect(() => {
    const unsubscribe = subscribe((message) => {
      switch (message.type) {
        case 'participant_joined':
          // Prevent duplicate participants in UI
          setParticipants(prev => {
            const exists = prev.some(p => p.id === message.participant.id);
            return exists ? prev : [...prev, message.participant];
          });
          break;
        case 'participant_left':
          setParticipants(prev => prev.filter(p => p.id !== message.participantId));
          break;
        case 'participant_updated':
          setParticipants(prev => 
            prev.map(p => 
              p.id === message.participantId 
                ? { ...p, ...message.updates }
                : p
            )
          );
          break;
        case 'chat_message':
          setChatMessages(prev => [...prev, message.message]);
          break;
        // Note: webrtc_signal messages are handled by the useWebRTC hook
      }
    });
    
    return unsubscribe;
  }, [subscribe]);

  // WebRTC integration
  const {
    localStream,
    screenStream,
    isScreenSharing,
    peers,
    connectionStates,
    isInitialized: isWebRTCInitialized,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    mediaConstraints,
  } = useWebRTC(
    meetingId || '',
    currentParticipant?.id || '',
    (participantId, stream) => {
      console.log('Peer connected:', participantId);
      setConnectedPeers(prev => {
        const newMap = new Map(prev);
        newMap.set(participantId, { stream, connected: true });
        return newMap;
      });
    },
    (participantId) => {
      console.log('Peer disconnected:', participantId);
      setConnectedPeers(prev => {
        const newMap = new Map(prev);
        newMap.delete(participantId);
        return newMap;
      });
    }
  );

  const handleWebRTCSignal = (fromParticipantId: string, signal: any) => {
    // WebRTC signaling is now handled by the useWebRTC hook
    console.log('WebRTC signal handled by hook:', fromParticipantId, signal);
  };

  // Auto-join meeting when page loads
  useEffect(() => {
    if (meeting && user && !currentParticipant && !joinMeetingMutation.isPending) {
      const userObj = user as any;
      const displayName = userObj.firstName && userObj.lastName 
        ? `${userObj.firstName} ${userObj.lastName}`
        : userObj.email || 'Guest';
      
      joinMeetingMutation.mutate({
        displayName,
        userId: userObj.id,
      });
    } else if (meeting && !isAuthenticated && !currentParticipant && !joinMeetingMutation.isPending) {
      // For guest access - could prompt for name
      joinMeetingMutation.mutate({
        displayName: `Guest ${Math.random().toString(36).substring(2, 8)}`,
      });
    }
  }, [meeting, user, isAuthenticated, currentParticipant, joinMeetingMutation]);

  // Leave meeting when component unmounts
  useEffect(() => {
    return () => {
      if (currentParticipant) {
        sendMessage({
          type: 'leave_meeting',
          meetingId,
          participantId: currentParticipant.id,
        });
      }
    };
  }, [currentParticipant, meetingId, sendMessage]);

  const handleLeaveMeeting = async () => {
    hasJoinedRef.current = false; // Reset join guard
    
    if (currentParticipant) {
      // Send WebSocket leave message
      sendMessage({
        type: 'leave_meeting',
        meetingId,
        participantId: currentParticipant.id,
      });
      
      // Also make HTTP call to mark as left
      try {
        await fetch(`/api/participants/${currentParticipant.id}`, {
          method: 'DELETE'
        });
      } catch (error) {
        console.warn('Failed to mark participant as left:', error);
      }
    }
    setLocation('/');
  };

  if (!meetingId) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-foreground mb-4">Meeting not found</h1>
          <p className="text-muted-foreground">The meeting ID provided is invalid.</p>
        </div>
      </div>
    );
  }

  if (isLoadingMeeting) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading meeting...</p>
        </div>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-foreground mb-4">Meeting not found</h1>
          <p className="text-muted-foreground">This meeting does not exist or has been deleted.</p>
        </div>
      </div>
    );
  }

  const meetingObj = meeting as any;
  
  // Map DB participants to UI participants with proper type safety
  const uiParticipants: UiParticipant[] = participants.map((p) => ({
    id: p.id,
    name: p.displayName || 'Guest',
    isHost: !!p.isHost,
    isMuted: !!p.isMuted,
    isVideoOff: !!p.isVideoOff,
    stream: connectedPeers.get(p.id)?.stream,
    isConnected: connectionStates.get(p.id) === 'connected',
  }));

  const localUiParticipant: UiParticipant | null = currentParticipant ? {
    id: currentParticipant.id,
    name: currentParticipant.displayName || 'You',
    isHost: !!currentParticipant.isHost,
    isMuted: !mediaConstraints.audio,
    isVideoOff: !mediaConstraints.video,
    isSpeaking: false,
    stream: localStream,
    isConnected: true,
  } : null;

  if (!localUiParticipant) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-muted-foreground">Joining meeting...</p>
        </div>
      </div>
    );
  }

  return (
    <MeetingRoom
      meetingTitle={meetingObj?.title || 'Meeting'}
      meetingId={meetingId}
      onLeaveMeeting={handleLeaveMeeting}
      participants={uiParticipants}
      localParticipant={localUiParticipant}
      localStream={localStream}
      remoteStreams={new Map(Array.from(connectedPeers.entries()).map(([id, data]) => [id, data.stream]))}
      onToggleAudio={(muted) => {
        toggleAudio(muted);
        // Update participant state via WebSocket
        sendMessage({
          type: 'participant_update',
          meetingId,
          participantId: currentParticipant?.id,
          updates: { isMuted: muted },
        });
      }}
      onToggleVideo={(videoOff) => {
        toggleVideo(videoOff);
        // Update participant state via WebSocket
        sendMessage({
          type: 'participant_update',
          meetingId,
          participantId: currentParticipant?.id,
          updates: { isVideoOff: videoOff },
        });
      }}
      isScreenSharing={isScreenSharing}
      onToggleScreenShare={async () => {
        try {
          await toggleScreenShare();
          // Update participant state via WebSocket
          sendMessage({
            type: 'participant_update',
            meetingId,
            participantId: currentParticipant?.id,
            updates: { isScreenSharing: !isScreenSharing },
          });
        } catch (error) {
          console.error('Error toggling screen share:', error);
          toast({
            title: "Screen Share Error",
            description: error instanceof Error ? error.message : "Failed to toggle screen sharing",
            variant: "destructive",
          });
        }
      }}
      mediaConstraints={mediaConstraints}
    />
  );
}