/**
 * usePhoneCamera - Hook for connecting to phone camera via WebRTC
 */

import { useState, useCallback, useRef, useEffect } from "react"

export interface PhoneCameraState {
  isConnected: boolean
  isConnecting: boolean
  stream: MediaStream | null
  error: string | null
}

export function usePhoneCamera() {
  const [state, setState] = useState<PhoneCameraState>({
    isConnected: false,
    isConnecting: false,
    stream: null,
    error: null
  })
  
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const connectionCodeRef = useRef<string>("")

  const generateCode = useCallback(() => {
    return Math.floor(100000 + Math.random() * 900000).toString()
  }, [])

  const startPhoneConnection = useCallback(async () => {
    setState(prev => ({ ...prev, isConnecting: true, error: null }))
    
    const code = generateCode()
    connectionCodeRef.current = code
    
    try {
      // Create peer connection
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
      })
      
      pcRef.current = pc
      
      // Handle incoming stream from phone
      pc.ontrack = (event) => {
        if (event.streams[0]) {
          setState({
            isConnected: true,
            isConnecting: false,
            stream: event.streams[0],
            error: null
          })
        }
      }
      
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
          disconnectPhone()
        }
      }
      
      // Start polling for phone connection
      const pollInterval = setInterval(async () => {
        try {
          const response = await fetch(`/api/signaling/${code}`)
          if (response.ok) {
            const data = await response.json()
            if (data.offer) {
              // Phone has sent offer, create answer
              await pc.setRemoteDescription(data.offer)
              const answer = await pc.createAnswer()
              await pc.setLocalDescription(answer)
              
              // Send answer back
              await fetch(`/api/signaling/${code}/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ answer })
              })
              
              // Add ICE candidates
              if (data.iceCandidates) {
                for (const candidate of data.iceCandidates) {
                  await pc.addIceCandidate(candidate)
                }
              }
              
              clearInterval(pollInterval)
            }
          }
        } catch (err) {
          // Silent fail on polling errors
        }
      }, 1000)
      
      pollingIntervalRef.current = pollInterval
      
      // Timeout after 5 minutes
      setTimeout(() => {
        if (!state.isConnected) {
          clearInterval(pollInterval)
          setState(prev => ({
            ...prev,
            isConnecting: false,
            error: '连接超时，请重试'
          }))
        }
      }, 5 * 60 * 1000)
      
      return code
    } catch (err) {
      setState(prev => ({
        ...prev,
        isConnecting: false,
        error: err instanceof Error ? err.message : '连接失败'
      }))
      return null
    }
  }, [generateCode, state.isConnected])

  const disconnectPhone = useCallback(() => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current)
      pollingIntervalRef.current = null
    }
    
    pcRef.current?.close()
    pcRef.current = null
    
    setState({
      isConnected: false,
      isConnecting: false,
      stream: null,
      error: null
    })
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnectPhone()
    }
  }, [disconnectPhone])

  return {
    ...state,
    connectionCode: connectionCodeRef.current,
    startPhoneConnection,
    disconnectPhone
  }
}
