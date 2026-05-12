/**
 * Signaling Server API - Simple in-memory signaling for WebRTC
 * 
 * This is a minimal signaling server for development.
 * In production, use a proper WebSocket server or service like Twilio, Agora, etc.
 */

import type { NextApiRequest, NextApiResponse } from 'next'

// In-memory store for signaling data (resets on server restart)
const signalingStore = new Map<string, {
  offer?: RTCSessionDescriptionInit
  answer?: RTCSessionDescriptionInit
  iceCandidates: RTCIceCandidateInit[]
  timestamp: number
}>()

// Clean up old entries every 5 minutes
setInterval(() => {
  const now = Date.now()
  for (const [code, data] of signalingStore.entries()) {
    if (now - data.timestamp > 10 * 60 * 1000) { // 10 minutes expiry
      signalingStore.delete(code)
    }
  }
}, 5 * 60 * 1000)

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const { code } = req.query
  
  if (typeof code !== 'string') {
    return res.status(400).json({ error: 'Invalid code' })
  }

  // GET - Retrieve signaling data
  if (req.method === 'GET') {
    const data = signalingStore.get(code)
    if (!data) {
      return res.status(404).json({ error: 'Code not found' })
    }
    
    return res.status(200).json({
      offer: data.offer,
      iceCandidates: data.iceCandidates
    })
  }

  // POST - Store offer from phone
  if (req.method === 'POST') {
    const { offer, iceCandidates } = req.body
    
    signalingStore.set(code, {
      offer,
      iceCandidates: iceCandidates || [],
      timestamp: Date.now()
    })
    
    return res.status(200).json({ success: true })
  }

  res.setHeader('Allow', ['GET', 'POST'])
  res.status(405).end(`Method ${req.method} Not Allowed`)
}
