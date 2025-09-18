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
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import MeetingRoom from '@/components/MeetingRoom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { 
  Form, 
  FormControl, 
  FormDescription, 
  FormField, 
  FormItem, 
  FormLabel, 
  FormMessage 
} from '@/components/ui/form';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { 
  UserPlus, 
  Copy, 
  Check, 
  Mail, 
  Calendar, 
  Clock, 
  X, 
  ExternalLink,
  Send 
} from 'lucide-react';
import type { Meeting, Participant as DbParticipant, Invitation, InsertInvitation } from '@shared/schema';
import { insertInvitationSchema } from '@shared/schema';

export default function Meeting() {
  const { id: meetingId } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [participants, setParticipants] = useState<DbParticipant[]>([]);
  const [currentParticipant, setCurrentParticipant] = useState<DbParticipant | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [showInviteManager, setShowInviteManager] = useState(false);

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

  // Fetch invitations for this meeting (host only)
  const { data: invitations = [] } = useQuery({
    queryKey: ['/api/meetings', meetingId, 'invitations'],
    enabled: !!meetingId && !!currentParticipant?.isHost,
  }) as { data: Invitation[], isLoading: boolean };

  // Form for sending invitations
  const form = useForm<InsertInvitation>({
    resolver: zodResolver(insertInvitationSchema),
    defaultValues: {
      inviteeEmail: '',
      inviteeName: '',
      message: '',
    },
  });

  // Send invitation mutation
  const sendInvitationMutation = useMutation({
    mutationFn: async (data: InsertInvitation) => {
      const response = await apiRequest('POST', `/api/meetings/${meetingId}/invitations`, data);
      return await response.json() as Invitation;
    },
    onSuccess: (invitation: Invitation) => {
      queryClient.invalidateQueries({ queryKey: ['/api/meetings', meetingId, 'invitations'] });
      form.reset();
      toast({
        title: "Invitation Sent",
        description: `Invitation sent successfully to ${invitation.inviteeName}`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: `Failed to send invitation: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  // Delete invitation mutation
  const deleteInvitationMutation = useMutation({
    mutationFn: async (invitationId: string) => {
      const response = await apiRequest('DELETE', `/api/invitations/${invitationId}`);
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/meetings', meetingId, 'invitations'] });
      toast({
        title: "Success",
        description: "Invitation deleted successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error", 
        description: `Failed to delete invitation: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const onSubmitInvitation = (data: InsertInvitation) => {
    sendInvitationMutation.mutate(data);
  };

  const copyInviteLink = async (token: string) => {
    const inviteUrl = `${window.location.origin}/invite/${token}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedToken(token);
      toast({
        title: "Link Copied",
        description: "Invitation link copied to clipboard",
      });
      setTimeout(() => setCopiedToken(null), 2000);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to copy link to clipboard",
        variant: "destructive",
      });
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'pending': return 'outline';
      case 'accepted': return 'default';
      case 'declined': return 'destructive';
      case 'expired': return 'secondary';
      default: return 'outline';
    }
  };

  const formatDate = (date: string | null) => {
    if (!date) return 'No expiration';
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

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
  console.log('Meeting component render - currentParticipant:', currentParticipant);
  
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

  // Auto-join meeting when page loads (user-agnostic, once-only)
  useEffect(() => {
    console.log('Auto-join check:', { 
      hasMeeting: !!meeting, 
      hasUser: !!user, 
      isAuthenticated, 
      hasCurrentParticipant: !!currentParticipant, 
      isPending: joinMeetingMutation.isPending,
      hasJoined: hasJoinedRef.current
    });
    
    if (meeting && !currentParticipant && !joinMeetingMutation.isPending && !hasJoinedRef.current) {
      console.log('Attempting auto-join...');
      const userObj = user as any;
      const displayName = user 
        ? `${userObj.firstName || ''} ${userObj.lastName || ''}`.trim() || userObj.email || "User"
        : `Guest-${Math.random().toString(36).substring(2, 8)}`;
      
      const payload = {
        displayName,
        userId: userObj?.id,
        isHost: userObj?.id === (meeting as any)?.hostId
      };
      
      joinMeetingMutation.mutate(payload);
      hasJoinedRef.current = true;
    } else {
      console.log('Auto-join conditions not met...');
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