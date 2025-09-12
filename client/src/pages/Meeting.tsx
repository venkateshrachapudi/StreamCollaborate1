import { useLocation, useParams } from 'wouter';
import MeetingRoom from '@/components/MeetingRoom';

export default function Meeting() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();

  const handleLeaveMeeting = () => {
    setLocation('/');
  };

  return (
    <MeetingRoom
      meetingTitle="Team Meeting"
      meetingId={id || 'unknown'}
      onLeaveMeeting={handleLeaveMeeting}
    />
  );
}