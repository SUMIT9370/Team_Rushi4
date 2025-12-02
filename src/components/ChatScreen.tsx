
'use client';
import { useState, useRef, useEffect } from 'react';
import { Mic, Send } from 'lucide-react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Input } from './ui/input';
import { Screen } from '../app/page';
import type { User } from '@/firebase/auth/use-user';
import { mitramChat } from '@/ai/flows/mitram-chat-flow';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy } from 'firebase/firestore';

interface ChatMessage {
  role: 'user' | 'model' | 'tool';
  content: string;
}

interface ChatScreenProps {
  onNavigate: (screen: Screen) => void;
  user: User;
}

const suggestions = [
  'What are my reminders for today?',
  'Give me my latest health summary.',
  'Who is in my family circle?',
  'How do I add a new reminder?',
];

export function ChatScreen({ onNavigate, user }: ChatScreenProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const db = useFirestore();

  // Fetch all user data to provide context to the AI
  const remindersQuery = useMemoFirebase(() => {
    if (!db || !user) return null;
    return query(
      collection(db, 'users', user.uid, 'reminders'),
      orderBy('time')
    );
  }, [db, user]);
  const { data: reminders } = useCollection(remindersQuery);

  const healthRecordsQuery = useMemoFirebase(() => {
    if (!db || !user) return null;
    return query(
      collection(db, 'users', user.uid, 'healthRecords'),
      orderBy('timestamp', 'desc')
    );
  }, [db, user]);
  const { data: healthRecords } = useCollection(healthRecordsQuery);

  const familyMembersQuery = useMemoFirebase(() => {
    if (!db || !user) return null;
    return collection(db, 'users', user.uid, 'familyMembers');
  }, [db, user]);
  const { data: familyMembers } = useCollection(familyMembersQuery);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  useEffect(() => {
    if (messages.length === 0) {
      setMessages([
        {
          role: 'model',
          content: `Hello ${user.displayName}! I'm MITRAM, your caring companion. How can I help you today?`,
        },
      ]);
    }
  }, [messages.length, user.displayName]);

  const handleSend = async (text?: string) => {
    const messageText = text || inputValue.trim();
    if (!messageText) return;

    const userMessage: ChatMessage = { role: 'user', content: messageText };
    const newMessages: ChatMessage[] = [...messages, userMessage];

    setMessages(newMessages);
    setInputValue('');
    setIsTyping(true);

    try {
      // Manually convert complex objects to plain objects
      const plainReminders = reminders?.map(r => ({
        ...r,
        createdAt: r.createdAt ? new Date(r.createdAt.seconds * 1000).toISOString() : undefined,
      }));

      const plainHealthRecords = healthRecords?.map(h => ({
          ...h,
          timestamp: h.timestamp ? new Date(h.timestamp.seconds * 1000).toISOString() : undefined,
      }));

      const plainFamilyMembers = familyMembers?.map(f => ({ 
        ...f,
        // @ts-ignore
        createdAt: f.createdAt ? new Date(f.createdAt.seconds * 1000).toISOString() : undefined,
      }));


      const response = await mitramChat({
        history: messages,
        message: messageText,
        uid: user.uid,
        reminders: plainReminders || [],
        healthRecords: plainHealthRecords || [],
        familyMembers: plainFamilyMembers || [],
      });

      setMessages([...newMessages, { role: 'model', content: response }]);
    } catch (error) {
      console.error('AI chat error:', error);
      setMessages([
        ...newMessages,
        {
          role: 'model',
          content:
            "I'm having a little trouble thinking right now. Please try again in a moment.",
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-background text-foreground">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto p-4 md:p-6 space-y-6">
          {messages.map((message, index) =>
            message.role === 'tool' ? null : ( // Do not render tool messages
              <div
                key={index}
                className={`flex items-end gap-2 ${
                  message.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[85%] ${
                    message.role === 'user' ? 'order-2' : 'order-1'
                  }`}
                >
                  <Card
                    className={`p-3 md:p-4 shadow-sm ${
                      message.role === 'user'
                        ? 'bg-primary text-primary-foreground rounded-br-none'
                        : 'bg-card/60 text-card-foreground rounded-bl-none'
                    }`}
                  >
                    <p className="text-base leading-relaxed">{message.content}</p>
                  </Card>
                </div>
              </div>
            )
          )}

          {/* Typing Indicator */}
          {isTyping && (
            <div className="flex justify-start">
              <Card className="p-4 bg-card/60 border-border shadow-sm">
                <div className="flex gap-1.5">
                  <div
                    className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce"
                    style={{ animationDelay: '0ms' }}
                  />
                  <div
                    className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce"
                    style={{ animationDelay: '150ms' }}
                  />
                  <div
                    className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce"
                    style={{ animationDelay: '300ms' }}
                  />
                </div>
              </Card>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Suggestions and Input Area */}
      <div className="bg-background/80 backdrop-blur-sm border-t sticky bottom-0">
        <div className="max-w-4xl mx-auto p-2 sm:p-4 space-y-3">
          {!isTyping && messages.length <= 2 && (
            <div className="flex flex-wrap items-center justify-center gap-2 px-2">
              {suggestions.map((suggestion, index) => (
                <Button
                  key={index}
                  variant="outline"
                  size="sm"
                  onClick={() => handleSend(suggestion)}
                  className="rounded-full"
                >
                  {suggestion}
                </Button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="icon"
              className="h-12 w-12 rounded-full flex-shrink-0 shadow-sm"
              title="Voice Input (Coming Soon)"
              disabled
            >
              <Mic className="w-6 h-6" />
            </Button>
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Type your message..."
              className="h-12 text-base rounded-full border-2 border-border focus:border-primary shadow-sm bg-secondary"
              disabled={isTyping}
            />
            <Button
              onClick={() => handleSend()}
              disabled={!inputValue.trim() || isTyping}
              size="icon"
              className="h-12 w-12 bg-primary hover:bg-primary/90 rounded-full flex-shrink-0 shadow-sm disabled:opacity-50"
            >
              <Send className="w-6 h-6" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
