import { useState } from 'react';
import ControlBar from '../ControlBar';

export default function ControlBarExample() {
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  return (
    <div className="relative h-32 bg-background">
      <ControlBar
        isMuted={isMuted}
        isVideoOff={isVideoOff}
        isScreenSharing={isScreenSharing}
        isRecording={true}
        participantCount={5}
        onToggleMute={() => setIsMuted(!isMuted)}
        onToggleVideo={() => setIsVideoOff(!isVideoOff)}
        onToggleScreenShare={() => setIsScreenSharing(!isScreenSharing)}
        onToggleChat={() => console.log('Chat toggled')}
        onToggleParticipants={() => console.log('Participants toggled')}
        onLeaveCall={() => console.log('Leave call')}
        onRaiseHand={() => console.log('Hand raised')}
      />
    </div>
  );
}