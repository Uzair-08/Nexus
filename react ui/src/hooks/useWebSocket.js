import { useEffect, useState } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { useToast } from '../context/ToastContext';

let stompClient = null;

export function useWebSocket() {
  const [liveTrades, setLiveTrades] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!stompClient) {
      stompClient = new Client({
        webSocketFactory: () => new SockJS('http://localhost:8080/ws/trades'),
        reconnectDelay: 5000,
        heartbeatIncoming: 4000,
        heartbeatOutgoing: 4000,
      });

      stompClient.onConnect = () => {
        console.log('Connected to WebSocket!');
        setIsConnected(true);
        stompClient.subscribe('/topic/trades', (msg) => {
          if (msg.body) {
            const trade = JSON.parse(msg.body);
            setLiveTrades(prev => [trade, ...prev].slice(0, 50));
            
            // Whale Alert logic (e.g. amount > 10,000)
            if (trade.amountFilled >= 10000) {
              toast.success(` WHALE ALERT! ${trade.amountFilled} ${trade.sellCurrency} traded for ${trade.buyCurrency}!`);
            }
          }
        });
      };

      stompClient.onStompError = (frame) => {
        console.error('Broker reported error: ' + frame.headers['message']);
        console.error('Additional details: ' + frame.body);
      };

      stompClient.onWebSocketClose = () => {
        setIsConnected(false);
      };

      stompClient.activate();
    }

    return () => {
      // We keep the connection alive globally, or we can deactivate if unmounting main app
    };
  }, []);

  return { liveTrades, isConnected };
}
