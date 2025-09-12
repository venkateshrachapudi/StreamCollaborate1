import MeetingRoom from '../MeetingRoom';

export default function MeetingRoomExample() {
  return (
    <MeetingRoom
      meetingTitle="Weekly Team Standup"
      meetingId="123-456-789"
      onLeaveMeeting={() => console.log('Leave meeting clicked')}
    />
  );
}