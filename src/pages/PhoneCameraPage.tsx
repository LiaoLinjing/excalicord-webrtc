/**
 * PhoneCameraPage - Mobile page for connecting phone camera to Excalidraw
 * 
 * This page is accessed by scanning the QR code on the desktop.
 * It captures the phone camera and sends the video stream via WebRTC.
 */

import { useEffect, useRef, useState } from "react"
import { Camera, SwitchCamera, Wifi, AlertCircle } from "lucide-react"

export function PhoneCameraPage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle')
  const [error, setError] = useState<string>('')
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment')
  const [code, setCode] = useState<string>('')
  const [pc, setPc] = useState<RTCPeerConnection | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => {
    // Get connection params from URL
    const params = new URLSearchParams(window.location.search)
    const connCode = params.get('code')
    const ip = params.get('ip')
    
    if (!connCode) {
      setError('无效的连接码，请重新扫描电脑上的二维码')
      setStatus('error')
      return
    }
    
    setCode(connCode)
    
    // Start camera and connection
    startCamera(connCode, ip || window.location.hostname)
    
    return () => {
      cleanup()
    }
  }, [])

  const startCamera = async (connCode: string, hostIP: string) => {
    try {
      setStatus('connecting')
      
      // Get camera stream
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      })
      
      streamRef.current = stream
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
      
      // Create peer connection
      const peerConnection = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' }
        ]
      })
      
      // Add tracks to peer connection
      stream.getTracks().forEach(track => {
        peerConnection.addTrack(track, stream)
      })
      
      // Handle ICE candidates
      const iceCandidates: RTCIceCandidateInit[] = []
      peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
          iceCandidates.push(event.candidate.toJSON())
        }
      }
      
      // Create offer
      const offer = await peerConnection.createOffer()
      await peerConnection.setLocalDescription(offer)
      
      // Wait for ICE gathering to complete
      await new Promise<void>((resolve) => {
        peerConnection.onicegatheringstatechange = () => {
          if (peerConnection.iceGatheringState === 'complete') {
            resolve()
          }
        }
        // Timeout after 3 seconds
        setTimeout(resolve, 3000)
      })
      
      // Send offer to desktop via signaling server
      const signalingUrl = `http://${hostIP}:3000/api/signaling/${connCode}`
      
      try {
        const response = await fetch(signalingUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            offer: peerConnection.localDescription,
            iceCandidates
          })
        })
        
        if (!response.ok) {
          throw new Error('无法连接到电脑，请确保在同一WiFi下')
        }
        
        // Poll for answer
        const pollForAnswer = async () => {
          try {
            const answerResponse = await fetch(`${signalingUrl}/answer`)
            if (answerResponse.ok) {
              const data = await answerResponse.json()
              if (data.answer) {
                await peerConnection.setRemoteDescription(data.answer)
                
                // Add any received ICE candidates
                if (data.iceCandidates) {
                  for (const candidate of data.iceCandidates) {
                    await peerConnection.addIceCandidate(candidate)
                  }
                }
                
                setStatus('connected')
                return
              }
            }
            
            // Continue polling
            if (status !== 'connected') {
              setTimeout(pollForAnswer, 1000)
            }
          } catch (err) {
            console.error('Polling error:', err)
            setTimeout(pollForAnswer, 2000)
          }
        }
        
        pollForAnswer()
        
      } catch (err) {
        throw new Error('连接失败，请检查网络设置')
      }
      
      setPc(peerConnection)
      
    } catch (err) {
      console.error('Camera error:', err)
      setError(err instanceof Error ? err.message : '无法访问摄像头')
      setStatus('error')
    }
  }

  const switchCamera = async () => {
    const newFacingMode = facingMode === 'user' ? 'environment' : 'user'
    setFacingMode(newFacingMode)
    
    // Restart camera with new facing mode
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
    }
    
    await startCamera(code, window.location.hostname)
  }

  const cleanup = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
    }
    pc?.close()
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg p-6 max-w-sm w-full text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-lg font-semibold text-gray-900 mb-2">连接失败</h2>
          <p className="text-gray-600 mb-4">{error}</p>
          <button 
            onClick={() => window.location.reload()}
            className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700"
          >
            重试
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black flex flex-col">
      {/* Status bar */}
      <div className="bg-gray-900 text-white p-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Wifi className={`w-5 h-5 ${status === 'connected' ? 'text-green-400' : 'text-yellow-400'}`} />
          <span className="text-sm">
            {status === 'connecting' && '正在连接...'}
            {status === 'connected' && '已连接'}
          </span>
        </div>
        {code && (
          <div className="text-sm font-mono bg-gray-800 px-3 py-1 rounded">
            码: {code}
          </div>
        )}
      </div>

      {/* Camera preview */}
      <div className="flex-1 relative">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
          style={{ transform: facingMode === 'user' ? 'scaleX(-1)' : 'none' }}
        />
        
        {status === 'connecting' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <div className="text-white text-center">
              <div className="w-12 h-12 border-4 border-white/30 border-t-white rounded-full animate-spin mx-auto mb-4" />
              <p>正在连接到电脑...</p>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="bg-gray-900 p-4 flex items-center justify-center gap-8">
        <button
          onClick={switchCamera}
          className="flex flex-col items-center gap-1 text-white/80 hover:text-white"
        >
          <div className="w-12 h-12 rounded-full bg-gray-800 flex items-center justify-center">
            <SwitchCamera className="w-6 h-6" />
          </div>
          <span className="text-xs">切换镜头</span>
        </button>
        
        <div className="flex flex-col items-center gap-1">
          <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
            status === 'connected' ? 'bg-green-500' : 'bg-red-500'
          }`}>
            <Camera className="w-8 h-8 text-white" />
          </div>
          <span className="text-xs text-white/80">
            {status === 'connected' ? '录制中' : '未连接'}
          </span>
        </div>
      </div>

      {/* Instructions */}
      <div className="bg-gray-800 text-white/80 text-xs p-3 text-center">
        保持此页面打开，手机摄像头画面将传输到电脑
      </div>
    </div>
  )
}
