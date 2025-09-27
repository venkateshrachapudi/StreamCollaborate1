import { useState, useRef, useEffect } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Mic, MicOff, Video, VideoOff, Volume2, VolumeX, MoreVertical, Monitor } from 'lucide-react';

interface Participant {
  id: string;
  name: string;
  avatar?: string;
  isHost?: boolean;
  isMuted?: boolean;
  isVideoOff?: boolean;
  isSpeaking?: boolean;
  isScreenSharing?: boolean;
  stream?: MediaStream;
}

interface VideoGridProps {
  participants: Participant[];
  localParticipant: Participant;
  layout?: 'grid' | 'speaker' | 'sidebar';
  localStream?: MediaStream;
  remoteStreams?: Map<string, MediaStream>;
}

export default function VideoGrid({ 
  participants, 
  localParticipant, 
  layout = 'grid',
  localStream,
  remoteStreams 
}: VideoGridProps) {
  const [pinnedParticipant, setPinnedParticipant] = useState<string | null>(null);

  const allParticipants = [localParticipant, ...participants];
  const speakerView = layout === 'speaker';
  const mainParticipant = speakerView ? (pinnedParticipant ? allParticipants.find(p => p.id === pinnedParticipant) : allParticipants.find(p => p.isSpeaking)) || localParticipant : null;
  const gridParticipants = speakerView ? allParticipants.filter(p => p.id !== mainParticipant?.id) : allParticipants;

  const getGridCols = (count: number) => {
    if (count <= 1) return 'grid-cols-1';
    if (count <= 2) return 'grid-cols-2';
    if (count <= 4) return 'grid-cols-2';
    if (count <= 6) return 'grid-cols-3';
    return 'grid-cols-4';
  };

  const ParticipantVideo = ({ participant, isMain = false }: { participant: Participant; isMain?: boolean }) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const isLocal = participant.id === localParticipant.id;
    const stream = isLocal ? localStream : remoteStreams?.get(participant.id);

    useEffect(() => {
      const handleVideoStream = async () => {
        if (videoRef.current && stream) {
          videoRef.current.srcObject = stream;
          videoRef.current.muted = isLocal; // Mute local video to prevent feedback
          videoRef.current.playsInline = true;

          // Handle autoplay with proper error handling for browser policies
          try {
            await videoRef.current.play();
          } catch (playError) {
            console.warn(`Video autoplay failed for ${participant.name}:`, playError);
            // The video element will show controls allowing user to manually play
            // This is acceptable fallback behavior for browser autoplay restrictions
            // Set up user interaction listeners to retry play
            const retryPlay = async () => {
              try {
                if (videoRef.current) {
                  await videoRef.current.play();
                  document.removeEventListener('click', retryPlay);
                  document.removeEventListener('touchstart', retryPlay);
                }
              } catch (e) {
                console.warn(`Retry video play failed for ${participant.name}`);
              }
            };
            document.addEventListener('click', retryPlay, { once: true });
            document.addEventListener('touchstart', retryPlay, { once: true });
          }
        } else if (videoRef.current && !stream) {
          // Clear the srcObject if the stream is removed
          videoRef.current.srcObject = null;
        }
      };

      handleVideoStream();

      // Cleanup on component unmount or stream change
      return () => {
        if (videoRef.current && videoRef.current.srcObject) {
          videoRef.current.srcObject = null;
        }
      };
    }, [stream, participant.name, isLocal]);

    return (
    <div 
      className={`relative rounded-lg overflow-hidden bg-card border border-card-border group hover-elevate ${
        isMain ? 'aspect-video' : 'aspect-video'
      } ${participant.isSpeaking ? 'ring-2 ring-primary' : ''}`}
      data-testid={`video-participant-${participant.id}`}
    >
      {/* Video stream or avatar fallback */}
      <div className="absolute inset-0">
        {participant.isVideoOff || !stream ? (
          <div className="flex items-center justify-center h-full bg-gradient-to-br from-muted to-muted-foreground/20">
            <Avatar className="w-16 h-16">
              <AvatarImage src={participant.avatar} />
              <AvatarFallback className="text-2xl bg-primary text-primary-foreground">
                {participant.name.split(' ').map(n => n[0]).join('')}
              </AvatarFallback>
            </Avatar>
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={isLocal} // Mute local video to prevent feedback
            className="w-full h-full object-cover"
            data-testid={`video-stream-${participant.id}`}
          />
        )}
      </div>

      {/* Participant info overlay */}
      <div className="absolute bottom-2 left-2 flex items-center gap-2">
        <Badge variant="secondary" className="text-xs px-2 py-1 bg-black/50 text-white border-0">
          {participant.name}
          {participant.isHost && ' (Host)'}
        </Badge>
      </div>

      {/* Audio/Video status */}
      <div className="absolute bottom-2 right-2 flex items-center gap-1">
        {participant.isMuted && (
          <div className="w-6 h-6 rounded-full bg-destructive/90 flex items-center justify-center">
            <MicOff className="w-3 h-3 text-destructive-foreground" />
          </div>
        )}
        {participant.isVideoOff && (
          <div className="w-6 h-6 rounded-full bg-muted/90 flex items-center justify-center">
            <VideoOff className="w-3 h-3 text-muted-foreground" />
          </div>
        )}
        {participant.isScreenSharing && (
          <div className="w-6 h-6 rounded-full bg-blue-500/90 flex items-center justify-center">
            <Monitor className="w-3 h-3 text-white" />
          </div>
        )}
      </div>

      {/* Options menu */}
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button 
          size="icon" 
          variant="ghost" 
          className="w-6 h-6 bg-black/50 hover:bg-black/70 text-white"
          onClick={() => setPinnedParticipant(participant.id === pinnedParticipant ? null : participant.id)}
          data-testid={`button-pin-${participant.id}`}
        >
          <MoreVertical className="w-3 h-3" />
        </Button>
      </div>
    </div>
    );
  };

  if (speakerView && mainParticipant) {
    return (
      <div className="flex gap-4 h-full" data-testid="video-grid-speaker">
        {/* Main speaker */}
        <div className="flex-1">
          <ParticipantVideo participant={mainParticipant} isMain />
        </div>

        {/* Sidebar thumbnails */}
        {gridParticipants.length > 0 && (
          <div className="w-48 flex flex-col gap-2 overflow-y-auto">
            {gridParticipants.map((participant) => (
              <div key={participant.id} className="cursor-pointer" onClick={() => setPinnedParticipant(participant.id)}>
                <ParticipantVideo participant={participant} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div 
      className={`grid gap-4 h-full auto-rows-fr ${getGridCols(allParticipants.length)}`}
      data-testid="video-grid-layout"
    >
      {allParticipants.map((participant) => (
        <ParticipantVideo key={participant.id} participant={participant} />
      ))}
    </div>
  );
}