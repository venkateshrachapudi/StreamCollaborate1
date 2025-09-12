import { useLocation } from 'wouter';
import MeetingDashboard from '@/components/MeetingDashboard';

export default function Dashboard() {
  const [, setLocation] = useLocation();

  const handleCreateMeeting = () => {
    // Generate a random meeting ID for demo purposes
    const meetingId = Math.random().toString(36).substring(2, 15);
    setLocation(`/meeting/${meetingId}`);
  };

  const handleJoinMeeting = (meetingId: string) => {
    setLocation(`/meeting/${meetingId}`);
  };

  return (
    <MeetingDashboard
      onCreateMeeting={handleCreateMeeting}
      onJoinMeeting={handleJoinMeeting}
    />
  );
}