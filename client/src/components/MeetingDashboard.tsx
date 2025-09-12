import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
  Plus, 
  Calendar, 
  Clock, 
  Users, 
  Video, 
  Search,
  Settings,
  History,
  Star,
  MoreVertical
} from 'lucide-react';

interface Meeting {
  id: string;
  title: string;
  scheduledTime?: Date;
  duration?: number;
  participantCount: number;
  status: 'upcoming' | 'live' | 'ended';
  isRecurring?: boolean;
  host: string;
  participants?: string[];
}

interface MeetingDashboardProps {
  onCreateMeeting?: () => void;
  onJoinMeeting?: (meetingId: string) => void;
}

export default function MeetingDashboard({ onCreateMeeting, onJoinMeeting }: MeetingDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'upcoming' | 'recent' | 'starred'>('upcoming');

  // todo: remove mock functionality
  const mockMeetings: Meeting[] = [
    {
      id: '1',
      title: 'Weekly Team Standup',
      scheduledTime: new Date(Date.now() + 3600000), // 1 hour from now
      participantCount: 8,
      status: 'upcoming',
      isRecurring: true,
      host: 'Alice Johnson',
      participants: ['Bob Smith', 'Carol Davis', 'David Wilson'],
    },
    {
      id: '2',
      title: 'Product Review Session',
      scheduledTime: new Date(Date.now() + 7200000), // 2 hours from now
      participantCount: 5,
      status: 'upcoming',
      host: 'Bob Smith',
    },
    {
      id: '3',
      title: 'Client Presentation',
      duration: 45,
      participantCount: 12,
      status: 'ended',
      host: 'Carol Davis',
    },
    {
      id: '4',
      title: 'Quick Sync',
      participantCount: 3,
      status: 'live',
      host: 'You',
    },
  ];

  const handleCreateMeeting = () => {
    console.log('Creating new meeting');
    onCreateMeeting?.();
  };

  const handleJoinMeeting = (meetingId: string) => {
    console.log('Joining meeting:', meetingId);
    onJoinMeeting?.(meetingId);
  };

  const filteredMeetings = mockMeetings.filter(meeting => {
    const matchesSearch = meeting.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         meeting.host.toLowerCase().includes(searchQuery.toLowerCase());
    
    if (activeTab === 'upcoming') return meeting.status === 'upcoming' && matchesSearch;
    if (activeTab === 'recent') return meeting.status === 'ended' && matchesSearch;
    if (activeTab === 'starred') return meeting.isRecurring && matchesSearch;
    
    return matchesSearch;
  });

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (date: Date) => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === tomorrow.toDateString()) return 'Tomorrow';
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <div className="min-h-screen bg-background p-6" data-testid="meeting-dashboard">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-foreground mb-2">StreamConnect</h1>
            <p className="text-muted-foreground">Your video conferencing platform</p>
          </div>
          <div className="flex items-center gap-4">
            <Button variant="outline" size="default" data-testid="button-settings">
              <Settings className="w-4 h-4 mr-2" />
              Settings
            </Button>
            <Button onClick={handleCreateMeeting} data-testid="button-create-meeting">
              <Plus className="w-4 h-4 mr-2" />
              New Meeting
            </Button>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <Card className="hover-elevate cursor-pointer" onClick={handleCreateMeeting}>
            <CardContent className="p-6 text-center">
              <Video className="w-8 h-8 mx-auto mb-3 text-primary" />
              <h3 className="font-semibold mb-1">Start Instant Meeting</h3>
              <p className="text-sm text-muted-foreground">Begin a meeting right now</p>
            </CardContent>
          </Card>

          <Card className="hover-elevate cursor-pointer">
            <CardContent className="p-6 text-center">
              <Calendar className="w-8 h-8 mx-auto mb-3 text-primary" />
              <h3 className="font-semibold mb-1">Schedule Meeting</h3>
              <p className="text-sm text-muted-foreground">Plan a meeting for later</p>
            </CardContent>
          </Card>

          <Card className="hover-elevate cursor-pointer">
            <CardContent className="p-6 text-center">
              <Users className="w-8 h-8 mx-auto mb-3 text-primary" />
              <h3 className="font-semibold mb-1">Join Meeting</h3>
              <p className="text-sm text-muted-foreground">Enter a meeting ID</p>
            </CardContent>
          </Card>
        </div>

        {/* Search and Tabs */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <Button
              variant={activeTab === 'upcoming' ? 'default' : 'ghost'}
              onClick={() => setActiveTab('upcoming')}
              data-testid="tab-upcoming"
            >
              Upcoming
            </Button>
            <Button
              variant={activeTab === 'recent' ? 'default' : 'ghost'}
              onClick={() => setActiveTab('recent')}
              data-testid="tab-recent"
            >
              Recent
            </Button>
            <Button
              variant={activeTab === 'starred' ? 'default' : 'ghost'}
              onClick={() => setActiveTab('starred')}
              data-testid="tab-starred"
            >
              <Star className="w-4 h-4 mr-1" />
              Starred
            </Button>
          </div>

          <div className="relative w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search meetings..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
              data-testid="input-search-meetings"
            />
          </div>
        </div>

        {/* Meetings List */}
        <div className="grid gap-4">
          {filteredMeetings.map((meeting) => (
            <Card key={meeting.id} className="hover-elevate">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="font-semibold text-lg">{meeting.title}</h3>
                      {meeting.status === 'live' && (
                        <Badge variant="destructive" className="animate-pulse">
                          Live
                        </Badge>
                      )}
                      {meeting.isRecurring && (
                        <Badge variant="secondary">
                          Recurring
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-6 text-sm text-muted-foreground mb-3">
                      <div className="flex items-center gap-1">
                        <Users className="w-4 h-4" />
                        {meeting.participantCount} participants
                      </div>
                      {meeting.scheduledTime && (
                        <div className="flex items-center gap-1">
                          <Calendar className="w-4 h-4" />
                          {formatDate(meeting.scheduledTime)} at {formatTime(meeting.scheduledTime)}
                        </div>
                      )}
                      {meeting.duration && (
                        <div className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          {meeting.duration}m
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">Host: {meeting.host}</span>
                      {meeting.participants && meeting.participants.length > 0 && (
                        <div className="flex -space-x-1">
                          {meeting.participants.slice(0, 3).map((participant, index) => (
                            <Avatar key={index} className="w-6 h-6 border border-background">
                              <AvatarFallback className="text-xs">
                                {participant.split(' ').map(n => n[0]).join('')}
                              </AvatarFallback>
                            </Avatar>
                          ))}
                          {meeting.participants.length > 3 && (
                            <div className="w-6 h-6 rounded-full bg-muted border border-background flex items-center justify-center">
                              <span className="text-xs text-muted-foreground">+{meeting.participants.length - 3}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {meeting.status === 'live' && (
                      <Button
                        onClick={() => handleJoinMeeting(meeting.id)}
                        data-testid={`button-join-${meeting.id}`}
                      >
                        Join Now
                      </Button>
                    )}
                    {meeting.status === 'upcoming' && (
                      <Button
                        variant="outline"
                        onClick={() => handleJoinMeeting(meeting.id)}
                        data-testid={`button-join-${meeting.id}`}
                      >
                        Join
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" data-testid={`button-more-${meeting.id}`}>
                      <MoreVertical className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

          {filteredMeetings.length === 0 && (
            <Card>
              <CardContent className="p-12 text-center">
                <Calendar className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="font-semibold mb-2">No meetings found</h3>
                <p className="text-muted-foreground mb-4">
                  {activeTab === 'upcoming' ? 'You have no upcoming meetings' :
                   activeTab === 'recent' ? 'No recent meetings to show' :
                   'No starred meetings yet'}
                </p>
                <Button onClick={handleCreateMeeting}>
                  Create Your First Meeting
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}