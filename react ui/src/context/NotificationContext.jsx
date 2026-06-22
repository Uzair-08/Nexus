import { createContext, useContext, useState, useEffect } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client/dist/sockjs';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import * as api from '../services/api';

const NotificationContext = createContext();

export const useNotifications = () => useContext(NotificationContext);

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [client, setClient] = useState(null);

  useEffect(() => {
    if (!user) {
      if (client) {
        client.deactivate();
        setClient(null);
      }
      return;
    }

    // Load initial unread count and notifications
    api.request('GET', '/api/notifications/unread-count')
      .then(count => setUnreadCount(count))
      .catch(() => {});
      
    api.request('GET', '/api/notifications?size=50')
      .then(page => setNotifications(page.content || []))
      .catch(() => {});

    // Setup STOMP Client
    const stompClient = new Client({
      webSocketFactory: () => new SockJS('http://localhost:8080/ws/notifications'),
      reconnectDelay: 5000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,
      onConnect: () => {
        console.log('Connected to WebSocket');
        
        // Subscribe to user-specific notifications
        stompClient.subscribe(`/topic/notifications/${user.id}`, (message) => {
          if (message.body) {
            const notif = JSON.parse(message.body);
            handleNewNotification(notif);
          }
        });

        // Subscribe to global notifications
        stompClient.subscribe(`/topic/notifications/global`, (message) => {
          if (message.body) {
            const notif = JSON.parse(message.body);
            handleNewNotification(notif);
          }
        });
      },
      onStompError: (frame) => {
        console.error('Broker reported error: ' + frame.headers['message']);
        console.error('Additional details: ' + frame.body);
      },
    });

    stompClient.activate();
    setClient(stompClient);

    return () => {
      stompClient.deactivate();
    };
  }, [user]);

  const handleNewNotification = (notif) => {
    setNotifications(prev => [notif, ...prev]);
    setUnreadCount(prev => prev + 1);
    
    // Show toast for specific events
    if (notif.type === 'DEPOSIT_INITIATED' || notif.type === 'WALLET_CREATED') {
      toast.success(notif.message);
    } else {
      toast.info(notif.title + ': ' + notif.message);
    }
  };

  const markAsRead = async (id) => {
    try {
      await api.request('POST', `/api/notifications/${id}/read`);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (e) {
      console.error(e);
    }
  };

  const markAllAsRead = async () => {
    try {
      await api.request('POST', `/api/notifications/read-all`);
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, markAsRead, markAllAsRead }}>
      {children}
    </NotificationContext.Provider>
  );
}
