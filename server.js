// Load environment variables from .env file
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { v4: uuidv4 } = require('uuid');

// server.js
const express = require("express");
const jwt = require("jsonwebtoken");
const ldap = require("ldapjs");
const cors = require("cors");
const bodyParser = require("body-parser");

const app = express();
const PORT = process.env.PORT || 3003;

// Middleware
app.use(cors());
app.use(bodyParser.json());

// Configuration from environment variables
const JITSI_JWT_APP_ID = process.env.JITSI_JWT_APP_ID || "jitsi_app";
const JITSI_JWT_SECRET =
  process.env.JITSI_JWT_SECRET || "your_secret_key_change_this";
const JITSI_DOMAIN = process.env.JITSI_DOMAIN || "meeting.gamesrcs.com";

const LDAP_URL = process.env.LDAP_URL || "ldap://your-ldap-server.com";
const LDAP_BASE_DN =
  process.env.LDAP_BASE_DN || "ou=Bao Tuoi Tre,dc=tuoitre,dc=news";
const LDAP_BIND_DN = process.env.LDAP_BIND_DN || "";
const LDAP_FILTER = process.env.LDAP_FILTER || "(sAMAccountName=%u)";

const API_URL = "https://dev-proxyapi.tuoitre.vn/user_service/users/ldap/login";
const API_BEARER_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MSwidXNlcm5hbWUiOiJhZG1pbiIsImlhdCI6MTc2MDQxMzI1N30.6s32t57Chivm1bYMOUQ5-LlVGC4JIIctyZoGJduU5fQ";
const API_KEY = "7HTw-twQyZFVat-GgKzuUy9X9nymbgRjGqA-5p1s0SM";

function authenticateAPI(username, password) {
  return new Promise(async (resolve, reject) => {
    try {
      console.log(`[API AUTH] Attempting authentication for user: ${username}`);

      const response = await axios.post(
        API_URL,
        {
          username: username,
          password: password,
        },
        {
          headers: {
            accept: "application/json",
            Authorization: `Bearer ${API_BEARER_TOKEN}`,
            "x-api-key": API_KEY,
            "Content-Type": "application/json",
          },
        },
      );

      // Success - extract user info from response
      const userData = response.data;

      console.log(
        `[API AUTH SUCCESS] User: ${username}, Email: ${userData.user.email}`,
      );

      // Format response to match the structure expected by the rest of the code
      const userInfo = {
        username: username,
        email: userData.user.email,
        displayName: userData.user.full_name,
        id: userData.user.id,
        phone: userData.user.phone || null,
        avatar: userData.user.avatar || null,
      };

      resolve({
        success: true,
        user: userInfo,
      });
    } catch (error) {
      console.error("[API AUTH ERROR]", error.message);

      // Check if it's a 500 error with specific message
      if (error.response && error.response.status === 500) {
        const errorDetail = error.response.data?.detail || "";

        if (errorDetail.includes("Tài khoản hoặc mật khẩu không đúng")) {
          return reject({
            success: false,
            message: "Tài khoản hoặc mật khẩu không đúng!",
          });
        }
      }

      // Handle other errors
      if (error.response) {
        // Server responded with error
        return reject({
          success: false,
          message: "Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.",
          error: error.response.data?.detail || error.message,
        });
      } else if (error.request) {
        // No response from server
        return reject({
          success: false,
          message: "Không thể kết nối đến máy chủ xác thực.",
        });
      } else {
        // Other errors
        return reject({
          success: false,
          message: "Lỗi xác thực",
          error: error.message,
        });
      }
    }
  });
}

// Helper function to generate JWT token
function generateJitsiToken(username, email, room = "*", moderator = false) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    context: {
      user: {
				id: uuidv4(),
        name: username,
        email: email,
        moderator: moderator,
	      affiliation:moderator ? "owner" : "member",
	      lobbyBypass:moderator
      },
	    "features": {
		    "livestreaming":moderator ,
		    "recording": moderator,
		    "transcription": moderator
	    }
    },
    aud: JITSI_JWT_APP_ID,
    iss: JITSI_JWT_APP_ID,
    sub: JITSI_DOMAIN,
    room: room,
    exp: now + 24 * 3600, // Token expires in 24 hours
    nbf: now - 10, // Token valid from 10 seconds ago
  };
  return jwt.sign(payload, JITSI_JWT_SECRET);
}


// Route 1: LDAP Authentication for Web (username + password)
app.post("/api/auth/ldap", async (req, res) => {
  const { username, password, room, moderator } = req.body;

  console.log(`[AUTH REQUEST] Username: ${username}, Room: ${room || "*"}`);

  if (!username || !password) {
    return res.status(400).json({
      success: false,
      message: "Username and password are required",
    });
  }

  try {
    // const result = await authenticateLDAP(username, password);
    const result = await authenticateAPI(username, password);

    if (result.success) {
      const token = generateJitsiToken(
        result.user.displayName,
        result.user.email,
        room || "*",
        moderator || false
      );

      console.log(
        `[AUTH SUCCESS] User: ${username}, Email: ${result.user.email}`,
      );

      res.json({
        success: true,
        token: token,
        user: {
          username: result.user.username,
          email: result.user.email,
          displayName: result.user.displayName,
        },
        jitsiUrl: `https://${JITSI_DOMAIN}/${room}?jwt=${token}`,
      });
    } else {
      console.log(`[AUTH FAILED] User: ${username}`);
      res.status(401).json(result);
    }
  } catch (error) {
    console.error("[AUTH ERROR]", error);
    res.status(401).json({
      success: false,
      message: error.message || "Authentication failed",
    });
  }
});
// Serve static image files
app.get("/logo.png", (req, res) => {
  res.sendFile(path.join(__dirname, "logo.png"));
});

app.get("/app-icon.png", (req, res) => {
  res.sendFile(path.join(__dirname, "app-icon.png"));
});

app.get("/app-store.png", (req, res) => {
  res.sendFile(path.join(__dirname, "app-store.png"));
});

app.get("/ch-play.png", (req, res) => {
  res.sendFile(path.join(__dirname, "ch-play.png"));
});

app.get("/background-1.webp", (req, res) => {
  res.setHeader("Content-Type", "image/webp");
  res.sendFile(path.join(__dirname, "background-1.webp"));
});

// Route 3: Serve Login Page
app.get("/login", (req, res) => {
  const room = req.query.room || "";
  const loginTemplatePath = path.join(__dirname, "login.html");

  // Read the HTML template file
  fs.readFile(loginTemplatePath, "utf8", (err, html) => {
    if (err) {
      console.error("Error reading login.html:", err);
      return res.status(500).send("Internal Server Error");
    }

    // Replace placeholders with actual values
    const renderedHtml = html
      .replace(/\{\{ROOM\}\}/g, room)
      .replace(/\{\{JITSI_DOMAIN\}\}/g, JITSI_DOMAIN);

    res.send(renderedHtml);
  });
});

// Root page redirect
app.get("/", (req, res) => {
  res.redirect("/login");
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    ldapConfigured: !!LDAP_BIND_DN,
    jitsiDomain: JITSI_DOMAIN,
  });
});

// Configuration info endpoint (for debugging - remove in production)
app.get("/api/config", (req, res) => {
  res.json({
    ldapUrl: LDAP_URL,
    ldapBaseDn: LDAP_BASE_DN,
    ldapBindDn: LDAP_BIND_DN ? "Configured" : "Not configured",
    ldapFilter: LDAP_FILTER,
    jitsiDomain: JITSI_DOMAIN,
    jwtAppId: JITSI_JWT_APP_ID,
  });
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
  console.log("=".repeat(60));
  console.log("🚀 Jitsi Authentication Server Started");
  console.log("=".repeat(60));
  console.log(`📍 Port: ${PORT}`);
  console.log(`🔐 LDAP URL: ${LDAP_URL}`);
  console.log(`📂 LDAP Base DN: ${LDAP_BASE_DN}`);
  console.log(`👤 LDAP Bind DN: ${LDAP_BIND_DN || "Anonymous bind"}`);
  console.log(`🔍 LDAP Filter: ${LDAP_FILTER}`);
  console.log(`🎥 Jitsi Domain: ${JITSI_DOMAIN}`);
  console.log(`🔑 JWT App ID: ${JITSI_JWT_APP_ID}`);
  console.log("=".repeat(60));
  console.log("📡 Endpoints:");
  console.log(`   POST /api/auth/ldap   - LDAP authentication`);
  console.log(`   POST /api/auth/mobile - Mobile JWT generation`);
  console.log(`   GET  /login?room=X    - Login page`);
  console.log(`   GET  /health          - Health check`);
  console.log(`   GET  /api/config      - Configuration info`);
  console.log("=".repeat(60));
});
