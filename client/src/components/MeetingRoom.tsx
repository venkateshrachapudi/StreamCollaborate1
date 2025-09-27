import { useState } from 'react';
import VideoGrid from './VideoGrid';
import ControlBar from './ControlBar';
import ChatPanel from './ChatPanel';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { X, Users, MessageSquare, LayoutGrid, User } from 'lucide-react';

interface Participant {
  id: string;
  name: string;
  avatar?: string;
  isHost?: boolean;
  isMuted?: boolean;
  isVideoOff?: boolean;
  isSpeaking?: boolean;
  stream?: MediaStream;
  isConnected?: boolean;
}

interface MeetingRoomProps {
  meetingTitle?: string;
  meetingId?: string;
  onLeaveMeeting?: () => void;
  participants?: Participant[];
  localParticipant?: Participant;
  localStream?: MediaStream;
  remoteStreams?: Map<string, MediaStream>;
  onToggleAudio?: (muted: boolean) => void;
  onToggleVideo?: (videoOff: boolean) => void;
  isScreenSharing?: boolean;
  onToggleScreenShare?: () => void;
  mediaConstraints?: {
    video: boolean;
    audio: boolean;
  };
}

interface ChatMessage {
  id: string;
  sender: string;
  avatar?: string;
  message: string;
  timestamp: Date;
  isSystem?: boolean;
}

export default function MeetingRoom({ 
  meetingTitle = "Team Meeting", 
  meetingId = "123-456-789",
  onLeaveMeeting,
  participants = [],
  localParticipant,
  localStream,
  remoteStreams = new Map(),
  onToggleAudio,
  onToggleVideo,
  isScreenSharing = false,
  onToggleScreenShare,
  mediaConstraints = { video: true, audio: true }
}: MeetingRoomProps) {
  const [isMuted, setIsMuted] = useState(!mediaConstraints.audio);
  const [isVideoOff, setIsVideoOff] = useState(!mediaConstraints.video);
  const [isRecording, setIsRecording] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isParticipantsOpen, setIsParticipantsOpen] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'grid' | 'speaker'>('grid');
  const [isLeaveDialogOpen, setIsLeaveDialogOpen] = useState(false); // State for leave dialog

  // Mock messages for chat (would be replaced with real data)
  const mockMessages: ChatMessage[] = [
    {
      id: '1',
      sender: 'System',
      message: 'Meeting started',
      timestamp: new Date(Date.now() - 600000),
      isSystem: true,
    },
  ];

  // Helper functions to update local state and call prop functions
  const toggleAudio = (newMutedState: boolean) => {
    setIsMuted(newMutedState);
    onToggleAudio?.(newMutedState);
  };

  const toggleVideo = (newVideoOffState: boolean) => {
    setIsVideoOff(newVideoOffState);
    onToggleVideo?.(newVideoOffState);
  };

  // Fallback if no local participant provided
  const currentLocalParticipant = localParticipant || {
    id: 'local',
    name: 'You',
    isHost: true,
    isMuted,
    isVideoOff,
    isSpeaking: false,
  };

  const handleLeaveMeeting = () => {
    console.log('Leaving meeting');
    onLeaveMeeting?.();
  };

  const handleSendMessage = (message: string) => {
    console.log('Sending message:', message);
    // In real implementation, this would send the message via WebSocket
  };

  const handleToggleRecording = async () => {
    if (!meetingId) return;

    try {
      if (isRecording) {
        // Stop recording
        const response = await fetch(`/api/meetings/${meetingId}/recording/stop`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) {
          const error = await response.json();
          console.error('Failed to stop recording:', error.message);
          return;
        }

        setIsRecording(false);
        console.log('Recording stopped');
      } else {
        // Start recording
        const response = await fetch(`/api/meetings/${meetingId}/recording/start`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) {
          const error = await response.json();
          console.error('Failed to start recording:', error.message);
          return;
        }

        setIsRecording(true);
        console.log('Recording started');
      }
    } catch (error) {
      console.error('Error toggling recording:', error);
    }
  };

  return (
    <div className="h-screen bg-background flex flex-col" data-testid="meeting-room">
      {/* Top Bar */}
      <div className="flex items-center justify-between p-4 border-b border-border bg-card">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-semibold text-card-foreground">{meetingTitle}</h1>
          <Badge variant="secondary" className="font-mono text-xs">
            ID: {meetingId}
          </Badge>
          {isRecording && (
            <Badge variant="outline" className="text-xs">
              <div className="w-2 h-2 rounded-full bg-chart-3 mr-2 animate-pulse" />
              Recording
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={layoutMode === 'grid' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setLayoutMode('grid')}
            data-testid="button-grid-layout"
          >
            <LayoutGrid className="w-4 h-4 mr-2" />
            Grid
          </Button>

          <Button
            variant={layoutMode === 'speaker' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setLayoutMode('speaker')}
            data-testid="button-speaker-layout"
          >
            <User className="w-4 h-4 mr-2" />
            Speaker
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsParticipantsOpen(!isParticipantsOpen)}
            data-testid="button-toggle-participants-panel"
          >
            <Users className="w-4 h-4 mr-2" />
            {participants.length + 1}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsChatOpen(!isChatOpen)}
            data-testid="button-toggle-chat-panel"
          >
            <MessageSquare className="w-4 h-4 mr-2" />
            Chat
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={handleLeaveMeeting}
            data-testid="button-leave-meeting-top"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Video Area */}
        <div className="flex-1 p-4 pb-24">
          <VideoGrid
            participants={participants}
            localParticipant={currentLocalParticipant}
            layout={layoutMode}
            localStream={localStream}
            remoteStreams={remoteStreams}
          />
        </div>

        {/* Chat Panel */}
        {isChatOpen && (
          <ChatPanel
            isOpen={isChatOpen}
            messages={mockMessages}
            onClose={() => setIsChatOpen(false)}
            onSendMessage={handleSendMessage}
          />
        )}

        {/* Participants Panel */}
        {isParticipantsOpen && (
          <div className="w-80 bg-card border-l border-card-border p-4" data-testid="participants-panel">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-card-foreground">
                Participants ({participants.length + 1})
              </h3>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setIsParticipantsOpen(false)}
                data-testid="button-close-participants"
                className="w-8 h-8"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="space-y-2">
              {/* Local participant */}
              <div className="flex items-center gap-3 p-2 rounded-lg bg-accent/50">
                <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-medium">
                  {(localParticipant?.name || '').split(/\s+/).map(n => n[0]).join('').slice(0, 2) || 'Y'}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">{localParticipant?.name || 'You'}</p>
                  <p className="text-xs text-muted-foreground">Host</p>
                </div>
                {localParticipant?.isMuted && (
                  <Badge variant="destructive" className="text-xs">Muted</Badge>
                )}
              </div>

              {/* Other participants */}
              {participants.map((participant) => (
                <div key={participant.id} className="flex items-center gap-3 p-2 rounded-lg hover-elevate">
                  <div className="w-8 h-8 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center text-sm font-medium">
                    {(participant.name || '').split(/\s+/).map(n => n[0]).join('').slice(0, 2) || 'U'}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium">{participant.name}</p>
                    {participant.isSpeaking && (
                      <p className="text-xs text-chart-3">Speaking...</p>
                    )}
                  </div>
                  {participant.isMuted && (
                    <Badge variant="secondary" className="text-xs">Muted</Badge>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Control Bar */}
      <ControlBar
        isMuted={isMuted}
        isVideoOff={isVideoOff}
        isScreenSharing={isScreenSharing}
        isRecording={isRecording}
        participantCount={participants.length + 1}
        onToggleMute={handleToggleAudio}
        onToggleVideo={handleToggleVideo}
        onToggleScreenShare={onToggleScreenShare}
        onToggleRecording={handleToggleRecording}
        onToggleChat={() => setIsChatOpen(!isChatOpen)}
        onToggleParticipants={() => setIsParticipantsOpen(!isParticipantsOpen)}
        onLeaveCall={() => setIsLeaveDialogOpen(true)}
        onRaiseHand={() => console.log('Hand raised')}
      />
    </div>
  );
}