import { useState, useEffect } from 'react';
import { useParams, useLocation } from 'wouter';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { 
  Form, 
  FormControl, 
  FormDescription, 
  FormField, 
  FormItem, 
  FormLabel, 
  FormMessage 
} from '@/components/ui/form';
import { 
  Calendar, 
  Clock, 
  Video, 
  UserPlus, 
  CheckCircle2, 
  XCircle, 
  AlertCircle,
  ArrowRight
} from 'lucide-react';

// Form schema for joining via invitation
const joinInvitationSchema = z.object({
  displayName: z.string().min(1, 'Display name is required').max(50, 'Display name must be less than 50 characters'),
});

type JoinInvitationFormData = z.infer<typeof joinInvitationSchema>;

export default function JoinInvitation() {
  const { token } = useParams<{ token: string }>();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [hasJoined, setHasJoined] = useState(false);

  // Form for accepting invitation
  const form = useForm<JoinInvitationFormData>({
    resolver: zodResolver(joinInvitationSchema),
    defaultValues: {
      displayName: '',
    },
  });

  // Fetch invitation details
  const { data: invitationData, isLoading, error } = useQuery({
    queryKey: ['/api/invitations', token, 'join'],
    queryFn: async () => {
      const response = await fetch(`/api/invitations/${token}/join`);
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: !!token,
    retry: false,
  });

  // Accept invitation mutation
  const acceptInvitationMutation = useMutation({
    mutationFn: async (data: JoinInvitationFormData) => {
      const response = await fetch(`/api/invitations/${token}/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
      }
      
      return response.json();
    },
    onSuccess: (data) => {
      setHasJoined(true);
      toast({
        title: "Invitation Accepted",
        description: "You have successfully joined the meeting!",
      });
      
      // Redirect to meeting room after a short delay
      setTimeout(() => {
        navigate(`/meeting/${data.meetingId}?participant=${data.participant.id}`);
      }, 2000);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: `Failed to join meeting: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: JoinInvitationFormData) => {
    acceptInvitationMutation.mutate(data);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'scheduled': return 'bg-blue-500';
      case 'live': return 'bg-green-500';
      case 'ended': return 'bg-gray-500';
      default: return 'bg-gray-500';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'scheduled': return 'Scheduled';
      case 'live': return 'Live Now';
      case 'ended': return 'Ended';
      default: return status;
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6">
            <div className="text-center">
              <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
              <p className="text-muted-foreground">Loading invitation details...</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <XCircle className="w-16 h-16 text-destructive mx-auto mb-4" />
            <CardTitle className="text-destructive">Invalid Invitation</CardTitle>
          </CardHeader>
          <CardContent className="text-center space-y-4">
            <p className="text-muted-foreground">
              {(error as Error).message || "This invitation link is invalid or has expired."}
            </p>
            <Button onClick={() => navigate('/')} data-testid="button-home">
              Go to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Success state (after joining)
  if (hasJoined) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-4" />
            <CardTitle className="text-green-600">Welcome to the Meeting!</CardTitle>
          </CardHeader>
          <CardContent className="text-center space-y-4">
            <p className="text-muted-foreground">
              You've successfully joined <strong>{invitationData?.meeting?.title}</strong>
            </p>
            <p className="text-sm text-muted-foreground">
              Redirecting to meeting room...
            </p>
            <div className="w-6 h-6 border-2 border-green-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { invitation, meeting } = invitationData || {};

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <UserPlus className="w-8 h-8 text-primary" />
          </div>
          <CardTitle>You're Invited to Join</CardTitle>
          <p className="text-muted-foreground">
            {invitation?.inviteeName} has invited you to join a video meeting
          </p>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Meeting Details */}
          <div className="bg-muted/50 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-lg" data-testid="meeting-title">
                {meeting?.title}
              </h3>
              <Badge 
                variant="outline" 
                className={`${getStatusColor(meeting?.status || 'scheduled')} text-white`}
                data-testid="meeting-status"
              >
                {getStatusText(meeting?.status || 'scheduled')}
              </Badge>
            </div>

            {meeting?.scheduledAt && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Calendar className="w-4 h-4" />
                <span data-testid="meeting-date">{formatDate(meeting.scheduledAt)}</span>
              </div>
            )}

            {invitation?.message && (
              <div className="bg-background rounded-md p-3 border-l-4 border-primary">
                <p className="text-sm" data-testid="invitation-message">
                  <strong>Personal Message:</strong> "{invitation.message}"
                </p>
              </div>
            )}
          </div>

          {/* Join Form */}
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="displayName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Your Display Name</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="Enter your name as it will appear in the meeting" 
                        data-testid="input-display-name"
                        {...field} 
                      />
                    </FormControl>
                    <FormDescription>
                      This is how other participants will see you in the meeting
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex gap-3 pt-2">
                <Button 
                  type="submit" 
                  className="flex-1" 
                  disabled={acceptInvitationMutation.isPending}
                  data-testid="button-join-meeting"
                >
                  {acceptInvitationMutation.isPending ? (
                    <>Joining...</>
                  ) : (
                    <>
                      <Video className="w-4 h-4 mr-2" />
                      Join Meeting
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  )}
                </Button>
              </div>
            </form>
          </Form>

          {/* Additional Info */}
          <div className="text-center text-xs text-muted-foreground space-y-1">
            <p>By joining, you agree to the meeting terms and conditions.</p>
            {invitation?.expiresAt && (
              <p className="flex items-center justify-center gap-1">
                <Clock className="w-3 h-3" />
                Invitation expires {formatDate(invitation.expiresAt)}
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}