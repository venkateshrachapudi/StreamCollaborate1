import { useRef, useCallback, useEffect, useState } from 'react';
import { useWebSocketContext } from '@/contexts/WebSocketContext';

export interface PeerConnection {
  id: string;
  participantId: string;
  peerConnection: RTCPeerConnection;
  remoteStream?: MediaStream;
  isConnected: boolean;
  connectionState: RTCPeerConnectionState;
}

export interface WebRTCState {
  isInitialized: boolean;
  localStream?: MediaStream;
  peers: Map<string, PeerConnection>;
  mediaConstraints: {
    video: boolean;
    audio: boolean;
  };
  connectionStates: Map<string, RTCPeerConnectionState>;
}

// Production-ready ICE servers configuration for NAT traversal
const ICE_SERVERS = [
  // STUN servers for discovering public IP
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  
  // TURN servers for reliable relay in restrictive networks
  // Note: In production, configure with your own TURN servers and credentials
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
];

export function useWebRTC(
  meetingId: string, 
  participantId: string,
  onPeerConnected?: (participantId: string, stream: MediaStream) => void,
  onPeerDisconnected?: (participantId: string) => void
) {
  const [state, setState] = useState<WebRTCState>({
    isInitialized: false,
    peers: new Map(),
    mediaConstraints: { video: true, audio: true },
    connectionStates: new Map(),
  });

  const { isConnected: wsConnected, sendMessage, subscribe } = useWebSocketContext();
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const pendingCandidates = useRef<Map<string, RTCIceCandidate[]>>(new Map());
  const isInitializingRef = useRef(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const cleanupFunctionsRef = useRef<Array<() => void>>([]);

  // Initialize local media stream with proper error handling
  const initializeLocalStream = useCallback(async () => {
    if (isInitializingRef.current || localStreamRef.current) return localStreamRef.current;
    
    isInitializingRef.current = true;
    
    try {
      console.log('Initializing local media stream...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: state.mediaConstraints.video,
        audio: state.mediaConstraints.audio,
      });

      localStreamRef.current = stream;
      
      setState(prevState => ({
        ...prevState,
        localStream: stream,
        isInitialized: true,
      }));

      // Set local video element with autoplay handling
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        try {
          await localVideoRef.current.play();
        } catch (playError) {
          console.warn('Local video autoplay failed, waiting for user interaction:', playError);
        }
      }

      console.log('Local media stream initialized successfully');
      return stream;
    } catch (error) {
      console.error('Failed to get local media stream:', error);
      isInitializingRef.current = false;
      throw error;
    } finally {
      isInitializingRef.current = false;
    }
  }, [state.mediaConstraints]);

  // Create peer connection with comprehensive event handling
  const createPeerConnection = useCallback((targetParticipantId: string, localStream?: MediaStream): RTCPeerConnection => {
    console.log(`Creating peer connection for participant: ${targetParticipantId}`);
    
    const peerConnection = new RTCPeerConnection({
      iceServers: ICE_SERVERS,
      iceCandidatePoolSize: 10, // Pre-gather ICE candidates
    });

    // Handle ICE candidates
    peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        sendMessage({
          type: 'webrtc_signal',
          fromParticipantId: participantId,
          targetParticipantId,
          signal: {
            type: 'ice-candidate',
            candidate: event.candidate,
          },
        });
      }
    };

    // Handle remote stream with autoplay robustness
    peerConnection.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (remoteStream) {
        console.log(`Received remote stream from ${targetParticipantId}`);
        
        setState(prevState => {
          const newPeers = new Map(prevState.peers);
          const peer = newPeers.get(targetParticipantId);
          if (peer) {
            peer.remoteStream = remoteStream;
            newPeers.set(targetParticipantId, peer);
          }
          return { ...prevState, peers: newPeers };
        });
        
        onPeerConnected?.(targetParticipantId, remoteStream);
      }
    };

    // Handle ICE connection state changes
    peerConnection.oniceconnectionstatechange = () => {
      console.log(`ICE connection state changed for ${targetParticipantId}: ${peerConnection.iceConnectionState}`);
    };

    // Handle connection state changes
    peerConnection.onconnectionstatechange = () => {
      const connectionState = peerConnection.connectionState;
      console.log(`Connection state changed for ${targetParticipantId}: ${connectionState}`);
      
      setState(prevState => {
        const newConnectionStates = new Map(prevState.connectionStates);
        newConnectionStates.set(targetParticipantId, connectionState);
        
        const newPeers = new Map(prevState.peers);
        const peer = newPeers.get(targetParticipantId);
        if (peer) {
          peer.connectionState = connectionState;
          peer.isConnected = connectionState === 'connected';
          newPeers.set(targetParticipantId, peer);
        }
        
        return { 
          ...prevState, 
          peers: newPeers,
          connectionStates: newConnectionStates 
        };
      });

      if (connectionState === 'disconnected' || connectionState === 'failed') {
        console.log(`Peer connection failed for ${targetParticipantId}`);
        onPeerDisconnected?.(targetParticipantId);
      }
    };

    // Add local stream tracks if available
    if (localStream) {
      localStream.getTracks().forEach(track => {
        console.log(`Adding track to peer connection for ${targetParticipantId}:`, track.kind);
        peerConnection.addTrack(track, localStream);
      });
    }

    return peerConnection;
  }, [participantId, sendMessage, onPeerConnected, onPeerDisconnected]);

  // Handle incoming signaling messages
  const handleSignalingMessage = useCallback(async (message: any) => {
    const { fromParticipantId, signal } = message;
    
    if (fromParticipantId === participantId) return; // Ignore messages from self

    console.log(`Handling signaling message from ${fromParticipantId}:`, signal.type);

    let peerConnection = state.peers.get(fromParticipantId)?.peerConnection;
    
    // Create peer connection if it doesn't exist
    if (!peerConnection) {
      peerConnection = createPeerConnection(fromParticipantId, localStreamRef.current || undefined);
      
      setState(prevState => {
        const newPeers = new Map(prevState.peers);
        newPeers.set(fromParticipantId, {
          id: `peer-${fromParticipantId}`,
          participantId: fromParticipantId,
          peerConnection: peerConnection!,
          isConnected: false,
          connectionState: 'new',
        });
        return { ...prevState, peers: newPeers };
      });
    }

    try {
      switch (signal.type) {
        case 'offer':
          await peerConnection.setRemoteDescription(new RTCSessionDescription(signal.offer));
          
          // Process any pending ICE candidates
          const pendingCandidatesForPeer = pendingCandidates.current.get(fromParticipantId) || [];
          for (const candidate of pendingCandidatesForPeer) {
            await peerConnection.addIceCandidate(candidate);
          }
          pendingCandidates.current.delete(fromParticipantId);
          
          // Create and send answer
          const answer = await peerConnection.createAnswer();
          await peerConnection.setLocalDescription(answer);
          
          sendMessage({
            type: 'webrtc_signal',
            fromParticipantId: participantId,
            targetParticipantId: fromParticipantId,
            signal: {
              type: 'answer',
              answer,
            },
          });
          break;

        case 'answer':
          await peerConnection.setRemoteDescription(new RTCSessionDescription(signal.answer));
          
          // Process any pending ICE candidates
          const pendingCandidatesForAnswer = pendingCandidates.current.get(fromParticipantId) || [];
          for (const candidate of pendingCandidatesForAnswer) {
            await peerConnection.addIceCandidate(candidate);
          }
          pendingCandidates.current.delete(fromParticipantId);
          break;

        case 'ice-candidate':
          if (peerConnection.remoteDescription) {
            await peerConnection.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } else {
            // Store candidate for later processing
            const pending = pendingCandidates.current.get(fromParticipantId) || [];
            pending.push(new RTCIceCandidate(signal.candidate));
            pendingCandidates.current.set(fromParticipantId, pending);
          }
          break;
      }
    } catch (error) {
      console.error('Error handling signaling message:', error);
    }
  }, [participantId, state.peers, createPeerConnection, sendMessage]);

  // Handle new participant joining
  const handleParticipantJoined = useCallback(async (participant: any) => {
    if (participant.id === participantId || !localStreamRef.current) return; // Don't connect to self or if no local stream

    console.log(`New participant joined: ${participant.id}, creating offer`);

    const peerConnection = createPeerConnection(participant.id, localStreamRef.current);
    
    setState(prevState => {
      const newPeers = new Map(prevState.peers);
      newPeers.set(participant.id, {
        id: `peer-${participant.id}`,
        participantId: participant.id,
        peerConnection,
        isConnected: false,
        connectionState: 'new',
      });
      return { ...prevState, peers: newPeers };
    });

    // Create and send offer to new participant
    try {
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      
      sendMessage({
        type: 'webrtc_signal',
        fromParticipantId: participantId,
        targetParticipantId: participant.id,
        signal: {
          type: 'offer',
          offer,
        },
      });
    } catch (error) {
      console.error('Error creating offer for new participant:', error);
    }
  }, [participantId, createPeerConnection, sendMessage]);

  // Handle participant leaving with proper cleanup
  const handleParticipantLeft = useCallback((leftParticipantId: string) => {
    console.log(`Participant left: ${leftParticipantId}, cleaning up connection`);
    
    setState(prevState => {
      const newPeers = new Map(prevState.peers);
      const peer = newPeers.get(leftParticipantId);
      
      if (peer) {
        // Close peer connection and clean up
        peer.peerConnection.close();
        if (peer.remoteStream) {
          peer.remoteStream.getTracks().forEach(track => track.stop());
        }
        newPeers.delete(leftParticipantId);
      }
      
      const newConnectionStates = new Map(prevState.connectionStates);
      newConnectionStates.delete(leftParticipantId);
      
      return { 
        ...prevState, 
        peers: newPeers,
        connectionStates: newConnectionStates 
      };
    });
    
    // Clean up pending candidates
    pendingCandidates.current.delete(leftParticipantId);
    
    onPeerDisconnected?.(leftParticipantId);
  }, [onPeerDisconnected]);

  // Toggle audio mute
  const toggleAudio = useCallback((muted: boolean) => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(track => {
        track.enabled = !muted;
      });
      
      setState(prevState => ({
        ...prevState,
        mediaConstraints: { ...prevState.mediaConstraints, audio: !muted }
      }));
    }
  }, []);

  // Toggle video
  const toggleVideo = useCallback((videoOff: boolean) => {
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach(track => {
        track.enabled = !videoOff;
      });
      
      setState(prevState => ({
        ...prevState,
        mediaConstraints: { ...prevState.mediaConstraints, video: !videoOff }
      }));
    }
  }, []);

  // Subscribe to WebSocket messages
  useEffect(() => {
    const unsubscribe = subscribe((message) => {
      switch (message.type) {
        case 'webrtc_signal':
          handleSignalingMessage(message);
          break;
        case 'participant_joined':
          handleParticipantJoined(message.participant);
          break;
        case 'participant_left':
          handleParticipantLeft(message.participantId);
          break;
      }
    });

    cleanupFunctionsRef.current.push(unsubscribe);
    return unsubscribe;
  }, [subscribe, handleSignalingMessage, handleParticipantJoined, handleParticipantLeft]);

  // Initialize WebRTC when WebSocket is connected and we have participant ID
  useEffect(() => {
    if (wsConnected && participantId && !state.isInitialized && !isInitializingRef.current) {
      console.log('Initializing WebRTC for participant:', participantId);
      initializeLocalStream().catch(error => {
        console.error('Failed to initialize local stream:', error);
      });
    }
  }, [wsConnected, participantId, state.isInitialized, initializeLocalStream]);

  // Comprehensive cleanup on unmount
  useEffect(() => {
    return () => {
      console.log('Cleaning up WebRTC resources...');
      
      // Stop local stream
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => {
          console.log(`Stopping local ${track.kind} track`);
          track.stop();
        });
        localStreamRef.current = null;
      }
      
      // Close all peer connections
      state.peers.forEach((peer, participantId) => {
        console.log(`Closing peer connection for ${participantId}`);
        peer.peerConnection.close();
        if (peer.remoteStream) {
          peer.remoteStream.getTracks().forEach(track => track.stop());
        }
      });

      // Clear pending candidates
      pendingCandidates.current.clear();

      // Run any additional cleanup functions
      cleanupFunctionsRef.current.forEach(cleanup => {
        try {
          cleanup();
        } catch (error) {
          console.error('Error in cleanup function:', error);
        }
      });
      cleanupFunctionsRef.current.length = 0;

      console.log('WebRTC cleanup completed');
    };
  }, [state.peers]);

  return {
    localStream: state.localStream,
    peers: state.peers,
    connectionStates: state.connectionStates,
    isInitialized: state.isInitialized,
    localVideoRef,
    toggleAudio,
    toggleVideo,
    mediaConstraints: state.mediaConstraints,
  };
}