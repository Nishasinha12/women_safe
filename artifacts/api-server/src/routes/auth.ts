import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";

const router = Router();

// Simple password hashing (use bcrypt in production)
async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + "safeguard_salt_2024");
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const passwordHash = await hashPassword(password);
  return passwordHash === hash;
}

// Register new user
router.post("/register", async (req, res) => {
  try {
    const { email, password, name } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    // Basic email validation
    if (!email.includes("@") || !email.includes(".")) {
      return res.status(400).json({ error: "Please enter a valid email address" });
    }

    // Password minimum length
    if (password.length < 4) {
      return res.status(400).json({ error: "Password must be at least 4 characters" });
    }

    // Check if user exists
    const existing = await db.select()
      .from(usersTable)
      .where(eq(usersTable.email, email.toLowerCase().trim()))
      .limit(1);
    
    if (existing.length > 0) {
      return res.status(400).json({ error: "This email is already registered. Try logging in instead." });
    }

    const passwordHash = await hashPassword(password);
    
    const newUser = await db.insert(usersTable).values({
      id: randomUUID(),
      email: email.toLowerCase().trim(),
      passwordHash,
      name: name?.trim() || "",
    }).returning();

    const user = newUser[0];
    console.log("[Auth] New user registered:", user.email);
    return res.json({
      id: user.id,
      email: user.email,
      name: user.name,
    });
  } catch (e: any) {
    console.error("[Auth] Register error:", e.message);
    return res.status(500).json({ error: "Could not create account. Please try again." });
  }
});

// Login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password required" });
    }

    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.email, email.toLowerCase()))
      .limit(1);
    
    if (users.length === 0) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const user = users[0];
    const isValid = await verifyPassword(password, user.passwordHash);
    
    if (!isValid) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    return res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      bloodGroup: user.bloodGroup,
      medicalNotes: user.medicalNotes,
    });
  } catch (e: any) {
    console.error("[Auth] Login error:", e.message);
    return res.status(500).json({ error: "Login failed: " + e.message });
  }
});

// Get current user
router.get("/me", async (req, res) => {
  try {
    const userId = req.headers["x-user-id"] as string;
    
    if (!userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);
    
    if (users.length === 0) {
      return res.status(401).json({ error: "User not found" });
    }

    const user = users[0];
    return res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      bloodGroup: user.bloodGroup,
      medicalNotes: user.medicalNotes,
    });
  } catch (e: any) {
    console.error("[Auth] Me error:", e.message);
    return res.status(500).json({ error: "Server error" });
  }
});

export default router;