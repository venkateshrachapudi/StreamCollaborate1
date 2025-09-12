import ChatPanel from '../ChatPanel';

export default function ChatPanelExample() {
  const sampleMessages = [
    {
      id: '1',
      sender: 'System',
      message: 'Alice Johnson joined the meeting',
      timestamp: new Date(Date.now() - 300000),
      isSystem: true,
    },
    {
      id: '2',
      sender: 'Alice Johnson',
      avatar: '/api/placeholder/40/40',
      message: 'Hello everyone! Can you hear me clearly?',
      timestamp: new Date(Date.now() - 240000),
    },
    {
      id: '3',
      sender: 'Bob Smith',
      message: 'Yes, audio is perfect. Thanks for joining!',
      timestamp: new Date(Date.now() - 180000),
    },
    {
      id: '4',
      sender: 'Carol Davis',
      message: 'Should we start the screen share now?',
      timestamp: new Date(Date.now() - 120000),
    },
    {
      id: '5',
      sender: 'You',
      message: 'Let me share the presentation in a moment.',
      timestamp: new Date(Date.now() - 60000),
    },
  ];

  return (
    <div className="h-96 bg-background flex">
      <div className="flex-1 bg-muted/20 flex items-center justify-center">
        <span className="text-muted-foreground">Video area would be here</span>
      </div>
      <ChatPanel
        isOpen={true}
        messages={sampleMessages}
        onClose={() => console.log('Chat closed')}
        onSendMessage={(msg) => console.log('New message:', msg)}
      />
    </div>
  );
}