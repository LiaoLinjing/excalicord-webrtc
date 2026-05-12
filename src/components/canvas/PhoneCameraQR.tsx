import { useEffect, useState, useCallback } from "react"
import { PhoneCameraConnector, type PhoneConnectionState } from "@/services/video/PhoneCameraConnector"
import { X, Smartphone, RefreshCw, CheckCircle } from "lucide-react"
import { Button } from "@/components/ui/button"

interface PhoneCameraQRProps {
  onConnect: (stream: MediaStream) => void
  onClose: () => void
  onError?: (error: string) => void
}

export function PhoneCameraQR({ onConnect, onClose, onError }: PhoneCameraQRProps) {
  const [connector] = useState(() => new PhoneCameraConnector(onConnect, handleStateChange))
  const [state, setState] = useState<PhoneConnectionState>({ status: 'idle' })
  const [code, setCode] = useState<string>('')
  const [qrUrl, setQrUrl] = useState<string>('')
  const [localIP, setLocalIP] = useState<string>('')

  function handleStateChange(newState: PhoneConnectionState) {
    setState(newState)
    if (newState.status === 'error' && newState.error) {
      onError?.(newState.error)
    }
  }

  const startConnection = useCallback(async () => {
    try {
      // Get local IP for the QR code
      const ip = await getLocalIP()
      setLocalIP(ip)

      const { code: connCode, qrData } = await connector.startConnection()
      setCode(connCode)
      
      // Create the phone page URL
      const phoneUrl = `${window.location.origin}/phone-camera?code=${connCode}&ip=${ip}`
      setQrUrl(phoneUrl)
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Failed to start connection')
    }
  }, [connector, onError])

  useEffect(() => {
    startConnection()
    
    // Set up polling to check for phone connection
    const pollInterval = setInterval(() => {
      checkForConnection()
    }, 2000)

    return () => {
      clearInterval(pollInterval)
      connector.disconnect()
    }
  }, [connector, startConnection])

  // Poll the signaling endpoint for phone connection
  const checkForConnection = async () => {
    if (state.status !== 'connecting' || !code) return
    
    try {
      const response = await fetch(`/api/signaling/${code}`)
      if (response.ok) {
        const data = await response.json()
        if (data.offer) {
          // Phone has sent an offer, create answer
          const answer = await connector.handlePhoneOffer(data.offer, code)
          
          // Send answer back
          await fetch(`/api/signaling/${code}/answer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ answer })
          })
        }
        if (data.iceCandidates) {
          for (const candidate of data.iceCandidates) {
            await connector.handleIceCandidate(candidate)
          }
        }
      }
    } catch (err) {
      // Silent fail on polling errors
    }
  }

  const getLocalIP = async (): Promise<string> => {
    return new Promise((resolve) => {
      const pc = new RTCPeerConnection({ iceServers: [] })
      pc.createDataChannel('')
      pc.createOffer().then(offer => pc.setLocalDescription(offer))
      
      pc.onicecandidate = (ice) => {
        if (ice?.candidate?.candidate) {
          const ipMatch = ice.candidate.candidate.match(/(\d+\.\d+\.\d+\.\d+)/)
          if (ipMatch && ipMatch[1] !== '127.0.0.1') {
            resolve(ipMatch[1])
            pc.close()
            return
          }
        }
      }
      
      setTimeout(() => resolve(window.location.hostname), 1000)
    })
  }

  const handleRefresh = () => {
    connector.disconnect()
    startConnection()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Smartphone className="w-5 h-5" />
            连接手机摄像头
          </h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        {state.status === 'connected' ? (
          <div className="text-center py-8">
            <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
            <p className="text-lg font-medium text-green-600">连接成功！</p>
            <p className="text-gray-500 mt-2">手机摄像头已作为摄像头气泡使用</p>
            <Button onClick={onClose} className="mt-4">
              关闭
            </Button>
          </div>
        ) : (
          <>
            <div className="text-center mb-4">
              <p className="text-gray-600 mb-2">请用手机扫描下方二维码</p>
              <p className="text-sm text-gray-400">或访问: {qrUrl || '生成中...'}</p>
            </div>

            <div className="flex justify-center mb-4">
              <div className="bg-white p-4 rounded-lg border-2 border-dashed border-gray-300">
                {qrUrl ? (
                  <QRCodeSVG value={qrUrl} size={200} level="H" />
                ) : (
                  <div className="w-[200px] h-[200px] flex items-center justify-center">
                    <RefreshCw className="w-8 h-8 animate-spin text-gray-400" />
                  </div>
                )}
              </div>
            </div>

            {code && (
              <div className="text-center mb-4">
                <p className="text-sm text-gray-500">连接码</p>
                <p className="text-3xl font-mono font-bold tracking-wider text-blue-600">
                  {code}
                </p>
              </div>
            )}

            <div className="bg-blue-50 rounded-lg p-3 text-sm text-blue-700">
              <p className="font-medium mb-1">使用步骤：</p>
              <ol className="list-decimal list-inside space-y-1">
                <li>确保手机和电脑在同一WiFi下</li>
                <li>用手机扫描二维码</li>
                <li>授权摄像头权限</li>
                <li>等待连接成功</li>
              </ol>
            </div>

            {state.status === 'error' && (
              <div className="mt-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm">
                {state.error}
              </div>
            )}

            <div className="flex gap-2 mt-4">
              <Button variant="outline" onClick={handleRefresh} className="flex-1">
                <RefreshCw className="w-4 h-4 mr-2" />
                刷新二维码
              </Button>
              <Button onClick={onClose} variant="secondary" className="flex-1">
                取消
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// Simple QR Code component (you can also use a library like qrcode.react)
function QRCodeSVG({ value, size, level }: { value: string; size: number; level: string }) {
  // For now, return a placeholder. In production, use qrcode.react library
  return (
    <div 
      className="bg-white flex items-center justify-center text-center p-4"
      style={{ width: size, height: size }}
    >
      <div>
        <div className="text-xs text-gray-400 mb-2">QR Code</div>
        <div className="text-xs break-all max-w-[180px]">{value}</div>
      </div>
    </div>
  )
}
