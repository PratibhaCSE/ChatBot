// ChatApp.tsx - Updated with better debugging
import { useState } from 'react';
import { useMutation } from '@apollo/client';
import { useUserData, useSignOut } from '@nhost/react';
import { CREATE_CHAT } from '../../graphql/mutations';
import ChatList from './ChatList';
import ChatWindow from './ChatWindow';
import './ChatApp.css';

export default function ChatApp() {
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const user = useUserData();
  const { signOut } = useSignOut();
  
  // Debug: Log user information
  console.log('🔍 ChatApp - User object:', user);
  console.log('🔍 ChatApp - User ID:', user?.id);
  console.log('🔍 ChatApp - User email:', user?.email);
  
  const [createChat, { loading: createChatLoading }] = useMutation(CREATE_CHAT, {
    refetchQueries: ['GetChats'],
    onCompleted: (data) => {
      console.log('✅ ChatApp - Chat creation completed:', data);
      if (data?.insert_chats_one) {
        console.log('✅ ChatApp - New chat ID:', data.insert_chats_one.id);
        setSelectedChatId(data.insert_chats_one.id);
        setError(null);
      } else {
        console.error('❌ ChatApp - No chat data in response');
        setError('Failed to create new chat. No data returned.');
      }
    },
    onError: (err) => {
      console.error('❌ ChatApp - Error creating chat:', err);
      setError(`Failed to create new chat: ${err.message}`);
    }
  });

  const handleNewChat = async () => {
    if (!user?.id) {
      console.error('❌ ChatApp - No user ID available');
      setError('User not authenticated. Please sign in again.');
      return;
    }
    
    try {
      setError(null);
      console.log('🚀 ChatApp - Creating new chat with user ID:', user.id);
      
      const result = await createChat({
        variables: {
          title: `Chat ${new Date().toLocaleString()}`,
          userId: user.id
        }
      });
      
      console.log('📋 ChatApp - Create chat result:', result);
      
      if (result.data?.insert_chats_one) {
        console.log('✅ ChatApp - Chat created successfully');
        setSelectedChatId(result.data.insert_chats_one.id);
      } else {
        console.error('❌ ChatApp - No chat data in result');
        setError('Failed to create new chat. No data returned.');
      }
    } catch (error) {
      console.error('❌ ChatApp - Error creating chat:', error);
      setError(`Failed to create new chat: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const handleBackToChats = () => {
    console.log('🔙 ChatApp - Back to chats');
    setSelectedChatId(null);
  };

  const handleChatSelect = (chatId: string) => {
    console.log('🖱️ ChatApp - Chat selected:', chatId);
    setSelectedChatId(chatId);
  };

  return (
    <div className="chat-app">
      <header className="chat-app-header">
        <h1 className="app-title">Chatbot App</h1>
        <div className="user-section">
          <span className="user-email">{user?.email || 'No email'}</span>
          <button
            onClick={signOut}
            className="sign-out-button"
          >
            Sign Out
          </button>
        </div>
      </header>
      
      {error && (
        <div className="error-notification">
          {error}
          <button onClick={() => setError(null)}>×</button>
        </div>
      )}
      
      <div className="main-content">
        <ChatList
          selectedChatId={selectedChatId}
          onChatSelect={handleChatSelect}
          onNewChat={handleNewChat}
          isLoading={createChatLoading}
        />
        
        {selectedChatId ? (
          <ChatWindow 
            chatId={selectedChatId} 
            onBack={handleBackToChats}
          />
        ) : (
          <div className="welcome-screen">
            <div className="welcome-content">
              <h2 className="welcome-title">
                Welcome to Chatbot App
              </h2>
              <p className="welcome-description">Select a chat or create a new one to get started</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}