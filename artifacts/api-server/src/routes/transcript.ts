import { Router } from "express";

const router = Router();

// Store recent transcripts
const transcripts: { transcript: string; timestamp: string }[] = [];

// Receive voice transcript from app
router.post("/transcript", async (req, res) => {
  try {
    const { transcript, alertId } = req.body;
    
    if (!transcript) {
      return res.status(400).json({ error: "transcript required" });
    }

    const entry = {
      transcript: transcript.substring(0, 500), // Limit length
      timestamp: new Date().toISOString(),
    };
    
    transcripts.unshift(entry);
    if (transcripts.length > 100) transcripts.pop();
    
    console.log("[Transcript] Received:", transcript.substring(0, 50));
    
    // Check for distress keywords
    const distressWords = ["help", "bachao", "save me", "emergency", "danger", "police", "help me", "sos", "save me please"];
    const lowerTranscript = transcript.toLowerCase();
    const detectedDistress = distressWords.filter(word => lowerTranscript.includes(word));
    
    // If distress detected, trigger emergency
    if (detectedDistress.length > 0) {
      console.log("[Transcript] DISTRESS DETECTED:", detectedDistress);
      return res.json({ 
        success: true, 
        distressDetected: true,
        keywords: detectedDistress,
        alert: true
      });
    }
    
    return res.json({ success: true, distressDetected: false });
  } catch (e: any) {
    console.error("[Transcript] Error:", e.message);
    return res.status(500).json({ error: "Server error" });
  }
});

// Get recent transcripts
router.get("/recent", async (_req, res) => {
  return res.json({ transcripts: transcripts.slice(0, 20) });
});

export default router;