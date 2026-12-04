import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { query, asyncRoute } from "../db/index.js";
import { JWT_SECRET, verifyToken } from "../middleware/auth.js";
import { sendVerificationEmail } from "../services/email.js";
import { sendPasswordResetEmail } from "../services/email.js";
import { OAuth2Client } from "google-auth-library";
import { createHash, randomInt, randomBytes } from "crypto";

const router = Router();
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const hashCode = (code) =>
  createHash("sha256").update(String(code)).digest("hex");

const createToken = (user) =>
  jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      studentId: user.student_id,
    },
    JWT_SECRET,
    { expiresIn: "7d" },
  );



// POST /api/auth/google
router.post(
  "/google",
  asyncRoute(async (req, res) => {
    const { credential, studentId } = req.body;

    if (!credential) {
      return res.status(400).json({
        error: "Google credential is required.",
      });
    }

    if (!process.env.GOOGLE_CLIENT_ID) {
      console.error("[GOOGLE AUTH] GOOGLE_CLIENT_ID is missing.");
      return res.status(500).json({
        error: "Google authentication is not configured.",
      });
    }

    // Verify Google ID token
    let payload;

    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });

      payload = ticket.getPayload();
    } catch {
      return res.status(401).json({
        error: "Invalid Google authentication. Please try again.",
      });
    }

    const email = payload?.email?.trim().toLowerCase();

    if (
      !email ||
      payload.email_verified !== true ||
      !email.endsWith("@diu.edu.bd")
    ) {
      return res.status(403).json({
        error: "Please use a verified official DIU Google account.",
      });
    }

    // Check whether the Google email already has an account
    const existingUser = await query.get(
      "SELECT * FROM users WHERE email = ?",
      email,
    );

    if (existingUser) {
      if (existingUser.status !== "ACTIVE") {
        return res.status(403).json({
          error:
            existingUser.status === "SUSPENDED"
              ? "Your account is suspended. Contact the DIUNOTEBOOK administrator."
              : "Your account is banned. Contact the DIUNOTEBOOK administrator.",
        });
      }

      const token = createToken(existingUser);
      const { password_hash, ...sanitizedUser } = existingUser;

      return res.json({
        message: "Google login successful.",
        token,
        user: sanitizedUser,
      });
    }

    // First-time Google registration
    if (!studentId?.trim()) {
      return res.json({
        requiresStudentId: true,
        profile: {
          name: payload.name || "",
          email,
          avatarUrl: payload.picture || null,
        },
      });
    }

    const cleanStudentId = studentId.trim();

    if (cleanStudentId.length > 100) {
      return res.status(400).json({
        error: "Student ID must not exceed 100 characters.",
      });
    }

    const existingStudent = await query.get(
      "SELECT id FROM users WHERE student_id = ?",
      cleanStudentId,
    );

    if (existingStudent) {
      return res.status(409).json({
        error: "This Student ID is already registered.",
      });
    }

    // Generate an unknown random password for Google-only accounts
    const randomPassword = randomBytes(32).toString("hex");
    const passwordHash = bcrypt.hashSync(randomPassword, 10);

    try {
      await query.run(
        `
        INSERT INTO users
          (name, email, student_id, password_hash, role,
           department, batch, avatar_url, knowledge_points)
        VALUES (?, ?, ?, ?, 'STUDENT',
                'Software Engineering', '43', ?, 10)
        `,
        payload.name || email.split("@")[0],
        email,
        cleanStudentId,
        passwordHash,
        payload.picture || null,
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
          error: "This email or Student ID is already registered.",
        });
      }

      throw error;
    }

    const newUser = await query.get(
      `
      SELECT id, name, email, student_id, role, department,
             batch, avatar_url, knowledge_points, status
      FROM users
      WHERE email = ?
      `,
      email,
    );

    const token = createToken(newUser);

    return res.status(201).json({
      message: "Google registration successful.",
      token,
      user: newUser,
    });
  }),
);


// POST /api/auth/login
router.post(
  "/login",
  asyncRoute(async (req, res) => {
    const { emailOrStudentId, password } = req.body;

    if (!emailOrStudentId || !password) {
      return res.status(400).json({
        error: "Please provide student ID or email, and password.",
      });
    }

    const identifier = emailOrStudentId.trim();

    const user = await query.get(
      "SELECT * FROM users WHERE email = ? OR student_id = ?",
      identifier.toLowerCase(),
      identifier,
    );

    if (!user) {
      return res.status(401).json({ error: "Invalid university credentials." });
    }

    if (user.status !== "ACTIVE") {
      const message =
        user.status === "BANNED"
          ? "Your account has been banned. Contact the DIUNOTEBOOK administrator."
          : "Your account is suspended. Contact the DIUNOTEBOOK administrator.";

      return res.status(403).json({ error: message });
    }

    if (!bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: "Incorrect password." });
    }

    const token = createToken(user);
    const { password_hash, ...sanitizedUser } = user;

    return res.json({
      message: "Login successful",
      token,
      user: sanitizedUser,
    });
  }),
);

// POST /api/auth/register
// Creates a pending registration and emails a verification code.
router.post(
  "/register",
  asyncRoute(async (req, res) => {
    const { name, email, studentId, password, department, batch } = req.body;

    if (!name?.trim() || !email?.trim() || !studentId?.trim() || !password) {
      return res.status(400).json({
        error:
          "All fields (Name, DIU Email, Student ID, Password) are required.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        error: "Password must be at least 8 characters long.",
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanStudentId = studentId.trim();

    if (!cleanEmail.endsWith("@diu.edu.bd")) {
      return res.status(400).json({
        error:
          "Registration is restricted to official DIU emails (@diu.edu.bd).",
      });
    }

    const existing = await query.get(
      "SELECT id FROM users WHERE email = ? OR student_id = ?",
      cleanEmail,
      cleanStudentId,
    );

    if (existing) {
      return res.status(409).json({
        error:
          "A student account with this email or Student ID already exists.",
      });
    }

    const pending = await query.get(
      "SELECT email, student_id FROM pending_registrations WHERE email = ? OR student_id = ?",
      cleanEmail,
      cleanStudentId,
    );

    if (
      pending &&
      (pending.email !== cleanEmail || pending.student_id !== cleanStudentId)
    ) {
      return res.status(409).json({
        error:
          "This email or Student ID is already being used in another pending registration.",
      });
    }

    const code = String(randomInt(100000, 1000000));
    const passwordHash = bcrypt.hashSync(password, 10);

    await query.run(
      "DELETE FROM pending_registrations WHERE email = ? OR student_id = ?",
      cleanEmail,
      cleanStudentId,
    );

    await query.run(
      `
    INSERT INTO pending_registrations
      (name, email, student_id, password_hash, department, batch,
       avatar_url, code_hash, expires_at, attempts)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE), 0)
  `,
      name.trim(),
      cleanEmail,
      cleanStudentId,
      passwordHash,
      department || "Software Engineering",
      batch || "43",
      null,
      hashCode(code),
    );

    try {
      await sendVerificationEmail(cleanEmail, code, name.trim());
    } catch (error) {
      await query.run(
        "DELETE FROM pending_registrations WHERE email = ?",
        cleanEmail,
      );
      console.error("Verification email failed:", error.message);

      return res.status(502).json({
        error:
          "Could not send the verification email. Please try registering again.",
      });
    }

    return res.status(201).json({
      message: "Verification code sent to your DIU email.",
      email: cleanEmail,
    });
  }),
);

// POST /api/auth/verify-registration
router.post(
  "/verify-registration",
  asyncRoute(async (req, res) => {
    const email = req.body.email?.trim().toLowerCase();
    const code = String(req.body.code || "").trim();

    if (!email || !/^\d{6}$/.test(code)) {
      return res.status(400).json({
        error: "Please provide your email and the six-digit verification code.",
      });
    }

    const pending = await query.get(
      "SELECT * FROM pending_registrations WHERE email = ?",
      email,
    );

    if (!pending) {
      return res.status(404).json({
        error: "No pending registration found. Please register again.",
      });
    }

    if (new Date(pending.expires_at).getTime() <= Date.now()) {
      await query.run(
        "DELETE FROM pending_registrations WHERE email = ?",
        email,
      );
      return res.status(400).json({
        error: "Verification code expired. Please register again.",
      });
    }

    if (pending.attempts >= 5) {
      return res.status(429).json({
        error: "Too many incorrect attempts. Please request a new code.",
      });
    }

    if (hashCode(code) !== pending.code_hash) {
      await query.run(
        "UPDATE pending_registrations SET attempts = attempts + 1 WHERE email = ?",
        email,
      );
      return res.status(400).json({
        error: "Incorrect verification code.",
      });
    }

    const existing = await query.get(
      "SELECT id FROM users WHERE email = ? OR student_id = ?",
      pending.email,
      pending.student_id,
    );

    if (existing) {
      await query.run(
        "DELETE FROM pending_registrations WHERE email = ?",
        email,
      );
      return res.status(409).json({
        error: "An account with this email or Student ID already exists.",
      });
    }

    await query.run(
      `
    INSERT INTO users
      (name, email, student_id, password_hash, role, department,
       batch, avatar_url, knowledge_points)
    VALUES (?, ?, ?, ?, 'STUDENT', ?, ?, ?, 10)
  `,
      pending.name,
      pending.email,
      pending.student_id,
      pending.password_hash,
      pending.department,
      pending.batch,
      pending.avatar_url,
    );

    const newUser = await query.get(
      `SELECT id, name, email, student_id, role, department, batch,
            avatar_url, knowledge_points, status
     FROM users WHERE email = ?`,
      email,
    );

    await query.run("DELETE FROM pending_registrations WHERE email = ?", email);

    return res.status(201).json({
      message: "Email verified! Your UniverseDIU account is ready.",
      token: createToken(newUser),
      user: newUser,
    });
  }),
);

// POST /api/auth/resend-verification
router.post(
  "/resend-verification",
  asyncRoute(async (req, res) => {
    const email = req.body.email?.trim().toLowerCase();

    if (!email) {
      return res.status(400).json({ error: "Email is required." });
    }

    const pending = await query.get(
      "SELECT * FROM pending_registrations WHERE email = ?",
      email,
    );

    if (!pending) {
      return res.status(404).json({
        error: "No pending registration found. Please register again.",
      });
    }

    const code = String(randomInt(100000, 1000000));

    await query.run(
      `
    UPDATE pending_registrations
    SET code_hash = ?,
        expires_at = DATE_ADD(NOW(), INTERVAL 10 MINUTE),
        attempts = 0
    WHERE email = ?
  `,
      hashCode(code),
      email,
    );

    try {
      await sendVerificationEmail(email, code, pending.name);
    } catch (error) {
      console.error("Resend verification email failed:", error.message);
      return res.status(502).json({
        error: "Could not send the verification email. Please try again.",
      });
    }

    return res.json({ message: "A new verification code has been sent." });
  }),
);

// POST /api/auth/forgot-password
router.post(
  "/forgot-password",
  asyncRoute(async (req, res) => {
    const email = req.body.email?.trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        error: "Please provide a valid email address.",
      });
    }

    const genericResponse = {
      message: "If an account exists, a password reset code has been sent.",
    };

    const user = await query.get(
      "SELECT id, name, email FROM users WHERE email = ?",
      email,
    );

    // Do not reveal whether an account exists.
    if (!user) {
      return res.json(genericResponse);
    }

    const code = String(randomInt(100000, 1000000));

    await query.run(
      `
      INSERT INTO password_resets
        (user_id, code_hash, expires_at, attempts)
      VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE), 0)
      ON DUPLICATE KEY UPDATE
        code_hash = VALUES(code_hash),
        expires_at = DATE_ADD(NOW(), INTERVAL 10 MINUTE),
        attempts = 0,
        created_at = CURRENT_TIMESTAMP
      `,
      user.id,
      hashCode(code),
    );

    try {
      await sendPasswordResetEmail(user.email, code, user.name);
    } catch (error) {
      await query.run(
        "DELETE FROM password_resets WHERE user_id = ?",
        user.id,
      );

      console.error("Password reset email failed:", error.message);

      return res.status(502).json({
        error: "Could not send the reset email. Please try again.",
      });
    }

    return res.json(genericResponse);
  }),
);


// POST /api/auth/verify-reset-code
router.post(
  "/verify-reset-code",
  asyncRoute(async (req, res) => {
    const email = req.body.email?.trim().toLowerCase();
    const code = String(req.body.code || "").trim();

    if (!email || !/^\d{6}$/.test(code)) {
      return res.status(400).json({
        error: "Please provide your email and six-digit code.",
      });
    }

    const user = await query.get(
      "SELECT id FROM users WHERE email = ?",
      email,
    );

    if (!user) {
      return res.status(400).json({
        error: "Invalid or expired verification code.",
      });
    }

    const reset = await query.get(
      "SELECT * FROM password_resets WHERE user_id = ?",
      user.id,
    );

    if (!reset || new Date(reset.expires_at).getTime() <= Date.now()) {
      await query.run(
        "DELETE FROM password_resets WHERE user_id = ?",
        user.id,
      );

      return res.status(400).json({
        error: "Verification code expired. Please request a new one.",
      });
    }

    if (reset.attempts >= 5) {
      return res.status(429).json({
        error: "Too many incorrect attempts. Request a new code.",
      });
    }

    if (hashCode(code) !== reset.code_hash) {
      await query.run(
        "UPDATE password_resets SET attempts = attempts + 1 WHERE user_id = ?",
        user.id,
      );

      return res.status(400).json({
        error: "Incorrect verification code.",
      });
    }

    return res.json({
      message: "Verification successful. You can now reset your password.",
    });
  }),
);


// POST /api/auth/reset-password
router.post(
  "/reset-password",
  asyncRoute(async (req, res) => {
    const email = req.body.email?.trim().toLowerCase();
    const code = String(req.body.code || "").trim();
    const password = req.body.password;

    if (!email || !/^\d{6}$/.test(code) || !password) {
      return res.status(400).json({
        error: "Email, verification code and new password are required.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        error: "Password must be at least 8 characters long.",
      });
    }

    if (password.length > 128) {
      return res.status(400).json({
        error: "Password must not exceed 128 characters.",
      });
    }

    const user = await query.get(
      "SELECT id FROM users WHERE email = ?",
      email,
    );

    if (!user) {
      return res.status(400).json({
        error: "Invalid or expired verification code.",
      });
    }

    const reset = await query.get(
      "SELECT * FROM password_resets WHERE user_id = ?",
      user.id,
    );

    if (!reset || new Date(reset.expires_at).getTime() <= Date.now()) {
      await query.run(
        "DELETE FROM password_resets WHERE user_id = ?",
        user.id,
      );

      return res.status(400).json({
        error: "Verification code expired. Request a new one.",
      });
    }

    if (reset.attempts >= 5 || hashCode(code) !== reset.code_hash) {
      return res.status(400).json({
        error: "Invalid verification code.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    await query.run(
      "UPDATE users SET password_hash = ? WHERE id = ?",
      passwordHash,
      user.id,
    );

    await query.run(
      "DELETE FROM password_resets WHERE user_id = ?",
      user.id,
    );

    return res.json({
      message: "Password reset successful. You can now log in.",
    });
  }),
);


// POST /api/auth/change-password
router.post(
  "/change-password",
  verifyToken,
  asyncRoute(async (req, res) => {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        error: "Current password and new password are required.",
      });
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({
        error: "New password must be between 8 and 128 characters.",
      });
    }

    const user = await query.get(
      "SELECT password_hash FROM users WHERE id = ?",
      req.user.id,
    );

    if (!user || !user.password_hash) {
      return res.status(400).json({
        error: "Password account not found.",
      });
    }

    const isCurrentPasswordValid = await bcrypt.compare(
      currentPassword,
      user.password_hash,
    );

    if (!isCurrentPasswordValid) {
      return res.status(400).json({
        error: "Your current password is incorrect.",
      });
    }

    const isSamePassword = await bcrypt.compare(
      newPassword,
      user.password_hash,
    );

    if (isSamePassword) {
      return res.status(400).json({
        error: "New password must be different from your current password.",
      });
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 10);

    await query.run(
      "UPDATE users SET password_hash = ? WHERE id = ?",
      newPasswordHash,
      req.user.id,
    );

    return res.json({
      message: "Password updated successfully.",
    });
  }),
);



// GET /api/auth/me
router.get('/me', verifyToken, asyncRoute(async (req, res) => {
  const postsCount = await query.get('SELECT count(*) as count FROM posts WHERE author_id = ?', req.user.id).count;
  const resourcesCount = await query.get("SELECT count(*) as count FROM posts WHERE author_id = ? AND type = 'Resource'", req.user.id).count;
  const answersCount = await query.get('SELECT count(*) as count FROM comments WHERE author_id = ?', req.user.id).count;
  const helpfulCount = await query.get('SELECT COALESCE(SUM(helpful_count), 0) as total FROM posts WHERE author_id = ?', req.user.id).total;

  res.json({
    user: {
      ...req.user,
      stats: {
        posts: postsCount,
        resources: resourcesCount,
        answers: answersCount,
        helpful: helpfulCount
      }
    }
  });
}));

export default router;

