// Meeting page for video conferencing
import { useParams, useLocation } from 'wouter';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { isUnauthorizedError } from '@/lib/authUtils';
import { useEffect, useState, useRef } from 'react';
import MeetingRoom from '@/components/MeetingRoom';
import type { Meeting, Participant } from '@shared/schema';

export default function Meeting() {
  const { id: meetingId } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [currentParticipant, setCurrentParticipant] = useState<Participant | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);

  // Fetch meeting details
  const { data: meeting, isLoading: isLoadingMeeting, error: meetingError } = useQuery({
    queryKey: ['/api/meetings', meetingId],
    queryFn: () => apiRequest(`/api/meetings/${meetingId}`),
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
    queryFn: () => apiRequest(`/api/meetings/${meetingId}/participants`),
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
    queryFn: () => apiRequest(`/api/meetings/${meetingId}/messages`),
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
  const { isConnected, sendMessage } = useWebSocket((message) => {
    switch (message.type) {
      case 'participant_joined':
        setParticipants(prev => [...prev, message.participant]);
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
      case 'webrtc_signal':
        // Handle WebRTC signaling for peer connections
        handleWebRTCSignal(message.fromParticipantId, message.signal);
        break;
    }
  });

  const handleWebRTCSignal = (fromParticipantId: string, signal: any) => {
    // This would be implemented to handle WebRTC signaling
    console.log('Received WebRTC signal from', fromParticipantId, signal);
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

  const handleLeaveMeeting = () => {
    if (currentParticipant) {
      sendMessage({
        type: 'leave_meeting',
        meetingId,
        participantId: currentParticipant.id,
      });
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
  
  return (
    <MeetingRoom
      meetingTitle={meetingObj?.title || 'Meeting'}
      meetingId={meetingId}
      onLeaveMeeting={handleLeaveMeeting}
    />
  );
}