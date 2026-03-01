import { useState } from 'react';
import Auth from './components/Auth';
import Chat from './components/Chat';
import YouTubeDownload from './components/YouTubeDownload';
import './App.css';

function App() {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('chatapp_user');
      if (!stored) return null;
      const parsed = JSON.parse(stored);
      // Support legacy format: stored as plain username string
      if (typeof parsed === 'string') return { username: parsed, firstName: null, lastName: null };
      return parsed;
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState('chat');

  const handleLogin = (userData) => {
    const toStore = { username: userData.username, firstName: userData.firstName, lastName: userData.lastName };
    localStorage.setItem('chatapp_user', JSON.stringify(toStore));
    setUser(toStore);
  };

  const handleLogout = () => {
    localStorage.removeItem('chatapp_user');
    setUser(null);
  };

  if (user) {
    return (
      <div className="app-logged-in">
        <div className="app-tabs">
          <button
            className={`app-tab ${activeTab === 'chat' ? 'active' : ''}`}
            onClick={() => setActiveTab('chat')}
          >
            Chat
          </button>
          <button
            className={`app-tab ${activeTab === 'youtube' ? 'active' : ''}`}
            onClick={() => setActiveTab('youtube')}
          >
            YouTube Channel Download
          </button>
        </div>
        <div className="app-tab-content">
          {activeTab === 'chat' ? (
            <Chat username={user.username} firstName={user.firstName} lastName={user.lastName} onLogout={handleLogout} />
          ) : (
            <YouTubeDownload />
          )}
        </div>
      </div>
    );
  }
  return <Auth onLogin={handleLogin} />;
}

export default App;
