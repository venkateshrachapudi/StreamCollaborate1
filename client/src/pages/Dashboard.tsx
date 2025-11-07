// Dashboard page for authenticated users
import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { isUnauthorizedError } from '@/lib/authUtils';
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
  MoreVertical,
  LogOut
} from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import type { User } from '@shared/schema';

interface Meeting {
  id: string;
  title: string;
  scheduledAt?: string;
  startedAt?: string;
  endedAt?: string;
  status: 'scheduled' | 'live' | 'ended';
  isRecording?: boolean;
  maxParticipants: number;
  createdAt: string;
  updatedAt: string;
}

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'upcoming' | 'recent' | 'starred'>('upcoming');
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch meetings
  const { data: meetings = [], isLoading, error: meetingsError } = useQuery<Meeting[]>({
    queryKey: ['/api/meetings'],
    retry: false,
  });

  // Handle meetings fetch error
  useEffect(() => {
    if (meetingsError) {
      if (isUnauthorizedError(meetingsError as Error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to load meetings",
        variant: "destructive",
      });
    }
  }, [meetingsError, toast]);

  // Create meeting mutation
  const createMeetingMutation = useMutation({
    mutationFn: async (meetingData: { title: string; scheduledAt?: string; maxParticipants?: number }) => {
      const response = await fetch('/api/meetings', {
        method: 'POST',
        body: JSON.stringify(meetingData),
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include', // Important for session cookies
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }
      
      return response.json();
    },
    onSuccess: (meeting) => {
      console.log('Meeting created successfully:', meeting);
      queryClient.invalidateQueries({ queryKey: ['/api/meetings'] });
      setLocation(`/meeting/${meeting.id}`);
    },
    onError: (error: Error) => {
      console.error('Failed to create meeting:', error);
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to create meeting",
        variant: "destructive",
      });
    },
  });

  const handleCreateMeeting = () => {
    console.log('Creating meeting...');
    createMeetingMutation.mutate({
      title: `Meeting - ${new Date().toLocaleDateString()}`,
      maxParticipants: 100,
    });
  };

  const handleJoinMeeting = (meetingId: string) => {
    console.log('Joining meeting:', meetingId);
    setLocation(`/meeting/${meetingId}`);
  };

  const handleLogout = () => {
    window.location.href = '/api/logout';
  };

  const filteredMeetings = meetings.filter((meeting) => {
    const matchesSearch = meeting.title.toLowerCase().includes(searchQuery.toLowerCase());
    
    if (activeTab === 'upcoming') return meeting.status === 'scheduled' && matchesSearch;
    if (activeTab === 'recent') return meeting.status === 'ended' && matchesSearch;
    if (activeTab === 'starred') return matchesSearch; // For now, show all as potential starred
    
    return matchesSearch;
  });

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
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
            <p className="text-muted-foreground">Welcome back, {(user as User)?.firstName || 'User'}</p>
          </div>
          <div className="flex items-center gap-4">
            <Avatar className="w-8 h-8">
              <AvatarImage src={(user as User)?.profileImageUrl || ''} />
              <AvatarFallback>
                {(user as User)?.firstName?.[0]}{(user as User)?.lastName?.[0]}
              </AvatarFallback>
            </Avatar>
            <ThemeToggle />
            <Button variant="outline" size="default" data-testid="button-settings">
              <Settings className="w-4 h-4 mr-2" />
              Settings
            </Button>
            <Button variant="ghost" onClick={handleLogout} data-testid="button-logout">
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
            <Button 
              onClick={handleCreateMeeting} 
              disabled={createMeetingMutation.isPending}
              data-testid="button-create-meeting"
            >
              <Plus className="w-4 h-4 mr-2" />
              {createMeetingMutation.isPending ? 'Creating...' : 'New Meeting'}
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
        {isLoading ? (
          <div className="text-center py-12">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading meetings...</p>
          </div>
        ) : (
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
                      </div>

                      <div className="flex items-center gap-6 text-sm text-muted-foreground mb-3">
                        <div className="flex items-center gap-1">
                          <Users className="w-4 h-4" />
                          {meeting.maxParticipants} max participants
                        </div>
                        {meeting.scheduledAt && (
                          <div className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            {formatDate(meeting.scheduledAt)} at {formatTime(meeting.scheduledAt)}
                          </div>
                        )}
                        <div className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          Created {formatDate(meeting.createdAt)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">Host: You</span>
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
                      {meeting.status === 'scheduled' && (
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
        )}
      </div>
    </div>
  );
}