import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import RecordingPlayer from '@/components/RecordingPlayer';
import { ObjectUploader } from '../../components/ObjectUploader';
import { 
  Play, 
  Search, 
  Calendar, 
  Clock, 
  FileVideo,
  Upload,
  Trash2,
  Download
} from 'lucide-react';
import type { Recording } from '@shared/schema';

export default function Recordings() {
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecording, setSelectedRecording] = useState<Recording | null>(null);

  // Fetch recordings for all meetings the user has access to
  const { data: recordings = [], isLoading } = useQuery({
    queryKey: ['/api/recordings'],
    enabled: isAuthenticated,
  }) as { data: Recording[], isLoading: boolean };

  // Filter recordings based on search
  const filteredRecordings = recordings.filter((recording: Recording) =>
    recording.fileName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    recording.filePath?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const deleteRecordingMutation = useMutation({
    mutationFn: async (recordingId: string) => {
      const response = await fetch(`/api/recordings/${recordingId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/recordings'] });
      toast({
        title: "Success",
        description: "Recording deleted successfully",
      });
      if (selectedRecording) {
        setSelectedRecording(null);
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: `Failed to delete recording: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const handleDeleteRecording = (recording: Recording) => {
    if (confirm(`Are you sure you want to delete "${recording.fileName}"? This action cannot be undone.`)) {
      deleteRecordingMutation.mutate(recording.id);
    }
  };

  const handleDownloadRecording = (recording: Recording) => {
    // Generate download URL for the recording
    const downloadUrl = `/objects/recordings/${recording.id}`;
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `${recording.fileName || 'recording'}.webm`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getRecordingVideoUrl = (recording: Recording) => {
    if (recording.fileUrl) {
      return `/objects/recordings/${recording.id}`;
    }
    return undefined;
  };

  const formatDuration = (seconds: number | null) => {
    if (!seconds) return 'Unknown';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="w-96">
          <CardContent className="pt-6">
            <div className="text-center">
              <FileVideo className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-medium mb-2">Authentication Required</h3>
              <p className="text-muted-foreground mb-4">
                Please sign in to view your recordings.
              </p>
              <Button onClick={() => window.location.href = '/api/login'}>
                Sign In
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold">My Recordings</h1>
            <p className="text-muted-foreground">
              View and manage your meeting recordings
            </p>
          </div>
          {user && (
            <ObjectUploader
              maxNumberOfFiles={1}
              maxFileSize={500 * 1024 * 1024} // 500MB for video files
              onGetUploadParameters={async (file) => {
                // Create a new recording entry first
                const createResponse = await fetch('/api/recordings', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  credentials: 'include',
                  body: JSON.stringify({
                    fileName: file.name,
                    duration: null,
                  }),
                });
                
                if (!createResponse.ok) {
                  throw new Error('Failed to create recording entry');
                }
                
                const recording = await createResponse.json();
                
                // Get upload URL for the new recording
                const uploadResponse = await fetch(`/api/recordings/${recording.id}/upload-url`, {
                  credentials: 'include',
                });
                const uploadData = await uploadResponse.json();
                return {
                  method: 'PUT' as const,
                  url: uploadData.uploadURL,
                  meta: { recordingId: recording.id }, // Pass recording ID to onComplete
                };
              }}
              onComplete={async (result) => {
                try {
                  // Set ACL policy for the uploaded recording
                  const recordingId = result.meta?.recordingId;
                  if (recordingId) {
                    const aclResponse = await fetch(`/api/recordings/${recordingId}/set-acl`, {
                      method: 'POST',
                      credentials: 'include',
                    });
                    
                    if (!aclResponse.ok) {
                      console.error('Failed to set ACL policy for recording');
                    }
                  }
                  
                  queryClient.invalidateQueries({ queryKey: ['/api/recordings'] });
                  toast({
                    title: "Success",
                    description: "Recording uploaded successfully with proper access controls",
                  });
                } catch (error) {
                  console.error('Error in upload completion:', error);
                  queryClient.invalidateQueries({ queryKey: ['/api/recordings'] });
                  toast({
                    title: "Upload Complete",
                    description: "Recording uploaded, but there may have been issues setting access controls",
                    variant: "destructive",
                  });
                }
              }}
              buttonClassName="inline-flex"
              data-testid="button-upload-recording"
            >
              <Upload className="w-4 h-4 mr-2" />
              Upload Recording
            </ObjectUploader>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recordings List */}
          <div className="lg:col-span-1">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileVideo className="w-5 h-5" />
                  Recordings ({filteredRecordings.length})
                </CardTitle>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                  <Input
                    placeholder="Search recordings..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                    data-testid="input-search-recordings"
                  />
                </div>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[600px]">
                  {isLoading ? (
                    <div className="space-y-3">
                      {[...Array(3)].map((_, i) => (
                        <div key={i} className="h-20 bg-muted rounded-lg animate-pulse" />
                      ))}
                    </div>
                  ) : filteredRecordings.length === 0 ? (
                    <div className="text-center py-8">
                      <FileVideo className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                      <p className="text-muted-foreground mb-4">
                        {searchQuery ? 'No recordings found' : 'No recordings yet'}
                      </p>
                      {!searchQuery && user && (
                        <div className="space-y-4">
                          <p className="text-sm text-muted-foreground">
                            Upload your first recording to get started
                          </p>
                          <ObjectUploader
                            maxNumberOfFiles={1}
                            maxFileSize={500 * 1024 * 1024} // 500MB for video files
                            onGetUploadParameters={async (file) => {
                              // Create a new recording entry first
                              const createResponse = await fetch('/api/recordings', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                credentials: 'include',
                                body: JSON.stringify({
                                  fileName: file.name,
                                  duration: null,
                                }),
                              });
                              
                              if (!createResponse.ok) {
                                throw new Error('Failed to create recording entry');
                              }
                              
                              const recording = await createResponse.json();
                              
                              // Get upload URL for the new recording
                              const uploadResponse = await fetch(`/api/recordings/${recording.id}/upload-url`, {
                                credentials: 'include',
                              });
                              const uploadData = await uploadResponse.json();
                              return {
                                method: 'PUT' as const,
                                url: uploadData.uploadURL,
                              };
                            }}
                            onComplete={(result) => {
                              queryClient.invalidateQueries({ queryKey: ['/api/recordings'] });
                              toast({
                                title: "Success",
                                description: "Recording uploaded successfully",
                              });
                            }}
                            buttonClassName="inline-flex"
                            data-testid="button-upload-first-recording"
                          >
                            <Upload className="w-4 h-4 mr-2" />
                            Upload Recording
                          </ObjectUploader>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredRecordings.map((recording: Recording) => (
                        <Card
                          key={recording.id}
                          className={`cursor-pointer transition-colors hover-elevate ${
                            selectedRecording?.id === recording.id ? 'ring-2 ring-primary' : ''
                          }`}
                          onClick={() => setSelectedRecording(recording)}
                          data-testid={`recording-card-${recording.id}`}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                              <div className="flex-1 min-w-0">
                                <h4 className="font-medium truncate">{recording.fileName}</h4>
                                <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                                  <Calendar className="w-3 h-3" />
                                  {recording.createdAt 
                                    ? new Date(recording.createdAt).toLocaleDateString()
                                    : 'Unknown date'
                                  }
                                </div>
                                <div className="flex items-center gap-2 mt-1">
                                  <Badge variant="secondary" className="text-xs">
                                    <Clock className="w-3 h-3 mr-1" />
                                    {formatDuration(recording.duration)}
                                  </Badge>
                                  {recording.fileUrl && (
                                    <Badge variant="outline" className="text-xs">
                                      Available
                                    </Badge>
                                  )}
                                </div>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedRecording(recording);
                                }}
                                data-testid={`button-play-${recording.id}`}
                              >
                                <Play className="w-4 h-4" />
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </div>

          {/* Recording Player */}
          <div className="lg:col-span-2">
            {selectedRecording ? (
              <div className="space-y-4">
                <RecordingPlayer
                  recording={selectedRecording}
                  videoUrl={getRecordingVideoUrl(selectedRecording)}
                  onDownload={() => handleDownloadRecording(selectedRecording)}
                />
                
                {/* Recording Actions */}
                <Card>
                  <CardHeader>
                    <CardTitle>Recording Actions</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        onClick={() => handleDownloadRecording(selectedRecording)}
                        data-testid="button-download-selected"
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Download
                      </Button>
                      
                      {user && typeof user === 'object' && 'id' in user && selectedRecording.createdBy === (user as any).id && (
                        <>
                          {!selectedRecording.fileUrl && (
                            <ObjectUploader
                              maxNumberOfFiles={1}
                              maxFileSize={500 * 1024 * 1024} // 500MB for video files
                              onGetUploadParameters={async () => {
                                const response = await fetch(`/api/recordings/${selectedRecording.id}/upload-url`, {
                                  credentials: 'include',
                                });
                                const data = await response.json();
                                return {
                                  method: 'PUT' as const,
                                  url: data.uploadURL,
                                };
                              }}
                              onComplete={() => {
                                queryClient.invalidateQueries({ queryKey: ['/api/recordings'] });
                                toast({
                                  title: "Success",
                                  description: "Recording uploaded successfully",
                                });
                              }}
                              buttonClassName="inline-flex"
                            >
                              <Upload className="w-4 h-4 mr-2" />
                              Upload Video
                            </ObjectUploader>
                          )}
                          
                          <Button
                            variant="destructive"
                            onClick={() => handleDeleteRecording(selectedRecording)}
                            disabled={deleteRecordingMutation.isPending}
                            data-testid="button-delete-selected"
                          >
                            <Trash2 className="w-4 h-4 mr-2" />
                            Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card className="h-[600px]">
                <CardContent className="h-full flex items-center justify-center">
                  <div className="text-center">
                    <FileVideo className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
                    <h3 className="text-lg font-medium mb-2">Select a Recording</h3>
                    <p className="text-muted-foreground">
                      Choose a recording from the list to view and manage it
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}