import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import { Smartphone } from "lucide-react"

export interface CameraBubbleProps {
  stream: MediaStream | null
  position?: { x: number; y: number }
  size?: { width: number; height: number }
  shape?: "rounded-rect" | "circle" | "pill"
  borderRadius?: number
  borderColor?: string
  borderWidth?: number
  onPositionChange?: (pos: { x: number; y: number }) => void
  onSizeChange?: (size: { width: number; height: number }) => void
  videoRef?: RefObject<HTMLVideoElement | null>
  onConnectPhone?: () => void
  isPhoneConnected?: boolean
}

export function CameraBubble({
  stream,
  position = { x: 50, y: 50 },
  size = { width: 200, height: 150 },
  shape = "rounded-rect",
  borderRadius = 16,
  borderColor = "#ffffff",
  borderWidth = 3,
  onPositionChange,
  onSizeChange,
  videoRef: externalVideoRef,
  onConnectPhone,
  isPhoneConnected = false,
}: CameraBubbleProps) {
  const internalVideoRef = useRef<HTMLVideoElement>(null)
  const videoRef = externalVideoRef || internalVideoRef
  const containerRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState(position)
  const [s, setS] = useState(size)
  const [isDragging, setIsDragging] = useState(false)
  const [isResizing, setIsResizing] = useState(false)
  const dragOffset = useRef({ x: 0, y: 0 })

  // Attach stream to video element
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream
    }
  }, [stream, videoRef])

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.target === containerRef.current) {
      setIsDragging(true)
      dragOffset.current = { x: e.clientX - pos.x, y: e.clientY - pos.y }
    }
  }, [pos])

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (isDragging) {
      const newPos = { x: e.clientX - dragOffset.current.x, y: e.clientY - dragOffset.current.y }
      setPos(newPos)
      onPositionChange?.(newPos)
    }
    if (isResizing) {
      const newWidth = Math.max(100, e.clientX - pos.x)
      const newHeight = Math.max(75, e.clientY - pos.y)
      const newSize = { width: newWidth, height: newHeight }
      setS(newSize)
      onSizeChange?.(newSize)
    }
  }, [isDragging, isResizing, pos, onPositionChange, onSizeChange])

  const handleMouseUp = useCallback(() => {
    setIsDragging(false)
    setIsResizing(false)
  }, [])

  useEffect(() => {
    if (isDragging || isResizing) {
      window.addEventListener("mousemove", handleMouseMove)
      window.addEventListener("mouseup", handleMouseUp)
      return () => {
        window.removeEventListener("mousemove", handleMouseMove)
        window.removeEventListener("mouseup", handleMouseUp)
      }
    }
  }, [isDragging, isResizing, handleMouseMove, handleMouseUp])

  const getShapeStyle = (): React.CSSProperties => {
    switch (shape) {
      case "circle":
        return { borderRadius: "50%" }
      case "pill":
        return { borderRadius: 9999 }
      default:
        return { borderRadius }
    }
  }

  const isCircle = shape === "circle"

  // Show placeholder when no stream
  if (!stream) {
    return (
      <div
        ref={containerRef}
        style={{
          position: "absolute",
          left: pos.x,
          top: pos.y,
          width: s.width,
          height: isCircle ? s.width : s.height,
          ...getShapeStyle(),
          border: `${borderWidth}px dashed ${borderColor}`,
          background: "rgba(0, 0, 0, 0.3)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          zIndex: 1000,
        }}
        onClick={onConnectPhone}
      >
        <Smartphone className="w-8 h-8 text-white/70 mb-2" />
        <span className="text-white/70 text-sm text-center px-2">
          点击连接手机摄像头
        </span>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      style={{
        position: "absolute",
        left: pos.x,
        top: pos.y,
        width: isCircle ? s.width : s.width,
        height: isCircle ? s.width : s.height,
        ...getShapeStyle(),
        border: `${borderWidth}px solid ${isPhoneConnected ? '#22c55e' : borderColor}`,
        overflow: "hidden",
        cursor: isDragging ? "grabbing" : "grab",
        boxShadow: "0 4px 12px rgba(0, 0, 0, 0.15)",
        zIndex: 1000,
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: "scaleX(-1)",
        }}
      />
      
      {/* Phone connection indicator */}
      {isPhoneConnected && (
        <div
          style={{
            position: "absolute",
            top: 8,
            left: 8,
            background: "rgba(34, 197, 94, 0.9)",
            borderRadius: 12,
            padding: "2px 8px",
            display: "flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          <Smartphone className="w-3 h-3 text-white" />
          <span className="text-white text-xs font-medium">手机</span>
        </div>
      )}
      
      {/* Resize handle */}
      <div
        onMouseDown={(e) => {
          e.stopPropagation()
          setIsResizing(true)
        }}
        style={{
          position: "absolute",
          right: 0,
          bottom: 0,
          width: 20,
          height: 20,
          cursor: "se-resize",
          background: "linear-gradient(135deg, transparent 50%, rgba(255,255,255,0.5) 50%)",
        }}
      />
    </div>
  )
}
