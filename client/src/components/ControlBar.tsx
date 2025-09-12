import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Mic, 
  MicOff, 
  Video, 
  VideoOff, 
  Phone, 
  PhoneOff, 
  Monitor, 
  Settings, 
  MessageSquare,
  Users,
  MoreHorizontal,
  Hand,
  Volume2,
  Circle,
  Square
} from 'lucide-react';

interface ControlBarProps {
  isMuted?: boolean;
  isVideoOff?: boolean;
  isScreenSharing?: boolean;
  isRecording?: boolean;
  participantCount?: number;
  onToggleMute?: () => void;
  onToggleVideo?: () => void;
  onToggleScreenShare?: () => void;
  onToggleChat?: () => void;
  onToggleParticipants?: () => void;
  onLeaveCall?: () => void;
  onRaiseHand?: () => void;
  onToggleRecording?: () => void;
}

export default function ControlBar({
  isMuted = false,
  isVideoOff = false,
  isScreenSharing = false,
  isRecording = false,
  participantCount = 1,
  onToggleMute,
  onToggleVideo,
  onToggleScreenShare,
  onToggleChat,
  onToggleParticipants,
  onLeaveCall,
  onRaiseHand,
  onToggleRecording
}: ControlBarProps) {
  const [isHandRaised, setIsHandRaised] = useState(false);

  const handleMuteToggle = () => {
    console.log('Mute toggled:', !isMuted);
    onToggleMute?.();
  };

  const handleVideoToggle = () => {
    console.log('Video toggled:', !isVideoOff);
    onToggleVideo?.();
  };

  const handleScreenShare = () => {
    console.log('Screen share toggled:', !isScreenSharing);
    onToggleScreenShare?.();
  };

  const handleRaiseHand = () => {
    setIsHandRaised(!isHandRaised);
    console.log('Hand raised:', !isHandRaised);
    onRaiseHand?.();
  };

  const handleLeaveCall = () => {
    console.log('Leave call clicked');
    onLeaveCall?.();
  };

  const handleToggleRecording = () => {
    console.log('Recording toggled:', !isRecording);
    onToggleRecording?.();
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-md border-t border-card-border p-4" data-testid="control-bar">
      <div className="flex items-center justify-between max-w-4xl mx-auto">
        {/* Left side - Meeting info */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-chart-3 animate-pulse" />
            <Badge variant="secondary" className="text-xs">
              {isRecording ? 'Recording' : 'Live'}
            </Badge>
          </div>
          <span className="text-sm text-muted-foreground">
            {participantCount} participant{participantCount !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Center - Main controls */}
        <div className="flex items-center gap-2">
          <Button
            size="default"
            variant={isMuted ? "destructive" : "secondary"}
            onClick={handleMuteToggle}
            data-testid="button-toggle-mute"
            className="w-12 h-12"
          >
            {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </Button>

          <Button
            size="default"
            variant={isVideoOff ? "destructive" : "secondary"}
            onClick={handleVideoToggle}
            data-testid="button-toggle-video"
            className="w-12 h-12"
          >
            {isVideoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
          </Button>

          <Button
            size="default"
            variant={isScreenSharing ? "default" : "secondary"}
            onClick={handleScreenShare}
            data-testid="button-screen-share"
            className="w-12 h-12"
          >
            <Monitor className="w-5 h-5" />
          </Button>

          <Button
            size="default"
            variant={isRecording ? "destructive" : "secondary"}
            onClick={handleToggleRecording}
            data-testid="button-toggle-recording"
            className="w-12 h-12"
          >
            {isRecording ? <Square className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
          </Button>

          <Button
            size="default"
            variant={isHandRaised ? "default" : "secondary"}
            onClick={handleRaiseHand}
            data-testid="button-raise-hand"
            className="w-12 h-12"
          >
            <Hand className="w-5 h-5" />
          </Button>

          <Button
            size="default"
            variant="destructive"
            onClick={handleLeaveCall}
            data-testid="button-leave-call"
            className="w-12 h-12"
          >
            <PhoneOff className="w-5 h-5" />
          </Button>
        </div>

        {/* Right side - Secondary controls */}
        <div className="flex items-center gap-2">
          <Button
            size="default"
            variant="ghost"
            onClick={onToggleChat}
            data-testid="button-toggle-chat"
            className="w-10 h-10"
          >
            <MessageSquare className="w-4 h-4" />
          </Button>

          <Button
            size="default"
            variant="ghost"
            onClick={onToggleParticipants}
            data-testid="button-toggle-participants"
            className="w-10 h-10"
          >
            <Users className="w-4 h-4" />
          </Button>

          <Button
            size="default"
            variant="ghost"
            data-testid="button-settings"
            className="w-10 h-10"
          >
            <Settings className="w-4 h-4" />
          </Button>

          <Button
            size="default"
            variant="ghost"
            data-testid="button-more"
            className="w-10 h-10"
          >
            <MoreHorizontal className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}