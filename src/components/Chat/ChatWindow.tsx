// ChatWindow.tsx - Enhanced with better data handling
import React, { useState, useEffect, useRef } from 'react';
import { useUserData } from '@nhost/react';
import { ChatService } from '../../services/chatService';
import { useMutation, useQuery, useSubscription } from '@apollo/client';
import { SEND_MESSAGE } from '../../graphql/mutations';
import { GET_CHAT_MESSAGES, MESSAGES_SUBSCRIPTION } from '../../graphql/queries';
import './ChatWindow.css';

interface Message {
  id: string;
  content: string;
  user_id: string;
  chat_id: string;
  created_at: string;
  is_ai: boolean;
}

interface ChatWindowProps {
  chatId: string;
  onBack: () => void;
}

const ChatWindow: React.FC<ChatWindowProps> = ({ chatId, onBack }) => {
  const user = useUserData();
  const [inputText, setInputText] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [n8nConnected, setN8nConnected] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [sendMessage] = useMutation(SEND_MESSAGE, {
    onError: (err) => {
      console.error('Mutation error:', err);
      setError('Failed to send message. Please try again.');
    }
  });

  // Query messages for this chat
  const { data, loading, error: queryError, refetch } = useQuery(GET_CHAT_MESSAGES, {
    variables: { chatId },
    errorPolicy: 'all',
    fetchPolicy: 'network-only',
    notifyOnNetworkStatusChange: true
  });

  // Subscribe to new messages
  const { data: subscriptionData } = useSubscription(MESSAGES_SUBSCRIPTION, {
    variables: { chatId }
  });

  // Combine query and subscription data
  const messagesFromQuery: Message[] = data?.chat?.messages || [];
  const messagesFromSubscription: Message[] = subscriptionData?.messages || [];
  
  // Merge messages, avoiding duplicates
  const allMessages = [...messagesFromQuery];
  messagesFromSubscription.forEach(subMsg => {
    if (!allMessages.some(queryMsg => queryMsg.id === subMsg.id)) {
      allMessages.push(subMsg);
    }
  });
  
  // Sort by creation date
  const messages = allMessages.sort((a, b) => 
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Check n8n connection on mount and periodically
  useEffect(() => {
    const checkConnection = async () => {
      try {
        const connected = await ChatService.checkN8nConnection();
        setN8nConnected(connected);
      } catch (error) {
        console.error('Connection check failed:', error);
        setN8nConnected(false);
      }
    };
    
    checkConnection();
    
    // Check connection every 30 seconds
    const interval = setInterval(checkConnection, 30000);
    
    return () => clearInterval(interval);
  }, []);

  const handleSendMessage = async (): Promise<void> => {
    if (!user?.id) {
      setError('User not authenticated. Please sign in again.');
      return;
    }

    if (!inputText.trim() || isLoading) return;

    const messageContent = inputText.trim();
    setInputText('');
    setIsLoading(true);
    setError(null);

    try {
      // Save user message to database
      const userMessageResult = await sendMessage({
        variables: {
          content: messageContent,
          chat_id: chatId,
          user_id: user.id,
          is_ai: false
        }
      });

      if (userMessageResult.errors) {
        throw new Error(userMessageResult.errors[0].message);
      }

      // Get AI response from n8n (only if connected)
      if (n8nConnected) {
        try {
          const aiResponse = await ChatService.sendMessage(
            messageContent, 
            chatId, 
            user.id
          );
          
          // Save AI response to database
          const aiMessageResult = await sendMessage({
            variables: {
              content: aiResponse,
              chat_id: chatId,
              user_id: user.id,
              is_ai: true
            }
          });

          if (aiMessageResult.errors) {
            throw new Error(aiMessageResult.errors[0].message);
          }
        } catch (aiError) {
          console.error('AI service error:', aiError);
          
          // Save error message to database
          const errorMessageResult = await sendMessage({
            variables: {
              content: 'Sorry, the AI service encountered an error. Please try again later.',
              chat_id: chatId,
              user_id: user.id,
              is_ai: true
            }
          });

          if (errorMessageResult.errors) {
            throw new Error(errorMessageResult.errors[0].message);
          }
        }
      } else {
        // Save offline message
        const offlineMessageResult = await sendMessage({
          variables: {
            content: 'AI service is currently offline. Your message has been saved.',
            chat_id: chatId,
            user_id: user.id,
            is_ai: true
          }
        });

        if (offlineMessageResult.errors) {
          throw new Error(offlineMessageResult.errors[0].message);
        }
      }

      // Force a refetch to ensure we have the latest messages
      await refetch();

    } catch (error) {
      console.error('Error in chat flow:', error);
      setError('Failed to send message. Please try again.');
      
      // Save error message to database
      try {
        await sendMessage({
          variables: {
            content: 'Sorry, I encountered an error processing your message. Please try again.',
            chat_id: chatId,
            user_id: user.id,
            is_ai: true
          }
        });
        await refetch();
      } catch (errorSaveError) {
        console.error('Failed to save error message:', errorSaveError);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  if (loading && messages.length === 0) {
    return <div className="loading-container">Loading messages...</div>;
  }
  
  if (queryError && !data) {
    return (
      <div className="error-container">
        Error loading messages: {queryError.message}
        <button onClick={() => refetch()} style={{marginLeft: '10px'}}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="chat-window">
      {/* Header */}
      <div className="chat-header">
        <button
          onClick={onBack}
          className="back-button"
        >
          ← Back to Chats
        </button>
        <h2 className="chat-title">{data?.chat?.title || 'Chat'}</h2>
        <div className="connection-status">
          <div className={`status-dot ${n8nConnected ? 'connected' : 'disconnected'}`}></div>
          <span className="status-text">
            {n8nConnected ? 'AI Connected' : 'AI Offline'}
          </span>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="chat-error">
          {error}
          <button onClick={() => setError(null)}>×</button>
        </div>
      )}

      {/* Messages */}
      <div className="messages-container">
        {messages.length === 0 && !loading && (
          <div className="empty-messages">
            <p>No messages yet. Start a conversation!</p>
          </div>
        )}
        
        {messages.map((message) => (
          <div
            key={message.id}
            className={`message-wrapper ${message.is_ai ? 'ai-message' : 'user-message'}`}
          >
            <div className={`message-bubble ${message.is_ai ? 'ai-bubble' : 'user-bubble'}`}>
              <p className="message-content">{message.content}</p>
              <p className="message-time">
                {new Date(message.created_at).toLocaleString()}
              </p>
            </div>
          </div>
        ))}
        
        {isLoading && (
          <div className="message-wrapper ai-message">
            <div className="message-bubble ai-bubble loading-bubble">
              <div className="loading-indicator">
                <div className="spinner"></div>
                <span className="loading-text">AI is thinking...</span>
              </div>
            </div>
          </div>
        )}
        
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="input-container">
        <div className="input-wrapper">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={n8nConnected ? "Type your message..." : "AI service is offline - messages will be saved"}
            disabled={isLoading}
            className="message-input"
          />
          <button
            onClick={handleSendMessage}
            disabled={isLoading || !inputText.trim()}
            className="send-button"
          >
            {isLoading ? 'Sending...' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ChatWindow;