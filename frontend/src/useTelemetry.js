import {useEffect,useState} from 'react';
import {SOCKET} from './api';
export default function useTelemetry(){
  const [link,setLink]=useState('CONNECTING');
  const [snapshot,setSnapshot]=useState({missions:[],positions:[],fresh:false,serverTime:0});
  useEffect(()=>{
    let stopped=false,socket,timer,attempt=0,lastMessage=0;
    function connect(){
      if(stopped)return;setLink('CONNECTING');socket=new WebSocket(SOCKET);
      socket.onopen=()=>{attempt=0;lastMessage=Date.now();setLink('CONNECTED');};
      socket.onmessage=e=>{try{const s=JSON.parse(e.data);if(s.type==='snapshot'){lastMessage=Date.now();setSnapshot(s);}}catch{}};
      socket.onerror=()=>socket.close();
      socket.onclose=()=>{if(stopped)return;setLink('RECONNECTING');timer=setTimeout(connect,Math.min(10000,500*2**Math.min(attempt++,5)));};
    }
    const watchdog=setInterval(()=>{if(socket?.readyState===WebSocket.OPEN&&Date.now()-lastMessage>10000)socket.close();},3000);
    connect();return()=>{stopped=true;clearTimeout(timer);clearInterval(watchdog);socket?.close();};
  },[]);
  return {link,snapshot};
}
