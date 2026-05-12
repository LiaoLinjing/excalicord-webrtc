import type { NextApiRequest, NextApiResponse } from 'next'

// Shared store (in production, use Redis or database)
const signalingStore = new Map<string, {
  offer?: RTCSessionDescriptionInit
  answer?: RTCSessionDescriptionInit
  iceCandidates: RTCIceCandidateInit[]
  timestamp: number
}>()

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const { code } = req.query
  
  if (typeof code !== 'string') {
    return res.status(400).json({ error: 'Invalid code' })
  }

  // GET - Retrieve answer (for phone)
  if (req.method === 'GET') {
    const data = signalingStore.get(code)
    if (!data) {
      return res.status(404).json({ error: 'Code not found' })
    }
    
    return res.status(200).json({
      answer: data.answer,
      iceCandidates: data.iceCandidates
    })
  }

  // POST - Store answer from desktop
  if (req.method === 'POST') {
    const { answer, iceCandidates } = req.body
    const existing = signalingStore.get(code)
    
    if (existing) {
      existing.answer = answer
      if (iceCandidates) {
        existing.iceCandidates.push(...iceCandidates)
      }
      signalingStore.set(code, existing)
    }
    
    return res.status(200).json({ success: true })
  }

  res.setHeader('Allow', ['GET', 'POST'])
  res.status(405).end(`Method ${req.method} Not Allowed`)
}
