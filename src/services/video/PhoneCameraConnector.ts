/**
 * PhoneCameraConnector - Connects to phone camera via WebRTC
 * 
 * This service allows users to use their phone as a wireless camera
 * for the Excalidraw recording. The phone connects via WebRTC
 * after scanning a QR code.
 */

export interface PhoneConnectionState {
  status: 'idle' | 'connecting' | 'connected' | 'error'
  error?: string
  phoneInfo?: {
    deviceName?: string
    facingMode?: 'user' | 'environment'
  }
}

export class PhoneCameraConnector {
  private pc: RTCPeerConnection | null = null
  private localStream: MediaStream | null = null
  private dataChannel: RTCDataChannel | null = null
  private onStream: (stream: MediaStream) => void
  private onStateChange: (state: PhoneConnectionState) => void
  private connectionCode: string = ''
  private ws: WebSocket | null = null
  private reconnectTimer: NodeJS.Timeout | null = null

  constructor(
    onStream: (stream: MediaStream) => void,
    onStateChange: (state: PhoneConnectionState) => void
  ) {
    this.onStream = onStream
    this.onStateChange = onStateChange
  }

  /**
   * Generate a connection code and start listening for phone connection
   * Uses a simple signaling server approach or QR code with manual exchange
   */
  async startConnection(): Promise<{ code: string; qrData: string }> {
    // Generate a random 6-digit code
    this.connectionCode = Math.floor(100000 + Math.random() * 900000).toString()
    
    // For local network, we use the computer's IP
    const localIP = await this.getLocalIP()
    
    // Create QR data containing the connection info
    const qrData = JSON.stringify({
      code: this.connectionCode,
      ip: localIP,
      port: 3000, // Development server port
      timestamp: Date.now()
    })

    this.onStateChange({ status: 'connecting' })

    // Start WebSocket server for signaling (in production, use a real signaling server)
    await this.startSignaling()

    return { code: this.connectionCode, qrData }
  }

  /**
   * Get local IP address for LAN connection
   */
  private async getLocalIP(): Promise<string> {
    return new Promise((resolve) => {
      const pc = new RTCPeerConnection({ iceServers: [] })
      pc.createDataChannel('')
      
      pc.createOffer().then(offer => pc.setLocalDescription(offer))
      
      pc.onicecandidate = (ice) => {
        if (ice && ice.candidate && ice.candidate.candidate) {
          const ipMatch = ice.candidate.candidate.match(/(\d+\.\d+\.\d+\.\d+)/)
          if (ipMatch && ipMatch[1] !== '127.0.0.1') {
            resolve(ipMatch[1])
            pc.close()
          }
        }
      }
      
      // Fallback
      setTimeout(() => resolve('localhost'), 1000)
    })
  }

  /**
   * Start signaling server connection
   * In production, this would connect to a real signaling server
   * For now, we use a simple polling approach
   */
  private async startSignaling(): Promise<void> {
    // Create peer connection
    this.pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    })

    // Handle incoming stream from phone
    this.pc.ontrack = (event) => {
      if (event.streams[0]) {
        this.onStream(event.streams[0])
        this.onStateChange({ 
          status: 'connected',
          phoneInfo: { facingMode: 'environment' }
        })
      }
    }

    // Handle connection state changes
    this.pc.onconnectionstatechange = () => {
      if (this.pc?.connectionState === 'disconnected') {
        this.onStateChange({ status: 'idle' })
      }
    }

    // Create data channel for control messages
    this.dataChannel = this.pc.createDataChannel('control')
    this.dataChannel.onopen = () => {
      console.log('[PhoneCamera] Data channel opened')
    }
  }

  /**
   * Handle offer from phone (when phone scans QR and connects)
   */
  async handlePhoneOffer(offer: RTCSessionDescriptionInit, code: string): Promise<RTCSessionDescriptionInit> {
    if (code !== this.connectionCode) {
      throw new Error('Invalid connection code')
    }

    if (!this.pc) {
      throw new Error('Peer connection not initialized')
    }

    await this.pc.setRemoteDescription(offer)
    const answer = await this.pc.createAnswer()
    await this.pc.setLocalDescription(answer)

    return answer
  }

  /**
   * Handle ICE candidate from phone
   */
  async handleIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (this.pc) {
      await this.pc.addIceCandidate(candidate)
    }
  }

  /**
   * Switch phone camera (front/back)
   */
  switchCamera(): void {
    if (this.dataChannel?.readyState === 'open') {
      this.dataChannel.send(JSON.stringify({ action: 'switchCamera' }))
    }
  }

  /**
   * Disconnect from phone
   */
  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    
    this.dataChannel?.close()
    this.pc?.close()
    this.localStream?.getTracks().forEach(track => track.stop())
    
    this.dataChannel = null
    this.pc = null
    this.localStream = null
    
    this.onStateChange({ status: 'idle' })
  }

  /**
   * Get current connection code
   */
  getConnectionCode(): string {
    return this.connectionCode
  }
}

export const phoneCameraConnector = new PhoneCameraConnector(
  () => {}, // Placeholder callbacks
  () => {}
)
