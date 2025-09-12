import MeetingDashboard from '../MeetingDashboard';

export default function MeetingDashboardExample() {
  return (
    <MeetingDashboard
      onCreateMeeting={() => console.log('Create meeting clicked')}
      onJoinMeeting={(id) => console.log('Join meeting clicked:', id)}
    />
  );
}