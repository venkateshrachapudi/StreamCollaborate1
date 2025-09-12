import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Send, Paperclip, MoreVertical, X } from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: string;
  avatar?: string;
  message: string;
  timestamp: Date;
  isSystem?: boolean;
}

interface ChatPanelProps {
  isOpen?: boolean;
  messages?: ChatMessage[];
  onClose?: () => void;
  onSendMessage?: (message: string) => void;
}

export default function ChatPanel({ 
  isOpen = true, 
  messages = [], 
  onClose,
  onSendMessage 
}: ChatPanelProps) {
  const [newMessage, setNewMessage] = useState('');

  const handleSendMessage = () => {
    if (newMessage.trim()) {
      console.log('Sending message:', newMessage);
      onSendMessage?.(newMessage);
      setNewMessage('');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="w-80 h-full bg-card border-l border-card-border flex flex-col" data-testid="chat-panel">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-card-border">
        <h3 className="font-semibold text-card-foreground">Chat</h3>
        <Button
          size="icon"
          variant="ghost"
          onClick={onClose}
          data-testid="button-close-chat"
          className="w-8 h-8"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 p-4">
        <div className="space-y-4">
          {messages.map((message) => (
            <div key={message.id} className="flex gap-3">
              {!message.isSystem && (
                <Avatar className="w-8 h-8 mt-1">
                  <AvatarImage src={message.avatar} />
                  <AvatarFallback className="text-xs">
                    {message.sender.split(' ').map(n => n[0]).join('')}
                  </AvatarFallback>
                </Avatar>
              )}
              <div className={`flex-1 ${message.isSystem ? 'text-center' : ''}`}>
                {message.isSystem ? (
                  <Badge variant="secondary" className="text-xs">
                    {message.message}
                  </Badge>
                ) : (
                  <>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-medium text-card-foreground">
                        {message.sender}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {message.timestamp.toLocaleTimeString([], { 
                          hour: '2-digit', 
                          minute: '2-digit' 
                        })}
                      </span>
                    </div>
                    <p className="text-sm text-card-foreground leading-relaxed">
                      {message.message}
                    </p>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>

      {/* Input */}
      <div className="p-4 border-t border-card-border">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Input
              placeholder="Type a message..."
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              data-testid="input-chat-message"
              className="resize-none"
            />
          </div>
          <div className="flex gap-1">
            <Button
              size="icon"
              variant="ghost"
              data-testid="button-attach-file"
              className="w-10 h-10"
            >
              <Paperclip className="w-4 h-4" />
            </Button>
            <Button
              size="icon"
              onClick={handleSendMessage}
              disabled={!newMessage.trim()}
              data-testid="button-send-message"
              className="w-10 h-10"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Press Enter to send, Shift+Enter for new line
        </p>
      </div>
    </div>
  );
}