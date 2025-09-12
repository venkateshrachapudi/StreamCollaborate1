import VideoGrid from '../VideoGrid';

export default function VideoGridExample() {
  const localParticipant = {
    id: 'local',
    name: 'You',
    isHost: true,
    isMuted: false,
    isVideoOff: false,
    isSpeaking: false,
  };

  const participants = [
    {
      id: '1',
      name: 'Alice Johnson',
      avatar: '/api/placeholder/100/100',
      isHost: false,
      isMuted: false,
      isVideoOff: false,
      isSpeaking: true,
    },
    {
      id: '2', 
      name: 'Bob Smith',
      isHost: false,
      isMuted: true,
      isVideoOff: false,
      isSpeaking: false,
    },
    {
      id: '3',
      name: 'Carol Davis',
      isHost: false,
      isMuted: false,
      isVideoOff: true,
      isSpeaking: false,
    },
    {
      id: '4',
      name: 'David Wilson',
      isHost: false,
      isMuted: false,
      isVideoOff: false,
      isSpeaking: false,
    },
  ];

  return (
    <div className="h-96 p-4 bg-background">
      <VideoGrid 
        participants={participants} 
        localParticipant={localParticipant}
        layout="grid"
      />
    </div>
  );
}