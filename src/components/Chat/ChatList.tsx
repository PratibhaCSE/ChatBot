// ChatList.tsx - Completely rewritten with better debugging and error handling
import { useQuery } from '@apollo/client';
import { useUserData } from '@nhost/react';
import { GET_CHATS } from '../../graphql/queries';
import './ChatList.css';

interface Chat {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  messages_aggregate: {
    aggregate: {
      count: number;
    };
  };
}

interface ChatListProps {
  selectedChatId: string | null;
  onChatSelect: (chatId: string) => void;
  onNewChat: () => void;
  isLoading?: boolean;
}

export default function ChatList({ selectedChatId, onChatSelect, onNewChat, isLoading = false }: ChatListProps) {
  const user = useUserData();
  
  // Debug: Log user information
  console.log('🔍 ChatList - User object:', user);
  console.log('🔍 ChatList - User ID:', user?.id);
  
  const { data, loading, error, refetch } = useQuery(GET_CHATS, {
    variables: { userId: user?.id },
    skip: !user?.id,
    notifyOnNetworkStatusChange: true,
    fetchPolicy: 'network-only',
    errorPolicy: 'all',
    onCompleted: (data) => {
      console.log('✅ ChatList - Query completed:', data);
    },
    onError: (error) => {
      console.error('❌ ChatList - Query error:', error);
    }
  });

  // Debug: Log query results
  console.log('🔍 ChatList - Raw data:', data);
  console.log('🔍 ChatList - Loading state:', loading);
  console.log('🔍 ChatList - Error state:', error);

  // Handle case where user is not authenticated
  if (!user?.id) {
    return (
      <div className="chat-sidebar">
        <div className="sidebar-header">
          <button
            onClick={onNewChat}
            disabled={true}
            className="new-chat-button"
          >
            + New Chat
          </button>
        </div>
        <div className="error-message">
          Please sign in to view your chats.
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="chat-sidebar">
        <div className="sidebar-header">
          <button
            onClick={onNewChat}
            disabled={isLoading}
            className="new-chat-button"
          >
            {isLoading ? 'Creating...' : '+ New Chat'}
          </button>
        </div>
        <div className="loading-message">Loading chats...</div>
      </div>
    );
  }
  
  if (error) {
    console.error('❌ ChatList - Error loading chats:', error);
    return (
      <div className="chat-sidebar">
        <div className="sidebar-header">
          <button
            onClick={onNewChat}
            disabled={isLoading}
            className="new-chat-button"
          >
            {isLoading ? 'Creating...' : '+ New Chat'}
          </button>
        </div>
        <div className="error-message">
          <p>Error loading chats: {error.message}</p>
          <button onClick={() => refetch()} className="retry-button">
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Debug: Check if data exists and has chats
  const chats: Chat[] = data?.chats || [];
  console.log('🔍 ChatList - Chats array:', chats);
  console.log('🔍 ChatList - Chats count:', chats.length);

  return (
    <div className="chat-sidebar">
      <div className="sidebar-header">
        <button
          onClick={onNewChat}
          disabled={isLoading}
          className="new-chat-button"
        >
          {isLoading ? 'Creating...' : '+ New Chat'}
        </button>
      </div>
      
      <div className="chat-list">
        {chats.length > 0 ? (
          chats.map((chat) => (
            <div
              key={chat.id}
              onClick={() => {
                console.log('🖱️ ChatList - Chat selected:', chat.id);
                onChatSelect(chat.id);
              }}
              className={`chat-item ${selectedChatId === chat.id ? 'selected' : ''}`}
            >
              <div className="chat-title">{chat.title}</div>
              <div className="chat-meta">
                {chat.messages_aggregate.aggregate.count} messages
              </div>
            </div>
          ))
        ) : (
          <div className="empty-state">
            <p>No chats yet.</p>
            <p>Create your first chat to get started!</p>
          </div>
        )}
      </div>
    </div>
  );
}